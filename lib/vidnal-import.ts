import {addressedOrders} from './object-address.ts';
import PostalMime from 'postal-mime';
import {digest} from './api.ts';
import {incomingMail,type CorporateMailRuntime} from './corporate-mail.ts';
import {vidnalFolder,vidnalSender,type EngineeringState} from './engineering-shared.ts';
import {engineeringMime,uploadEngineeringFile} from './engineering-files.ts';
import type {InstallerFileRuntime} from './installer-files.ts';

async function tables(db:D1Database){
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS work_vidnal_messages(uid TEXT PRIMARY KEY, status TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_vidnal_pending(id TEXT PRIMARY KEY,subject TEXT NOT NULL,name TEXT NOT NULL,folder TEXT NOT NULL,object_key TEXT NOT NULL,iv TEXT NOT NULL)'),
 ]);
}
export async function importVidnal(db:D1Database,mail:CorporateMailRuntime,files:InstallerFileRuntime){
 if(!files.bucket)throw Error('Хранилище VIDNAL недоступно');
 const bucket=files.bucket;
 await tables(db);
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(files.encryptionKey),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt']);
 const row=await db.prepare("SELECT payload FROM work_records WHERE id='p1'").first<{payload:string}>();
 if(!row)throw Error('База объектов недоступна');
 const state=JSON.parse(row.payload) as EngineeringState;
 const actor={id:'vidnal-import',name:'Почта VIDNAL',role:'director' as const,active:true};
 const seen=new Set((await db.prepare('SELECT uid FROM work_vidnal_messages').all<{uid:string}>()).results.map(x=>x.uid));
 const mark=(uid:string,status:string)=>db.prepare('INSERT OR IGNORE INTO work_vidnal_messages VALUES(?,?)').bind(uid,status).run();
 let attached=0,pending=0;
 await incomingMail(db,mail,{
  processed:async uid=>seen.has(uid),
  accepts:headers=>/^From:\s*(?:[^<>\r\n]*<vidnal@vidnal\.ru>|vidnal@vidnal\.ru)\s*$/im.test(headers),
  skip:async uid=>{await mark(uid,'ignored')},
  receive:async(uid,raw)=>{
   const message=await PostalMime.parse(raw);
   if(message.from?.address?.toLowerCase()!==vidnalSender){await mark(uid,'ignored');return}
   const subject=message.subject||'VIDNAL';
   const matches=addressedOrders(state.orders,subject);
   const order=matches.length===1?matches[0]:undefined;
   for(const attachment of message.attachments){
    if(!attachment.filename||attachment.disposition==='inline')continue;
    const name=attachment.filename.replace(/[\x00-\x1f/\\]/g,'_').slice(0,180);
    const folder=vidnalFolder(vidnalSender,name)!;
    const bytes=new Uint8Array(attachment.content as ArrayBuffer);
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    const id=(await digest([order?.id||subject,name,hash].join('\n'))).slice(0,32).replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');
    let supported=true;
    try{engineeringMime(bytes,name)}catch{supported=false}
    if(order&&supported&&bytes.length<=10*1024*1024){
     const form=new FormData();
     for(const [field,value] of Object.entries({id,orderId:order.id,kind:folder,title:name.slice(0,120)}))form.set(field,value);
     form.set('file',new Blob([bytes]),name);
     await uploadEngineeringFile(new Request('https://crm.invalid/import',{method:'POST',body:form}),db,state,actor,files);
     attached++;
    }else if(!await db.prepare('SELECT id FROM work_vidnal_pending WHERE id=?').bind(id).first()){
     const iv=crypto.getRandomValues(new Uint8Array(12)),objectKey='private/vidnal/'+crypto.randomUUID();
     const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(id)},key,bytes);
     await bucket.put(objectKey,ciphertext);
     const inserted=await db.prepare('INSERT OR IGNORE INTO work_vidnal_pending VALUES(?,?,?,?,?,?)').bind(id,subject,name,folder,objectKey,btoa(String.fromCharCode(...iv))).run();
     if(!inserted.meta.changes)await bucket.delete(objectKey);
     pending++;
    }
   }
   await mark(uid,'processed');
  }
 });
 return {attached,pending};
}

export async function pendingVidnal(db:D1Database){
 await tables(db);
 return (await db.prepare('SELECT id,name,subject,folder FROM work_vidnal_pending ORDER BY rowid DESC LIMIT 300').all()).results;
}

export async function readPendingVidnal(db:D1Database,id:string,files?:InstallerFileRuntime){
 const row=await db.prepare('SELECT * FROM work_vidnal_pending WHERE id=?').bind(id).first<{id:string;object_key:string;iv:string;name:string;folder:string}>();
 if(!row||!files?.bucket)return null;
 const object=await files.bucket.get(row.object_key);if(!object)return null;
 const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const key=await crypto.subtle.importKey('raw',decode(files.encryptionKey),'AES-GCM',false,['decrypt']);
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(row.iv),additionalData:new TextEncoder().encode(id)},key,await object.arrayBuffer());
 return {row,bytes};
}
