import {Denied} from './model.ts';
import {moscowDay} from './workflow-shared.ts';

type Deal={id:string;title:string;contract:number;paid:number};
type Bill={number:string;counterparty:string;amount:number;due:string;status:string};
type Part={day:string;sum:number};
export type CashState={
 revision:number;
 opening?:{sum:number;at:number;facts:string};
 plans:{id:string;paid:number;parts:Part[]}[];
};
const cents=(value:number)=>Math.round(value*100);
const facts=(orders:Deal[],bills:Bill[])=>[orders.reduce((n,o)=>n+cents(o.paid),0),bills.reduce((n,b)=>n+(b.status==='paid'?cents(b.amount):0),0)].join('/');
const invalid=()=>new Denied(400,'Укажите корректную дату и сумму в рублях с точностью до копейки');
function sum(value:unknown){
 if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0||value>1e14)throw invalid();
 return value;
}
function part(value:unknown){
 if(!value||typeof value!=='object'||!('day' in value)||!('sum' in value))throw invalid();
 const day=value.day,amount=sum(value.sum);
 if(!amount||typeof day!=='string'||!/^20\d\d-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw invalid();
 return {day,sum:amount};
}
export function saveCash(current:CashState|undefined,orders:Deal[],bills:Bill[],body:Record<string,unknown>,now:Date):CashState{
 const prev=current??{revision:0,plans:[]};
 if(body.revision!==prev.revision||body.day!==moscowDay(now))throw new Denied(409,'Обновите календарь перед сохранением');
 const next={...prev,revision:prev.revision+1};
 if(body.kind==='opening'){
  if(body.facts!==facts(orders,bills))throw new Denied(409,'Оплаты изменились. Обновите календарь и сверьте остаток');
  next.opening={at:+now,sum:sum(body.sum),facts:body.facts};
 }else if(body.kind==='plan'){
  const order=orders.find(o=>o.id===body.id);
  if(!order||body.paid!==cents(order.paid)||body.contract!==cents(order.contract))throw new Denied(409,'Договор изменился. Обновите календарь');
  if(!Array.isArray(body.parts)||body.parts.length>24)throw invalid();
  const parts=body.parts.map(part).sort((a,b)=>a.day.localeCompare(b.day));
  if(parts.reduce((n,p)=>n+p.sum,0)>cents(order.contract)-cents(order.paid))throw new Denied(400,'График превышает остаток по договору');
  next.plans=prev.plans.filter(p=>p.id!==order.id);
  if(parts.length)next.plans.push({id:order.id,paid:body.paid,parts});
 }else throw invalid();
 return next;
}

export function cashCalendar(state:CashState|undefined,orders:Deal[],bills:Bill[],now:Date){
 const today=moscowDay(now),stamp=facts(orders,bills),base=state?.opening;
 const opening=base&&base.facts===stamp&&moscowDay(new Date(base.at))===today?base.sum:null;
 const events:{day:string;name:string;sum:number;id?:string}[]=[];
 const deals=orders.filter(o=>o.contract>o.paid).map(o=>{
  const plan=state?.plans.find(p=>p.id===o.id);
  const paid=cents(o.paid),contract=cents(o.contract);
  let allocated=Math.max(0,paid-(plan?.paid??paid)),remaining=contract-paid;
  const parts:Part[]=[];
  for(const p of plan?.parts??[]){
   const used=Math.min(allocated,p.sum);
   allocated-=used;
   const amount=Math.min(remaining,p.sum-used);
   if(amount>0){
    remaining-=amount;
    parts.push({day:p.day,sum:amount});
    events.push({day:p.day,name:o.title,sum:amount,id:o.id});
   }
  }
  return {id:o.id,title:o.title,paid,contract,parts,remaining};
 });
 let undated=0;
 for(const b of bills)if(b.status==='approved'){
  if(!b.due){undated+=cents(b.amount);continue}
  events.push({day:b.due,name:'№ '+b.number+' · '+b.counterparty,sum:-cents(b.amount)});
 }
 events.sort((a,b)=>a.day.localeCompare(b.day)||a.sum-b.sum);
 const overdue=events.filter(e=>e.day<today);
 const lateIn=overdue.reduce((n,e)=>n+Math.max(0,e.sum),0);
 const lateOut=overdue.reduce((n,e)=>n-Math.min(0,e.sum),0);
 let balance=opening;
 const days=Array.from({length:30},(_,i)=>{
  const day=new Date(Date.parse(today)+i*86400000).toISOString().slice(0,10);
  const items=events.filter(e=>e.day===day);
  const income=items.reduce((n,e)=>n+Math.max(0,e.sum),0);
  const expense=items.reduce((n,e)=>n-Math.min(0,e.sum),i===0?lateOut:0);
  if(balance!==null)balance+=income-expense;
  return {day,income,expense,balance};
 });
 return {today,revision:state?.revision??0,opening,at:base?.at,facts:stamp,deals,events,lateIn,lateOut,undated,days,
  unplanned:deals.reduce((n,d)=>n+d.remaining,0),
  horizons:[7,14,30].map(count=>{
   const period=days.slice(0,count);
   return {count,income:period.reduce((n,d)=>n+d.income,0),expense:period.reduce((n,d)=>n+d.expense,0),
    balance:period[count-1].balance,gap:period.find(d=>d.balance!==null&&d.balance<0)?.day,
    shortage:-Math.min(0,...period.map(d=>d.balance??0))};
  })};
}
export type CashCalendar=ReturnType<typeof cashCalendar>;
