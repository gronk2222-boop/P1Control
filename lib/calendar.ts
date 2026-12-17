import {taskVisible,type DepartmentState} from './departments.ts';
import {Denied,visible,type Actor} from './model.ts';
import {technicalAccess} from './engineering.ts';
import type {EngineeringState} from './engineering-shared.ts';
import type {OperationsState} from './operations.ts';
import type {BillingState} from './billing.ts';
export type PersonalEvent={entryType?:string;id:string;actorId:string;title:string;start:string;note:string;remindMinutes:number;status:'open'|'done'|'cancelled';revision:number;createdAt:string;updatedAt:string};
export type CalendarState=DepartmentState&EngineeringState&OperationsState&BillingState&{calendarEvents?:PersonalEvent[]};
export type CalendarItem={entryType?:string;id:string;title:string;start:string;end?:string;note:string;kind:string;assigneeName?:string;personal:boolean;revision?:number;remindMinutes?:number;status:string};
const text=(v:unknown,max:number,required=false)=>{if(typeof v!=='string'||v.length>max||required&&!v.trim())throw new Denied(400,'Проверьте поля события');return v.trim();};
// Only legacy records without a type used the alarm setting to identify notes.
export function personalEntryType(e:{entryType?:string;remindMinutes?:number}){
 return e.entryType??(e.remindMinutes===-1?'note':'reminder');
}
export function calendarView(items:CalendarItem[],notesOnly:boolean){
 const scoped=notesOnly?items.filter(e=>e.personal&&personalEntryType(e)==='note'):items;
 return {
  active:scoped.filter(e=>e.status==='open'),
  history:scoped.filter(e=>e.personal&&e.status!=='open')
 };
}
export function calendarItems(s:CalendarState,a:Actor){
 const items:CalendarItem[]=(s.calendarEvents??[]).filter(e=>e.actorId===a.id).map(e=>{
  const entryType=personalEntryType(e);
  return {...e,entryType,personal:true,kind:entryType==='note'?'Личная заметка':entryType==='event'?'Событие':'Напоминание'};
 });
 for(const t of s.departmentTasks??[])if((a.role!=='logistician'||(t.assigneeId===a.id&&t.objectWork?.kind==='logistics'))&&taskVisible(a,t)&&!['done','cancelled'].includes(t.status))items.push({id:'department:'+t.department+':'+t.id,title:t.title,start:t.due,note:t.description,assigneeName:s.actors.find(person=>person.id===t.assigneeId)?.name,kind:t.department==='marketing'?'Маркетинг':t.department==='lawyer'?'Юридический отдел':'Задача команды',personal:false,status:'open'});
 const orders=new Set(s.orders.filter(o=>visible(a,o)||technicalAccess(a,o)).map(o=>o.id));
 for(const t of s.tasks??[])if(t.assigneeId===a.id&&orders.has(t.orderId)&&t.status==='open')items.push({id:'task:'+t.id,title:t.title,start:t.due,note:'Объект '+t.orderId,kind:'Задача',personal:false,status:'open'});
 const profiles=new Set((s.installerProfiles??[]).filter(p=>p.telegramActorId===a.id).map(p=>p.id));
 for(const v of s.installationVisits??[])if(['planned','confirmed'].includes(v.status)&&(a.role==='installer'?profiles.has(v.profileId):['director','accountant','manager','engineer'].includes(a.role)&&orders.has(v.orderId)))items.push({id:'visit:'+v.id,title:v.kind==='measurement'?'Замер':'Монтаж',start:v.start,end:v.end,note:[v.orderId,v.address,v.instructions].join('\n'),kind:'Выезд',personal:false,status:'open'});
 for(const r of s.trips??[])if(['planned','in_transit'].includes(r.status)&&((a.role==='logistician'?r.releaseDispatch===true:r.routeRecipient===a.id)||['director','manager','engineer'].includes(a.role)&&(!r.orderId||orders.has(r.orderId))))items.push({id:'trip:'+r.id,title:'Перевозка: '+r.cargo,start:r.deadline+'T09:00:00+03:00',note:[r.pickup,r.destination].join(' → '),kind:'Логистика · срок на дату',personal:false,status:'open'});
 for(const i of s.inquiries??[])if(i.managerId===a.id&&!i.orderId&&i.status!=='Отказ'&&i.callback)items.push({id:'callback:'+i.id,title:'Перезвонить клиенту',start:i.callback,note:i.id,kind:'Перезвон',personal:false,status:'open'});
 if(a.role!=='engineer'&&a.role!=='logistician')for(const b of s.generatedBills??[])if(b.authorId===a.id||['director','accountant'].includes(a.role))items.push({id:'bill:'+b.id,title:'Проверить расчёты по счёту '+b.number,start:b.due+'T09:00:00+03:00',note:b.seller.name,kind:'Счёт · срок на дату',personal:false,status:'open'});
 return items.filter(e=>Number.isFinite(Date.parse(e.start))).sort((x,y)=>Date.parse(x.start)-Date.parse(y.start));
}
export function saveCalendarEvent(s:CalendarState,a:Actor,b:Record<string,unknown>){
 const id=text(b.id,36,true);if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw new Denied(400);
 s.calendarEvents??=[];const old=s.calendarEvents.find(e=>e.id===id);
 if(old&&old.actorId!==a.id)throw new Denied(404,'Событие недоступно');
 if(b.revision!==(old?.revision??0))throw new Denied(409,'Событие уже изменено. Обновите календарь.');
 const now=new Date().toISOString();
 if(b.action==='status'){
  if(!old||!['done','cancelled'].includes(String(b.status))||old.status!=='open')throw new Denied(409);
  old.status=b.status as 'done'|'cancelled';old.revision++;old.updatedAt=now;
 }else{
  if(old&&old.status!=='open')throw new Denied(409,'Завершённое событие не изменяется');
  const entryType=b.entryType??(old?personalEntryType(old):'reminder');
  if(typeof entryType!=='string'||!['note','event','reminder'].includes(entryType))throw new Denied(400,'Выберите тип записи');
  const title=text(b.title,180,true),note=text(b.note??'',1000),raw=text(b.start,30,true),d=new Date(raw);
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+03:00$/.test(raw)||!Number.isFinite(d.getTime())||new Date(d.getTime()+3*3600000).toISOString().slice(0,16)!==raw.slice(0,16)||(entryType!=='note'&&b.remindMinutes!==-1&&d.getTime()<=Date.now()))throw new Denied(400,'Выберите будущую дату и время по Москве');
  const remindMinutes=b.remindMinutes;if(![-1,0,60,1440].includes(Number(remindMinutes))||typeof remindMinutes!=='number')throw new Denied(400,'Выберите срок напоминания');
  if(!old&&s.calendarEvents.filter(e=>e.actorId===a.id&&e.status==='open').length>=300)throw new Denied(409,'Сначала завершите старые события');
  const next:PersonalEvent={entryType,id,actorId:a.id,title,note,start:d.toISOString(),remindMinutes,status:'open',revision:(old?.revision??0)+1,createdAt:old?.createdAt??now,updatedAt:now};
  if(old)Object.assign(old,next);else s.calendarEvents.push(next);
 }
 s.audit.push({id:crypto.randomUUID(),actorId:a.id,orderId:null,at:now,action:'calendar-save',result:'Обновлено личное событие календаря'});
 return {id};
}
export function calendarIcs(items:CalendarItem[]){
 const escape=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r/g,'');
 const date=(s:string)=>new Date(s).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//P1 CONTROL//Calendar//RU','CALSCALE:GREGORIAN'];
 for(const e of items.filter(e=>e.status==='open')){
  rows.push('BEGIN:VEVENT','UID:'+escape(e.id)+'@p1-control','DTSTAMP:'+date(new Date().toISOString()),'DTSTART:'+date(e.start),'DTEND:'+date(e.end??new Date(Date.parse(e.start)+30*60000).toISOString()),'SUMMARY:'+escape(e.title),'DESCRIPTION:'+escape(e.note));
  if(e.remindMinutes!==-1)rows.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Напоминание','TRIGGER:-PT'+(e.remindMinutes??60)+'M','END:VALARM');rows.push('END:VEVENT');
 }
 rows.push('END:VCALENDAR');
 return rows.map(line=>{const parts:string[]=[];let chunk='',bytes=0;for(const c of line){const n=new TextEncoder().encode(c).length;if(bytes+n>74){parts.push(chunk);chunk=' ';bytes=1;}chunk+=c;bytes+=n;}parts.push(chunk);return parts.join('\r\n');}).join('\r\n')+'\r\n';
}
