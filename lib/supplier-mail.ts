import {Denied,type Actor} from './model.ts';
import {coatingOverview,type OperationsState} from './operations.ts';

export type SupplierMail = {
 id:string;coatingId:string;supplierId:string;to:string;subject:string;body:string;
 createdAt:number;actorId:string;state:'queued'|'sending'|'sent'|'unknown'|'failed';
 attemptedAt?:number;messageId?:string;
};
type MailState=OperationsState&{supplierMail?:SupplierMail[]};
type Stored={payload:string;version:number};
const validEmail=(value:string)=>/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);

export function queueSupplierMail(state:MailState,actor:Actor,id:unknown,revision:unknown){
 const view=coatingOverview(state,actor),row=view.rows.find(row=>row.id===id);
 if(!row)throw new Denied(404,'Заявка недоступна');
 if(row.revision!==revision)throw new Denied(409,'Заявка изменилась. Обновите раздел.');
 state.supplierMail??=[];
 const recipients=[...new Map(row.suppliers.flatMap(s=>{
  const email=view.partners.find(p=>p.id===s.id&&p.kind==='coating')?.email;
  return email&&validEmail(email)?[[email.toLowerCase(),{email,supplier:s.id}] as const]:[];
 })).values()];
 if(!recipients.length)throw new Denied(400,'У выбранных партнёров не указана почта');
 const now=Date.now(),reference=row.id.slice(0,8);
 const subject='Запрос на покраску · P1 '+reference;
 const body=['Добрый день!','Просим сообщить цену и ближайшую свободную дату покраски.','',
  'Профиль: '+row.profile,'Цвет / RAL: '+row.color,'Объём: '+row.quantity,'Нужно к: '+row.deadline,
  '', 'Производство №1 · запрос '+reference].join('\n');
 let queued=0;
 for(const {email,supplier} of recipients){
  if(state.supplierMail.some(item=>item.coatingId===row.id&&item.to.toLowerCase()===email.toLowerCase()))continue;
  state.supplierMail.push({id:crypto.randomUUID(),coatingId:row.id,supplierId:supplier,to:email,subject,body,createdAt:now,actorId:actor.id,state:'queued'});
  queued++;
 }
 return {queued};
}

async function update<T>(db:D1Database,change:(state:MailState)=>{changed:boolean;result:T}){
 for(let attempt=0;attempt<4;attempt++){
  const row=await db.prepare("SELECT payload,version FROM work_records WHERE id='p1'").first<Stored>();
  if(!row)return null;
  const state=JSON.parse(row.payload) as MailState,{changed,result}=change(state);
  if(!changed)return result;
  const resultWrite=await db.prepare("UPDATE work_records SET payload=?,version=version+1 WHERE id='p1' AND version=?").bind(JSON.stringify(state),row.version).run();
  if(resultWrite.meta.changes===1)return result;
 }
 throw new Denied(409,'Очередь изменилась, повторите запрос');
}

export async function claimSupplierMail(db:D1Database,now=Date.now()){
 return update(db,state=>{
  const mail=state.supplierMail??[];
  let changed=false;
  for(const item of mail)if(item.state==='sending'&&(item.attemptedAt??0)<now-15*60000){item.state='unknown';changed=true;}
  const item=mail.find(item=>item.state==='queued');
  if(!item)return {changed,result:null};
  const row=state.coating?.find(r=>r.id===item.coatingId);
  const current=state.directory?.find(p=>p.kind==='coating'&&p.id===item.supplierId);
  if(!row||current?.email.toLowerCase()!==item.to.toLowerCase()){
   item.state='failed';return {changed:true,result:null};
  }
  item.state='sending';item.attemptedAt=now;
  return {changed:true,result:{id:item.id,to:item.to,subject:item.subject,body:item.body}};
 });
}

export async function confirmSupplierMail(db:D1Database,b:Record<string,unknown>){
 const id=b.id,status=b.status,messageId=b.messageId;
 if(typeof id!=='string'||!['sent','unknown','failed'].includes(String(status))||
    (status==='sent'&&(typeof messageId!=='string'||!/^[a-zA-Z0-9_-]{4,120}$/.test(messageId))))throw new Denied(400);
 return update(db,state=>{
  const item=state.supplierMail?.find(item=>item.id===id);
  if(!item)throw new Denied(404);
  if(item.state===status&&(status!=='sent'||item.messageId===messageId))return {changed:false,result:{ok:true}};
  if(item.state!=='sending')throw new Denied(409,'Результат уже зафиксирован');
  item.state=status as 'sent'|'unknown'|'failed';
  if(status==='sent')item.messageId=messageId as string;
  return {changed:true,result:{ok:true}};
 });
}
