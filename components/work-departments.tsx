'use client';
import {useRef,useState} from 'react';
import {useWorkResource} from './use-work-resource';

import WorkProfileDialog from './work-profile-dialog';
import {clientId} from '../lib/client-id';
import type {Department,DepartmentTask} from '../lib/departments';
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type FileRow={id:string;record_id:string;name:string};
type Data={tasks:DepartmentTask[];history:DepartmentTask[];staff:{id:string;name:string;role:string}[];canAssign:boolean;canManageOwn?:boolean;actorId:string;files:FileRow[];fileStorage:boolean};
const statuses:Record<string,string>={open:'Поставлена',in_progress:'В работе',review:'На проверке',done:'Принята',cancelled:'Отменена',changes:'Нужны правки',approved:'Согласован'};
const blank=()=>({id:clientId(),revision:0,title:'',description:'',channel:'',assigneeId:'',due:new Date(Date.now()+86400000+10800000).toISOString().slice(0,16),report:''});
const local=(s:string)=>s?new Date(Date.parse(s)+10800000).toISOString().slice(0,16):'';
async function download(request:Request,path:string,name:string){const blob=await request<Blob>(path),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export default function WorkDepartments({request,department,readOnly=false,createDay,initialTaskId,onCreated,initialAssignee,onCancelCreate}:{request:Request;department:Department;readOnly?:boolean;createDay?:string;initialAssignee?:string;onCancelCreate?:()=>void;initialTaskId?:string;onCreated?:(day:string)=>void}){
 const [data,setData]=useState<Data|null>(null),[draft,setDraft]=useState<ReturnType<typeof blank>|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[filter,setFilter]=useState('open'),[selected,setSelected]=useState(''),[report,setReport]=useState('');
 const initial=useRef(false);
 const title=department==='marketing'?'Маркетинг':department==='lawyer'?'Задачи юриста':'Задачи команды';
 function acceptDepartment(data:Data){
  setData(data);
  if(initial.current)return;
  initial.current=true;
  if(createDay&&!readOnly){
   const start=blank();
   setDraft({...start,due:createDay+'T'+start.due.slice(11),assigneeId:data.staff.find(person=>person.id===initialAssignee)?.id??data.actorId});
  }else if(initialTaskId){
   const task=data.tasks.find(entry=>entry.id===initialTaskId);
   if(task){setSelected(task.id);setReport(task.report)}
  }
 }
 const load=useWorkResource<Data>('departments?department='+department,request,acceptDepartment,setError,20000);
 async function act(fn:()=>Promise<unknown>){if(busy)return;setBusy(true);setError('');try{await fn();await load();}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const task=data?.tasks.find(t=>t.id===selected);
 const canManage=!readOnly&&!!task&&(data?.canAssign||data?.canManageOwn&&task.authorId===data.actorId)&&!['done','cancelled'].includes(task.status);
 const canReport=!readOnly&&!!task&&(data?.canAssign||task.assigneeId===data?.actorId)&&!['done','cancelled'].includes(task.status);
 return <section className="p1-panel"><div className="p1-section-head"><h2>{title}</h2>{!readOnly&&data&&<button className="p1-primary" onClick={()=>setDraft({...blank(),assigneeId:data?.actorId??''})}>Добавить задачу</button>}</div>
 <p>{department==='marketing'?'Соцсети, сайты, контент и реклама. Задача → работа → отчёт → приёмка.':department==='lawyer'?'Согласование, правки и юридические поручения.':'Поручения сотрудникам компании без обязательной привязки к объекту.'}</p>
 {error&&<p className="p1-error" role="alert">{error}</p>}
 <div className="p1-filter-row"><label>Показывать<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="open">Текущие</option><option value="all">Все</option><option value="review">На проверке</option></select></label><button onClick={()=>act(load)} disabled={busy}>Обновить</button></div>
 {!data?.tasks.length&&<p>Поручений пока нет.</p>}
 <div className="p1-department-list">{data?.tasks.filter(t=>filter==='all'||filter==='review'?filter==='all'||t.status==='review':!['done','cancelled'].includes(t.status)).map(t=><button key={t.id} className="p1-department-card" onClick={()=>{setSelected(t.id);setReport(t.report)}}><strong>{t.title}</strong><span>{statuses[t.status]} · {data.staff.find(p=>p.id===t.assigneeId)?.name||'Исполнитель'}</span><span>{new Date(t.due).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})}</span>{t.channel&&<small>{t.channel}</small>}</button>)}</div>
 {draft&&<WorkProfileDialog title="Задача" busy={busy} error={error} onClose={()=>{setDraft(null);if(createDay)onCancelCreate?.()}}><form className="p1-form" onSubmit={e=>{e.preventDefault();act(async()=>{await request('department-task-save',{...draft,department,due:draft.due.slice(0,16)+':00+03:00'});const date=draft.due.slice(0,10);setDraft(null);onCreated?.(date)})}}>
 <label>Что сделать<input required maxLength={200} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label><label>Описание<textarea maxLength={8000} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
 <label>Ответственный<select required value={draft.assigneeId} onChange={e=>setDraft({...draft,assigneeId:e.target.value})}><option value="">Выберите сотрудника</option>{data?.staff.filter(p=>department==='team'||p.role===department||p.role==='director').map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
 <label>Срок по Москве<input type="datetime-local" required value={draft.due} onChange={e=>setDraft({...draft,due:e.target.value})}/></label><label>{department==='marketing'?'Площадка / сайт / проект':'Направление'}<input maxLength={180} value={draft.channel} onChange={e=>setDraft({...draft,channel:e.target.value})}/></label><button disabled={busy} className="p1-primary">Сохранить задачу</button></form></WorkProfileDialog>}
 {task&&<WorkProfileDialog title={task.title} busy={busy} error={error} onClose={()=>setSelected('')}><p>{statuses[task.status]} · срок {new Date(task.due).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})}</p><p className="p1-preserve-text">{task.description}</p><p>{task.channel}</p>
 <details><summary>История задачи</summary>{data?.history.filter(t=>t.id===task.id).map(t=><article key={t.revision}><strong>Версия {t.revision} · {statuses[t.status]}</strong><p>{new Date(t.updatedAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})}</p><p className="p1-preserve-text">{t.report||t.description}</p></article>)}</details><h3>Файлы и отчёты</h3><p>Фото, видео, PDF, Word, Excel и другие файлы. До 10 МБ на файл.</p>{data?.files.filter(f=>f.record_id===task.id).map(f=><button key={f.id} onClick={()=>act(()=>download(request,'department-file/'+f.id,f.name))}>{f.name} ↓</button>)}
 {!readOnly&&data?.fileStorage&&<label>Прикрепить файл<input type="file" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(!f)return;act(async()=>{const form=new FormData();form.set('kind','department_document');form.set('recordId',task.id);form.set('file',f);await request('department-file-upload',form)});e.target.value='';}}/></label>}
 {!readOnly&&data&&!data.fileStorage&&<p>Хранилище вложений пока недоступно.</p>}
 <label>Отчёт о выполнении<textarea readOnly={!canReport} maxLength={8000} value={report} onChange={e=>setReport(e.target.value)}/></label><div className="p1-action-row">{canReport&&<><button disabled={busy} onClick={()=>act(()=>request('department-task-save',{id:task.id,revision:task.revision,action:'report',status:'in_progress',report}))}>В работу / сохранить отчёт</button><button disabled={busy||!report.trim()} onClick={()=>act(()=>request('department-task-save',{id:task.id,revision:task.revision,action:'report',status:'review',report}))}>Сдать на проверку</button></>}{canManage&&<><button disabled={busy||task.status!=='review'} onClick={()=>act(()=>request('department-task-save',{id:task.id,revision:task.revision,action:'accept'}))}>Принять работу</button><button disabled={busy} onClick={()=>act(()=>request('department-task-save',{id:task.id,revision:task.revision,action:'cancel'}))}>Отменить</button>{!task.objectWork&&<button onClick={()=>{setDraft({...task,due:local(task.due)});setSelected('')}}>Изменить задачу</button>}</>}</div></WorkProfileDialog>}
 </section>;
}
