import {Denied} from './model.ts';
import type {BillingState} from './billing.ts';
async function changeQueue<T>(db:D1Database,change:(s:BillingState)=>{changed:boolean;value:T}){
 for(let n=0;n<4;n++){
  const row=await db.prepare("SELECT payload,version FROM work_records WHERE id='p1'").first<{payload:string;version:number}>();
  if(!row)return null;
  const s=JSON.parse(row.payload) as BillingState,result=change(s);
  if(!result.changed)return result.value;
  const update=await db.prepare("UPDATE work_records SET payload=?,version=version+1 WHERE id='p1' AND version=?").bind(JSON.stringify(s),row.version).run();
  if(update.meta.changes===1)return result.value;
 }
 throw new Denied(409,'Очередь изменилась');
}
export async function claimBillMail(db:D1Database,now=Date.now()){
 const active=await db.prepare("SELECT telegram_id FROM work_members WHERE status='active'").all<{telegram_id:string}>();
 const actors=new Set(active.results.map(a=>'tg-'+a.telegram_id));
 return changeQueue(db,s=>{
  let changed=false;
  for(const m of s.billMail??[])if(m.state==='sending'&&(m.attemptedAt??0)<now-15*60000){m.state='unknown';changed=true;}
  for(const m of s.billMail??[]){
   if(m.state!=='queued')continue;
   if(!actors.has(m.actorId)||!s.generatedBills?.some(b=>b.id===m.billId)){m.state='failed';changed=true;continue;}
   m.state='sending';m.attemptedAt=now;
   return {changed:true,value:{id:m.id,to:m.to,subject:m.subject,body:m.body}};
  }
  return {changed,value:null};
 });
}
export async function confirmBillMail(db:D1Database,b:Record<string,unknown>){
 const {id,status,messageId}=b;
 if(typeof id!=='string'||!['sent','failed','unknown'].includes(String(status))||status==='sent'&&(typeof messageId!=='string'||!/^[a-zA-Z0-9_-]{4,120}$/.test(messageId)))throw new Denied(400);
 return changeQueue(db,s=>{
  const m=s.billMail?.find(m=>m.id===id);if(!m)throw new Denied(404);
  if(m.state===status&&(status!=='sent'||m.messageId===messageId))return {changed:false,value:{ok:true}};
  if(m.state!=='sending')throw new Denied(409,'Результат уже сохранён');
  m.state=status as 'sent'|'failed'|'unknown';if(status==='sent')m.messageId=messageId as string;
  const bill=s.generatedBills?.find(b=>b.id===m.billId);
  s.audit.push({id:crypto.randomUUID(),actorId:m.actorId,orderId:bill?.orderId||null,at:new Date().toISOString(),action:'bill-mail-result',result:'Счёт '+(bill?.number??'')+' · '+({sent:'почта подтвердила отправку',failed:'отправка отклонена',unknown:'отправка не подтверждена'}[m.state])});
  return {changed:true,value:{ok:true}};
 });
}
