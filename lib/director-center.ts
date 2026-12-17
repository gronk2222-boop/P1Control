import type {CostRow} from './object-costs.ts';
import {isOpenOrder,moscowDay,workflowStages,type WorkflowFields} from './workflow-shared.ts';
import type {Attendance} from './timesheet-shared.ts';
import type {Order} from './model.ts';

export function directorFigures(orders:(Order&WorkflowFields)[],entries:Attendance[],now=new Date(),confirmed=new Map<string,number>(),rows:CostRow[]=[]){
 const today=moscowDay(now), time=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
 const yesterday=moscowDay(new Date(now.getTime()-86400000));
 const present=new Set(entries.filter(e=>!e.planned&&e.status==='working'&&e.start&&(
  e.day===today&&e.start<=time&&(!e.end||e.nextDay||e.end>time)||
  e.day===yesterday&&e.nextDay&&e.end>time)).map(e=>e.employeeId));
 const production=orders.filter(o=>isOpenOrder(o)&&workflowStages(o).executionStage==='Производство');
 const contracts=orders.filter(o=>o.contract>0);
 const indexed=new Map(rows.map(r=>[r.id,r]));
 const projects=contracts.map(o=>{
  const row=indexed.get(o.id);
  if(row?.status==='Сверено'&&row.result?.net!=null)return {id:o.id,title:o.title,profit:row.result.net/100,margin:row.result.margin,verified:true};
  const cost=o.cost||confirmed.get(o.id)||0;
  return {id:o.id,title:o.title,verified:false,profit:cost>0?o.contract-cost:null,margin:cost>0?(o.contract-cost)*100/o.contract:null};
 })
 .sort((a,b)=>(a.margin??Infinity)-(b.margin??Infinity));
 return {present:present.size,production:production.length,area:production.reduce((n,o)=>n+(o.area||0),0),
  contracts:contracts.length,revenue:contracts.reduce((n,o)=>n+o.contract,0),paid:contracts.reduce((n,o)=>n+o.paid,0),
  balance:contracts.reduce((n,o)=>n+Math.max(0,o.contract-o.paid),0),projects,
  late:orders.filter(o=>isOpenOrder(o)&&o.due&&o.due<today).length};
}

type ActionTask={orderId:string;title:string;due:string;assigneeName:string;status:string};
type ActionBill={number:string;amount:number;due:string;status:string;orderId?:string};
export function directorActions(orders:(Order&WorkflowFields)[],tasks:ActionTask[],bills:ActionBill[],now:Date){
 const day=moscowDay(now);
 const days=(due:string)=>(Date.parse(day)-Date.parse(due))/86400000;
 const titles=new Map(orders.map(o=>[o.id,o.title]));
 const delayed=orders.filter(o=>isOpenOrder(o)&&o.due&&o.due<day)
  .map(o=>({id:o.id,title:o.title,stage:workflowStages(o).executionStage,days:days(o.due),due:o.due,readiness:o.readiness}))
  .sort((a,b)=>b.days-a.days);
 const outstanding=orders.filter(o=>o.contract>0&&o.contract>o.paid)
  .map(o=>({id:o.id,title:o.title,amount:Math.round((o.contract-o.paid)*100)/100}))
  .filter(o=>o.amount>0).sort((a,b)=>b.amount-a.amount);
 const overdue=tasks.filter(t=>t.status==='open'&&Date.parse(t.due)<+now)
  .map(t=>({id:t.orderId,title:titles.get(t.orderId),task:t.title,person:t.assigneeName,due:t.due}))
  .sort((a,b)=>Date.parse(a.due)-Date.parse(b.due));
 const payable=bills.filter(b=>b.status==='approved'&&b.due&&b.due<day)
  .map(b=>({number:b.number,amount:b.amount,due:b.due,title:titles.get(b.orderId??'')}))
  .sort((a,b)=>a.due.localeCompare(b.due));
 return {delayed,outstanding,overdue,payable};
}
