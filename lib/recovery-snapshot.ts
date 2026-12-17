import {smsTables} from './sms-login.ts';
import {passwordTables} from './password-login.ts';
import {Denied} from './model.ts';
import {responseHeaders} from './api.ts';

export const recoveryTables = [
 'work_sms_settings','work_phone_accounts','work_password_accounts','work_members','work_records','work_notification_outbox','work_installer_files','work_accounting_staff',
 'work_accounting_records','work_accounting_files','work_engineering_files',
 'work_access_updates','work_accountant_approvals','work_procurement_suppliers','work_procurement_buyers','work_partner_pilot_deals',
 'work_sales_inbox','work_catalog_letters','work_order_supplier_mail','work_corporate_mail_sent',
 'work_catalog_access','work_catalog_status','work_catalog_edits','p1_control_events','p1_control_read',
 'phoenix_calendar','phoenix_messages','work_change_history','work_vidnal_messages','work_vidnal_pending',
 'work_knowledge_documents','work_knowledge_pages','work_knowledge_answers',
] as const;

export function recoveryObjectKeys(table:string,row:Record<string,unknown>):string[]{
 if(table==='work_records'){
  const data=JSON.parse(String(row.payload)) as {inquiries?:{history?:{id:string;mail?:unknown;social?:{names:string[]}}[]}[]};
  return (data.inquiries??[]).flatMap(i=>(i.history??[]).flatMap(e=>e.mail?['sales-mail/'+e.id]:e.social?.names?.length?['sales-social/'+e.id]:[]));
 }
 if(table.endsWith('_files')||table==='work_vidnal_pending')return typeof row.object_key==='string'?[row.object_key]:[];
 const suffix=(iv:string)=>iv.replace(/[^A-Za-z0-9]/g,'');
 if(table==='work_knowledge_pages'&&typeof row.image_iv==='string'&&row.image_iv)return ['knowledge/'+row.doc_id+'/page-'+row.page+'-'+suffix(row.image_iv)];
 if(table==='work_knowledge_documents'&&typeof row.pdf_iv==='string'&&row.pdf_iv){
  const manifest=JSON.parse(row.pdf_iv) as {parts:{iv?:string}[]};
  return manifest.parts.flatMap((part,index)=>part.iv?['knowledge/'+row.id+'/source-'+index+'-'+suffix(part.iv)]:[]);
 }
 return [];
}

function base64(bytes:Uint8Array){
 let result='';
 for(let offset=0;offset<bytes.length;offset+=24576)result+=btoa(String.fromCharCode(...bytes.subarray(offset,offset+24576)));
 return result;
}

export async function recoverySnapshot(db:D1Database,bucket?:R2Bucket,scope='work'){
 await passwordTables(db);await smsTables(db);
 if(!bucket)throw new Denied(503,'Хранилище вложений недоступно');
 const snapshot=await captureRows(db,scope);
 return snapshotResponse(snapshot,key=>bucket.get(key).then(obj=>obj?.arrayBuffer()),scope);
}

export type Snapshot={createdAt:string;tables:{table:string;rows:Record<string,unknown>[]}[]};
export async function captureRows(db:D1Database,scope='work',now=Date.now()):Promise<Snapshot>{
 const schema=await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{name:string}>();
 const present=new Set(schema.results.map(r=>r.name));
 const tables=recoveryTables.filter(t=>t.includes('_knowledge_')===(scope==='knowledge')&&present.has(t));
 if(scope==='work'&&!['work_records','work_members','work_accounting_records','work_accounting_files','work_installer_files','work_engineering_files'].every(name=>present.has(name)))throw Error('Missing working table');
 const batch=await db.batch<Record<string,unknown>>(tables.map(t=>db.prepare('SELECT * FROM '+t)));
 return {createdAt:new Date(now).toISOString(),tables:tables.map((table,i)=>({table,rows:batch[i].results}))};
}
export function fileKeys(snapshot:Snapshot){
 const keys=new Set(snapshot.tables.flatMap(t=>t.rows.flatMap(row=>recoveryObjectKeys(t.table,row))));
 for(const key of keys)if(!validObjectKey(key))throw Error('Invalid attachment path');
 return [...keys];
}
export function validObjectKey(key:string){
 return /^(private|knowledge|sales-mail|sales-social)\/[A-Za-z0-9_./-]+$/.test(key)&&!key.split('/').some(p=>!p||p==='.'||p==='..');
}
export function snapshotResponse(snapshot:Snapshot,read:(key:string)=>Promise<ArrayBuffer|undefined>,scope='work'){
 const knownKeys=fileKeys(snapshot);
 async function* records(){
  const createdAt=snapshot.createdAt;
  let rowCount=0,fileCount=0;
  yield {type:'header',format:'p1-recovery-1',createdAt,scope,includesInbox:true};
  for(const {table,rows} of snapshot.tables){
   for(const row of rows){rowCount++;yield {type:'row',table,row};}
  }
  const writeFile=async function*(key:string){
   const buffer=await read(key);
   if(!buffer)throw new Error('Snapshot attachment is missing');
   const bytes=new Uint8Array(buffer);
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
   const sha256=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
   yield {type:'object',key,size:bytes.length,sha256};
   for(let offset=0;offset<bytes.length;offset+=65535)yield {type:'bytes',data:base64(bytes.subarray(offset,offset+65535))};
   fileCount++;
  };
  for(const key of knownKeys)yield* writeFile(key);
  yield {type:'complete',rowCount,fileCount};
 }
 const iterator=records(),encoder=new TextEncoder();
 const stream=new ReadableStream<Uint8Array>({
  async pull(controller){
   try{const next=await iterator.next();if(next.done)controller.close();else controller.enqueue(encoder.encode(JSON.stringify(next.value)+'\n'));}
   catch(error){controller.error(error);}
  },
  async cancel(){await iterator.return(undefined);},
 });
 return new Response(stream,{headers:{...responseHeaders,'Content-Type':'application/x-ndjson','Content-Disposition':'attachment; filename="P1-CONTROL-recovery.ndjson"'}});
}
