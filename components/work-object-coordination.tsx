'use client';
import {useEffectEvent,useEffect,useState} from 'react';

import {visitDeliveryLabels} from '../lib/installers-shared';
import {clientId} from '../lib/client-id';
import type {DepartmentTask} from '../lib/departments';
import type {ObjectWork,ObjectWorkKind} from '../lib/object-coordination';

type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type ObjectRef={id:string;title:string;address?:string;deliveryAddress?:string};
type Person={id:string;name:string};
type Data={
 installers:(Person&{actorId:string;phone:string;email:string})[];
 assignment:{profileId:string;revision:number};
 crewOptions:(Person&{phone:string;companyName?:string})[];
 visits:{id:string;profileId:string;name:string;start:string;end:string;address:string;status:string;confirmedAt?:string;confirmedByName?:string;delivery?:string}[];
 logisticians:Person[];
 tasks:(Pick<DepartmentTask,'id'|'title'|'due'|'status'|'report'|'description'|'revision'>&{work:ObjectWork;assigneeName:string;canManage:boolean})[];
};
const statusLabel={open:'Поставлено',in_progress:'В работе',review:'На проверке',done:'Выполнено',cancelled:'Отменено'};
const visitLabel:Record<string,string>={planned:'Запланирован',confirmed:'Подтверждён',completed:'Завершён'};
const when=(date:string)=>new Date(date).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'});
export default function WorkObjectCoordination({object,request,readOnly,onCrewDirectory}:{object:ObjectRef;request:Request;readOnly:boolean;onCrewDirectory?:(orderId:string,create:boolean)=>void}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [crew,setCrew]=useState(''),[replace,setReplace]=useState(false),[notice,setNotice]=useState('');
 const [draft,setDraft]=useState<{id:string;kind:ObjectWorkKind;assigneeId:string;title:string;description:string;due:string;pickup:string;destination:string}|null>(null);
 const endpoint='object-coordination?orderId='+encodeURIComponent(object.id);
 async function refresh(){setData(await request<Data>(endpoint))}
 const fetchResource=useEffectEvent(request);
 useEffect(()=>{
  let current=true;
  const load=async()=>{try{const result=await fetchResource<Data>(endpoint);if(current)setData(result)}catch(e){if(current)setError((e as Error).message)}};
  void load();
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void load()},20000);
  return ()=>{current=false;window.clearInterval(timer)};
 },[endpoint]);
 function start(kind:ObjectWorkKind,assigneeId=''){
  const candidates=data?.logisticians??[];
  setError('');
  setDraft({id:clientId(),kind,assigneeId:kind==='logistics'&&candidates.length===1?candidates[0].id:assigneeId,
   title:'',description:'',due:new Date(Date.now()+4*3600000).toISOString().slice(0,16),
   pickup:'',destination:kind==='logistics'?(object.deliveryAddress||object.address||''):(object.address||'')});
 }
 async function save(body:unknown,route:string){
  if(busy)return false;
  setBusy(true);setError('');setNotice('');
  try{await request(route,body);await refresh();return true}
  catch(e){setError((e as Error).message);return false}
  finally{setBusy(false)}
 }
 const otherVisits=data?.visits.filter(visit=>crew&&visit.profileId!==crew&&['planned','confirmed'].includes(visit.status))??[];
 return <section className="p1-panel p1-engineering-pad">
  <h3>Логистика и монтаж · {object.title}</h3>
  {object.address&&<p>{object.address}</p>}
  {error&&<p className="p1-error" role="alert">{error}</p>}{notice&&<p className="p1-success" role="status">{notice}</p>}
  {!data&&!error&&<p>Загружаем исполнителей…</p>}
  {data&&<div className="p1-ops-grid">
   <article className="p1-ops-card"><h4>Логисты</h4>
    {data.logisticians.length?<p>{data.logisticians.map(person=>person.name).join(', ')}</p>:<p>В CRM пока нет активного логиста.</p>}
    {!readOnly&&data.logisticians.length>0&&<button className="p1-primary" onClick={()=>start('logistics')}>Поставить задачу логисту</button>}
   </article>
   <article className="p1-ops-card"><h4>Монтажники объекта</h4>
    {!readOnly&&<><form className="p1-form" onSubmit={async event=>{
     event.preventDefault();
     if(await save({orderId:object.id,profileId:crew,revision:data.assignment.revision,cancelPreviousVisits:replace},'installer-assign')){
      setCrew('');setReplace(false);setNotice('Бригада назначена на объект');
     }
    }}>
     <label>Выбрать бригаду<select required value={crew} onChange={event=>{setCrew(event.target.value);setReplace(false)}}>
      <option value="">Выберите бригаду</option>
      {data.crewOptions.map(option=><option key={option.id} value={option.id}>{option.name}{option.phone?' · '+option.phone:''}{data.assignment.profileId===option.id?' · назначена':''}</option>)}
     </select></label>
     {otherVisits.length>0&&<label className="p1-contact-checkbox"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/>При замене отменить действующие выезды предыдущей бригады ({otherVisits.length})</label>}
     <button className="p1-primary" disabled={busy||!crew||crew===data.assignment.profileId||!!otherVisits.length&&!replace}>Назначить бригаду</button>
    </form>
    {onCrewDirectory&&<div className="p1-action-row">
     <button className="p1-secondary" onClick={()=>onCrewDirectory(object.id,true)}>Новая бригада</button>
     <button className="p1-link" onClick={()=>onCrewDirectory(object.id,false)}>Карточки бригад и выезды</button>
    </div>}</>}
    {!data.installers.length&&<p>Монтажники пока не назначены.</p>}
    {data.installers.map(person=><div key={person.id}>
     <p><strong>{person.name}</strong></p>
     {person.phone&&<a href={'tel:'+person.phone.replace(/[^+\d]/g,'')}>Позвонить {person.phone}</a>}
     {person.email&&<p><a href={'mailto:'+person.email}>{person.email}</a></p>}
     {!readOnly&&person.actorId&&<p><button className="p1-link" onClick={()=>start('installation',person.actorId)}>Поставить задачу монтажнику</button></p>}
    </div>)}
    {data.visits.map(visit=><p key={visit.id}>{visit.name} · {visitLabel[visit.status]} · {when(visit.start)} – {when(visit.end)}<br/>{visit.address}
     {visit.confirmedAt&&<><br/>Подтвердил: {visit.confirmedByName||'имя не записано'} · {when(visit.confirmedAt)} МСК</>}
     {visit.delivery&&<><br/>{visitDeliveryLabels[visit.delivery]}</>}
    </p>)}
   </article>
  </div>}
  {draft&&data&&<form className="p1-form p1-ops-form" onSubmit={async event=>{
   event.preventDefault();
   if(await save({...draft,orderId:object.id,due:draft.due+':00+03:00'},'object-coordination-save'))setDraft(null);
  }}>
   <h4>{draft.kind==='logistics'?'Задача логисту':'Задача монтажнику'}</h4>
   <label>Исполнитель<select required value={draft.assigneeId} onChange={e=>setDraft({...draft,assigneeId:e.target.value})}>
    <option value="">Выберите сотрудника</option>
    {(draft.kind==='logistics'?data.logisticians:data.installers.filter(person=>person.actorId).map(person=>({id:person.actorId,name:person.name}))).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
   </select></label>
   <label>Что сделать<input value={draft.title} required maxLength={200} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
   {draft.kind==='logistics'&&<label>Откуда забрать<input value={draft.pickup} required maxLength={400} onChange={e=>setDraft({...draft,pickup:e.target.value})}/></label>}
   <label>Куда ехать<input value={draft.destination} required maxLength={400} onChange={e=>setDraft({...draft,destination:e.target.value})}/></label>
   <label>Срок по Москве<input type="datetime-local" required value={draft.due} onChange={e=>setDraft({...draft,due:e.target.value})}/></label>
   <label>Груз, объём или инструкции<textarea value={draft.description} maxLength={1800} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
   <div className="p1-action-row"><button className="p1-primary" disabled={busy}>Поставить задачу</button><button className="p1-secondary" type="button" disabled={busy} onClick={()=>setDraft(null)}>Закрыть</button></div>
  </form>}
  {!!data?.tasks.length&&<><h4>Поручения по объекту</h4><div className="p1-ops-grid">{data.tasks.map(task=><article className="p1-ops-card" key={task.id}>
   <h4>{task.title}</h4><p>{task.assigneeName} · {statusLabel[task.status]} · {when(task.due)}</p>
   <p className="p1-preserve-text">{task.description}</p>
   {task.report&&<p className="p1-preserve-text">Отчёт · {task.report}</p>}
   {task.canManage&&!readOnly&&task.status==='review'&&<button className="p1-secondary" disabled={busy} onClick={()=>void save({id:task.id,revision:task.revision,action:'accept'},'department-task-save')}>Принять работу</button>}
  </article>)}</div></>}
 </section>;
}
