import {inquirySalesStage,phoneKey,type InquiryRow} from './inquiries-shared.ts';
import {salesStages,moscowDay,type SalesStage,type WorkTask} from './workflow-shared.ts';

export type SalesOrder={id:string;title:string;client?:string;phone?:string;source?:string;managerId?:string;managerName:string;salesStage?:SalesStage;quote?:number;contract?:number;revision:number;priority?:'normal'|'high'};
export type SalesCard={key:string;kind:'inquiry'|'order';id:string;stage:SalesStage;client:string;title:string;phone:string;source:string;managerId:string;managerName:string;amount:number;next:string;due:string;closed:boolean;status:string;priority:boolean;stageAssignee?:string;inbox?:boolean;lastMessage?:string;createdAt?:string};
export type SalesFilter={query:string;manager:string;attention:string;actorId:string};
export function salesCards(orders:SalesOrder[],inquiries:InquiryRow[],tasks:WorkTask[]):SalesCard[]{
 const linked = new Map(inquiries.filter(i=>i.orderId).map(i=>[i.orderId,i]));
 function currentHandoff(i?: InquiryRow) {
  const task = i?.stageTask;
  return task && !['done','cancelled'].includes(task.status) ? task : undefined;
 }
 const leads:SalesCard[]=inquiries.filter(i=>!i.orderId&&i.status!=='В сделке').map(i=>{
  const stage=inquirySalesStage(i), task=currentHandoff(i);
  return {key:'inquiry:'+i.id,kind:'inquiry',id:i.id,stage,client:i.client,title:i.subject,phone:i.phone,source:i.source,
   managerId:i.managerId,managerName:i.managerName,amount:0,next:task?.title||(i.callback?'Перезвонить':'Назначить следующий контакт'),
   due:task?.due||i.callback,closed:stage==='Отказ',status:i.status==='Новое'&&!!i.takenBy&&i.takenBy===i.managerId?'В работе':i.status,
   priority:false,inbox:stage===salesStages[0]&&i.status==="Новое"&&!i.salesStage&&!i.takenAt,lastMessage:[...i.history].reverse().find(e=>e.mail||e.social)?.text||i.history.at(-1)?.text,createdAt:i.createdAt,stageAssignee:task?.assigneeName};
 });
 const deals:SalesCard[]=orders.map(o=>{
  const task=tasks.filter(t=>t.orderId===o.id&&t.status==='open').sort((a,b)=>Date.parse(a.due)-Date.parse(b.due))[0],
   stage=o.salesStage||salesStages[0], handoff=currentHandoff(linked.get(o.id));
  return {key:'order:'+o.id,kind:'order',id:o.id,stage,client:o.client||'Клиент не указан',title:o.title,phone:o.phone||'',source:o.source||'',
   managerId:o.managerId||'',managerName:o.managerName,amount:o.contract||o.quote||0,next:task?.title||handoff?.title||'Нет следующей задачи',
   due:task?.due||handoff?.due||'',closed:['Выиграна','Отказ'].includes(stage),status:stage,priority:o.priority==='high',
   lastMessage:linked.get(o.id)?.history.at(-1)?.text,stageAssignee:task?undefined:handoff?.assigneeName};
 });
 return [...leads,...deals];
}
export function filterSales(cards:SalesCard[],f:SalesFilter,now=new Date()):SalesCard[]{
 const query=f.query.trim().toLowerCase(),digits=f.query.replace(/\D/g,'');
 return cards.filter(c=>{
  const matches=!query||[c.client,c.title,c.phone,c.source,c.id,c.managerName].some(v=>v.toLowerCase().includes(query))||digits.length>=3&&(phoneKey(c.phone).includes(phoneKey(f.query))||c.phone.replace(/\D/g,'').includes(digits));
  const manager=f.manager==='Все'||c.managerId===(f.manager==='Мои'?f.actorId:f.manager);
  const attention=f.attention==='Все'||!c.closed&&(f.attention==='Без следующего действия'?!c.due:!!c.due&&(f.attention==='Просроченные'?Date.parse(c.due)<now.getTime():moscowDay(new Date(c.due))<=moscowDay(now)));
  return matches&&manager&&attention;
 });
}
