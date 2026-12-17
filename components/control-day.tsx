'use client';
import {useLayoutEffect,useEffect,useRef,useState} from 'react';
import {moscowDay} from '../lib/workflow-shared';
import type {Signal} from '../lib/control-events';
type Request=<T>(path:string,body?:unknown)=>Promise<T>;
type Job={id:string;kind:string;order:string;person:string;start:string;address:string;confirmed:string;status:string;conflict:boolean};
export function Alerts({request}:{request:Request}){
 const [rows,setRows]=useState<Signal[]>([]),[error,setError]=useState(false),[seen,setSeen]=useState(0);
 const [saving,setSaving]=useState(false),[saveError,setSaveError]=useState(false);
 async function acknowledge(through:number){
  setSaving(true);setSaveError(false);
  try{
   await request('security-read',{through});
   setSeen(current=>Math.max(current,through));
  }catch{setSaveError(true)}finally{setSaving(false)}
 }
 const ref=useRef(request);useLayoutEffect(()=>{ref.current=request;},[request]);
 useEffect(()=>{
  let live=true,busy=false;
  const load=async()=>{
   if(busy||document.hidden)return;
   busy=true;
   try{const data=await ref.current<Signal[]>('security-feed');if(live){setRows(data);setSeen(current=>Math.max(current,data[0]?.seenThrough??0));setError(false)}}
   catch{if(live)setError(true)}finally{busy=false}
  };
  void load();const timer=setInterval(load,15000);document.addEventListener('visibilitychange',load);
  return ()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',load)};
 },[]);
 if(error)return <p role="alert">Журнал безопасности недоступен. Повторяем подключение.</p>;
 if(!rows.length)return null;
 const fresh=rows.filter(row=>row.id>seen);
 return <details className="p1-signal"><summary><span role="status">{fresh.length?'Безопасность · '+'Новых событий — '+fresh.length+' · '+rows[0].name+' · '+rows[0].reason:'Журнал безопасности'}</span></summary>
 {fresh.length>0&&<button className="p1-secondary" disabled={saving} onClick={()=>acknowledge(rows[0].id)}>{saving?'Сохраняю…':'Просмотрено'}</button>}
 {saveError&&<p role="alert">Не удалось сохранить отметку. Повторите попытку.</p>}
 {rows.map(r=><p key={r.id}>{new Date(r.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК · {r.name} · ID {r.actor} · {r.reason} · {r.target}</p>)}</details>
}
export function Dispatch({request,go,revision}:{revision:number;request:Request;go:(s:'Логистика'|'Монтажники'|'Замеры')=>void}){
 const [jobs,set]=useState<Job[]>([]),[filter,pick]=useState('Все'),[error,fail]=useState(false),[ready,done]=useState(false);
 const ref=useRef(request);useLayoutEffect(()=>{ref.current=request;},[request]);
 useEffect(()=>{
  let live=true,busy=false;
  async function refresh(){
   if(document.hidden||busy)return;busy=true;
   try{const list=await ref.current<Job[]>('dispatch-board');if(live){set(list);fail(false)}}
   catch{if(live)fail(true)}finally{busy=false;if(live)done(true)}
  }
  void refresh();const timer=setInterval(refresh,30000);document.addEventListener('visibilitychange',refresh);
  return ()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[revision]);
 const today=moscowDay();
 const rows=jobs.map(j=>({...j,day:j.start.slice(0,10),time:j.start.length>10?new Date(j.start).toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'}):''})).map(j=>({...j,day:j.time?moscowDay(new Date(j.start)):j.day})).filter(j=>filter==='Все'||(filter==='Сегодня'?j.day===today:filter==='Просрочено'?j.day<today:filter==='Пересечения'?j.conflict:j.status===filter)).sort((a,b)=>a.start.localeCompare(b.start));
 return <details className="p1-board"><summary>Диспетчерская · рейсы и выезды {ready&&!error?'('+jobs.length+')':''}</summary>
 <div className="p1-action-row">{['Все','Сегодня','Просрочено','Ждём подтверждения','Пересечения'].map(x=><button key={x} className={filter===x?'p1-primary':'p1-secondary'} onClick={()=>pick(x)}>{x}</button>)}</div>
 {error?<p role="alert">Расписание недоступно</p>:!ready?'Загрузка…':!rows.length?'По этому фильтру выездов нет.':rows.map(j=><button className="p1-journey" key={j.kind+j.id} onClick={()=>go(j.kind==='Рейс'?'Логистика':j.kind==='Замер'?'Замеры':'Монтажники')}>
 <b>{j.day.split('-').reverse().join('.')} {j.time} · {j.kind} · {j.person}</b>
 <span>{j.address} · {j.order}</span><span>{j.status} {j.confirmed}{j.day<today?' · Срок прошёл':''}{j.conflict?' · Пересечение по времени':''}</span></button>)}</details>
}
