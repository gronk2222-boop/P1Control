import {digest} from './api.ts';
import {Denied} from './model.ts';
import type {InstallerFileRuntime} from './installer-files.ts';
import type {InquiryState} from './inquiries.ts';
import {routeSalesMail} from './sales-mail.ts';

export type SocialLead={channel:'Instagram'|'Telegram';chat:string;name:string;key:string;text:string;at:number;file?:{name:string;data:Uint8Array};outgoing?:boolean;botId?:string;agent?:string};
const secret=(files:InstallerFileRuntime)=>crypto.subtle.importKey('raw',Uint8Array.from(atob(files.encryptionKey),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt','decrypt']);
export async function socialLead(db:D1Database,input:SocialLead,files?:InstallerFileRuntime){
 const {channel,chat,key,text,at,file,botId}=input;
 const hash=await digest(JSON.stringify([channel,botId,chat,key]));
 const ref=await digest(JSON.stringify([channel,botId,chat]));
 const row=await db.prepare("SELECT payload,version FROM work_records WHERE id='p1'").first<{payload:string;version:number}>();
 if(!row)throw new Denied(503);
 const state:InquiryState=JSON.parse(row.payload),all=state.inquiries??=[];
 const prior=all.find(i=>i.history.some(e=>e.social?.hash===hash));
 let i=prior||all.find(i=>i.creationKey===ref&&!i.orderId&&i.status!=='Отказ');
 const created=!i;
 if(!prior){
  const date=new Date(at).toISOString();
  if(!i){
   if(input.outgoing||(!file&&!/остекл|стеклопак|окн[аоуеы]|окон|витраж|балкон|панорам|террас|портал|фасад|двер|алюмини|веранд|стоимост|цен[ауы]|расч[её]т|рассчит|посчит|замер|заказат|winter garden|glazing|windows?/i.test(text)&&channel==='Telegram'))return {skipped:true};
   if(all.length>=2000)throw new Denied(409);
   const client=input.name.slice(0,160)||channel;
   i={id:crypto.randomUUID(),client,phone:'',source:channel,subject:(text||file?.name||channel).slice(0,500),status:'Новое',callback:'',managerId:'',createdBy:'social-inbox',createdAt:date,updatedAt:date,revision:0,creationKey:ref,history:[]};
   all.unshift(i);
  }
  if(i.history.length>=200)throw new Denied(409);
  const id=crypto.randomUUID();
  if(file){
   if(!files?.bucket||file.data.length>20*1024*1024)throw new Denied(413);
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(id)},await secret(files),new Uint8Array(file.data));
   await files.bucket.put('sales-social/'+id,await new Blob([iv,cipher]).arrayBuffer());
  }
  i.history.push({id,actorId:input.agent||'social-inbox',actorName:input.outgoing?'Менеджер':input.name,at:date,text:text.slice(0,4096),social:{hash,names:file?[file.name.replace(/[\x00-\x1f/\\]/g,'_').slice(0,170)]:[]}});
  if(input.outgoing&&input.agent===i.managerId){i.takenAt=date;i.takenBy=input.agent}
  i.updatedAt=date;i.revision++;
  const saved=await db.prepare("UPDATE work_records SET payload=?,version=version+1 WHERE id='p1' AND version=?").bind(JSON.stringify(state),row.version).run();
  if(!saved.meta.changes){if(file)await files?.bucket?.delete('sales-social/'+id);throw new Denied(409)}
 }
 if(!i)throw new Denied(409);
 await routeSalesMail(db);
 if(botId)await db.prepare("UPDATE work_tg_threads SET assignee=(SELECT json_extract(j.value,'$.managerId') FROM work_records r,json_each(r.payload,'$.inquiries') j WHERE r.id='p1' AND json_extract(j.value,'$.id')=?) WHERE bot_id=? AND chat_id=?").bind(i.id,botId,chat).run();
 return {id:i.id,created,duplicate:!!prior};
}
export async function socialDownload(files:InstallerFileRuntime,id:string,name:string){
 const obj=await files.bucket?.get('sales-social/'+id);
 if(!obj)throw new Denied(404);
 const data=new Uint8Array(await obj.arrayBuffer());
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:new TextEncoder().encode(id)},await secret(files),data.slice(12));
 return new Response(raw,{headers:{'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(name).replaceAll("'","%27"),'Cache-Control':'private, no-store','Content-Type':'application/octet-stream','X-Content-Type-Options':'nosniff'}});
}

// Recover a failed Telegram attachment only for an existing, verified inbound event.
export async function restoreTelegramFile(db:D1Database,files:InstallerFileRuntime,botId:string,chat:string,key:string,name:string,data:Uint8Array){
 const hash=await digest(JSON.stringify(['Telegram',botId,chat,key]));
 const source=await db.prepare("SELECT body FROM work_tg_messages WHERE bot_id=? AND chat_id=? AND id=? AND status='received'").bind(botId,chat,'tg:'+key).first<{body:string}>();
 if(!source?.body.includes('Вложение доступно только в Telegram')||!files.bucket||!data.length||!name)throw new Denied(409);
 const row=await db.prepare("SELECT payload,version FROM work_records WHERE id='p1'").first<{payload:string;version:number}>();
 if(!row)throw new Denied(503);
 const state:InquiryState=JSON.parse(row.payload);
 const i=state.inquiries?.find(x=>x.createdBy==='social-inbox'&&x.history.some(e=>e.social?.hash===hash));
 const e=i?.history.find(x=>x.social?.hash===hash);
 if(!i||!e?.social||e.social.names.length)throw new Denied(409);
 const id=crypto.randomUUID(),iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(id)},await secret(files),new Uint8Array(data));
 await files.bucket.put('sales-social/'+id,await new Blob([iv,cipher]).arrayBuffer());
 e.id=id;e.social.names=[name.replace(/[\x00-\x1f/\\]/g,'_').slice(0,170)];
 const clean=(s:string)=>s.split('[Вложение доступно только в Telegram')[0].trim();
 i.subject=clean(i.subject)||name;e.text=clean(e.text)+' · Файл восстановлен вручную';i.revision++;
 const saved=await db.prepare("UPDATE work_records SET payload=?,version=version+1 WHERE id='p1' AND version=?").bind(JSON.stringify(state),row.version).run();
 if(!saved.meta.changes){await files.bucket.delete('sales-social/'+id);throw new Denied(409)}
 return {id:i.id,restored:true};
}
