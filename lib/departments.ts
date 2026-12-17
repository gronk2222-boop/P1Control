import {Denied,type Actor,type State} from './model.ts';
import type {ObjectWork} from './object-coordination.ts';
export type Department='marketing'|'lawyer'|'team';
export type DepartmentTask={objectWork?:ObjectWork;id:string;department:Department;title:string;description:string;channel:string;assigneeId:string;authorId:string;due:string;status:'open'|'in_progress'|'review'|'done'|'cancelled';report:string;revision:number;createdAt:string;updatedAt:string};
export type LegalReview={id:string;number:string;counterparty:string;status:'review'|'changes'|'approved';comment:string;revision:number;authorId:string;updatedAt:string};
export type DepartmentState=State&{departmentTasks?:DepartmentTask[];legalReviews?:LegalReview[];departmentTaskHistory?:DepartmentTask[];legalReviewHistory?:LegalReview[]};
export const departmental=(a:Actor)=>a.active&&!['customer','partner'].includes(a.role);
const text=(v:unknown,n:number,required=false)=>{if(typeof v!=='string'||v.length>n||required&&!v.trim())throw new Denied(400,'Проверьте поля карточки');return v.trim()};
export function departmentAccess(a:Actor,d:unknown){if(!departmental(a)||!['marketing','lawyer','team'].includes(String(d))||d!=='team'&&a.role!=='director'&&a.role!==d)throw new Denied();}
export function taskVisible(a:Actor,t:DepartmentTask){return departmental(a)&&(a.role==='director'||t.authorId===a.id||t.assigneeId===a.id);}
export function departmentAssignees(s:DepartmentState,a:Actor,d:Department){
 return s.actors.filter(person=>departmental(person)&&(
  a.role==='director'&&(d==='team'||person.role===d||person.role==='director')||
  person.id===a.id||
  a.role==='engineer'&&d==='team'&&['engineer','production','installer'].includes(person.role)
 ));
}
export function departmentOverview(s:DepartmentState,a:Actor,d:Department){
 departmentAccess(a,d);
 return {tasks:(s.departmentTasks??[]).filter(t=>t.department===d&&taskVisible(a,t)),
  history:(s.departmentTaskHistory??[]).filter(t=>t.department===d&&taskVisible(a,t)),
  staff:departmentAssignees(s,a,d).map(({id,name,role})=>({id,name,role})),
  canAssign:a.role==='director',canManageOwn:a.role==='engineer'&&d==='team',actorId:a.id};
}
export function createTeamHandoff(s: DepartmentState, a: Actor, assignee: Actor, title: string, description: string) {
 const tasks = s.departmentTasks ??= [];
 if (tasks.length >= 3000) throw new Denied(409, 'Достигнут лимит задач');
 const now = new Date(), id = crypto.randomUUID();
 const task: DepartmentTask = {
  id, department: 'team', title, description, channel: '', assigneeId: assignee.id, authorId: a.id,
  due: new Date(now.getTime() + 86400000).toISOString(), status: 'open', report: '', revision: 1,
  createdAt: now.toISOString(), updatedAt: now.toISOString(),
 };
 tasks.unshift(task);
 (s.departmentTaskHistory ??= []).push(structuredClone(task));
 return task;
}
export function cancelTeamHandoff(s: DepartmentState, id?: string) {
 const task = id && s.departmentTasks?.find(task => task.id === id);
 if (!task || !['open', 'in_progress', 'review'].includes(task.status)) return;
 task.status = 'cancelled';
 task.revision++;
 task.updatedAt = new Date().toISOString();
 (s.departmentTaskHistory ??= []).push(structuredClone(task));
}
export function saveDepartmentTask(s:DepartmentState,a:Actor,b:Record<string,unknown>,objectWork?:ObjectWork){
 const id=text(b.id,36,true);if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw new Denied(400);
 s.departmentTasks??=[];const old=s.departmentTasks.find(t=>t.id===id);
 if(old&&!taskVisible(a,old))throw new Denied(404);
 if(b.revision!==(old?.revision??0))throw new Denied(409,'Задача уже изменена. Обновите раздел.');
 const now=new Date().toISOString();
 const managesOwn=old?.department==='team'&&a.role==='engineer'&&old.authorId===a.id;
 if(b.action==='report'){
  if(!old||!['open','in_progress','review'].includes(old.status)||a.role!=='director'&&old.assigneeId!==a.id)throw new Denied();
  const status=String(b.status);if(!['in_progress','review'].includes(status))throw new Denied(400);
  const report=text(b.report??'',8000,status==='review');Object.assign(old,{report,status,revision:old.revision+1,updatedAt:now});
 }else if(b.action==='accept'||b.action==='cancel'){
  if(!old||a.role!=='director'&&!managesOwn||['done','cancelled'].includes(old.status)||b.action==='accept'&&old.status!=='review')throw new Denied();
  old.status=b.action==='accept'?'done':'cancelled';old.revision++;old.updatedAt=now;
 }else{
  const d=b.department as Department;departmentAccess(a,d);
  if(old&&(old.objectWork||old.department!==d||a.role==='engineer'&&!managesOwn))throw new Denied();
  if(old&&['done','cancelled'].includes(old.status))throw new Denied(409);
  const assigneeId=text(b.assigneeId,80,true);
  if(!objectWork&&!departmentAssignees(s,a,d).some(person=>person.id===assigneeId))throw new Denied(400,'Выберите сотрудника этого отдела');
  const due=text(b.due,30,true);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+03:00$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(Date.parse(due)+10800000).toISOString().slice(0,16)!==due.slice(0,16))throw new Denied(400,'Укажите срок по Москве');
  if(!old&&s.departmentTasks.length>=3000)throw new Denied(409,'Достигнут лимит задач');
  const next:DepartmentTask={...(objectWork?{objectWork}:{}),id,department:d,title:text(b.title,200,true),description:text(b.description??'',8000),channel:text(b.channel??'',180),assigneeId,authorId:old?.authorId??a.id,due,status:old?.status??'open',report:old?.report??'',revision:(old?.revision??0)+1,createdAt:old?.createdAt??now,updatedAt:now};
  if(old)Object.assign(old,next);else s.departmentTasks.unshift(next);
 }
 s.departmentTaskHistory??=[];s.departmentTaskHistory.push(structuredClone(s.departmentTasks.find(t=>t.id===id)!));
 s.audit.push({id:crypto.randomUUID(),actorId:a.id,orderId:null,action:'department-task-'+String(b.action??'save'),result:'Задача отдела '+id,at:now});return {id};
}
export function saveLegalReview(s:DepartmentState,a:Actor,b:Record<string,unknown>){
 departmentAccess(a,'lawyer');const id=text(b.id,100,true);s.legalReviews??=[];const old=s.legalReviews.find(r=>r.id===id);
 if(b.revision!==(old?.revision??0))throw new Denied(409,'Документ уже изменён');
 const status=String(b.status);if(!['review','changes','approved'].includes(status))throw new Denied(400);
 const next:LegalReview={id,number:text(b.number??'',100),counterparty:text(b.counterparty??'',300),status:status as LegalReview['status'],comment:text(b.comment??'',8000,status==='changes'),revision:(old?.revision??0)+1,authorId:a.id,updatedAt:new Date().toISOString()};
 if(old)Object.assign(old,next);else s.legalReviews.push(next);s.legalReviewHistory??=[];s.legalReviewHistory.push(structuredClone(next));
 s.audit.push({id:crypto.randomUUID(),actorId:a.id,orderId:null,action:'legal-review',result:'Юридическое согласование '+(next.number||id)+' · '+status,at:next.updatedAt});return {id};
}
