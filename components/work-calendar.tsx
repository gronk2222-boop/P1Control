'use client';
import {useMemo,useState} from 'react';
import {useWorkResource} from './use-work-resource';
import {useTextDownload} from './use-text-download';

import {CalendarDays} from 'lucide-react';
import WorkProfileDialog from './work-profile-dialog';
import {calendarIcs,calendarView,personalEntryType,type CalendarItem} from '../lib/calendar';
import {clientId} from '../lib/client-id';
import {moscowDay} from '../lib/workflow-shared';
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
const local=(s:string)=>new Date(Date.parse(s)+3*3600000).toISOString().slice(0,16);
const time=(s:string)=>new Date(s).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
type Draft={id:string;revision:number;title:string;start:string;note:string;remindMinutes:number;entryType?:string};
function CalendarDownload({entries,single=false}:{entries:CalendarItem[];single?:boolean}){
 const contents=useMemo(()=>entries.length?calendarIcs(entries):null,[entries]);
 const download=useTextDownload(contents,'text/calendar;charset=utf-8');
 const [lastDownload,setLastDownload]=useState('');
 const label=single?'Добавить в календарь телефона':'Скачать календарь';
 const style=single?'p1-link':'p1-secondary';
 if(!download)return <button className={style} disabled>{label}</button>;
 return <>
  <a className={style} href={download.url} download="P1-calendar.ics"
   onClick={()=>setLastDownload(download.url)}>{label}</a>
  {lastDownload===download.url&&<small role="status">Если файл P1-calendar.ics не появился в загрузках, откройте CRM в браузере и повторите скачивание.</small>}
 </>;
}
function SingleDownload({item}:{item:CalendarItem}){
 const entries=useMemo(()=>[item],[item]);
 return <CalendarDownload entries={entries} single/>;
}
export default function WorkCalendar({request,readOnly,onOpen,onTask,initialDay,notesOnly=false}:{request:Request;notesOnly?:boolean;readOnly:boolean;onOpen:(id:string,day:string)=>void;onTask?:(day:string)=>void;initialDay?:string}){
 const [items,setItems]=useState<CalendarItem[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [day,setDay]=useState(()=>initialDay||moscowDay()),[month,setMonth]=useState(()=>(initialDay||moscowDay()).slice(0,7)),[draft,setDraft]=useState<Draft|null>(null);
 const load=useWorkResource<{items:CalendarItem[]}>('calendar',request,result=>{setItems(result.items);setLoading(false)},message=>{setError(message);setLoading(false)});
 function shift(delta:number){const date=new Date(month+'-01T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+delta);const next=date.toISOString().slice(0,7);setMonth(next);setDay(next+'-01');}
 const first=new Date(month+'-01T12:00:00Z'),offset=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const {active,history}=useMemo(()=>calendarView(items,notesOnly),[items,notesOnly]);
 const selected=active.filter(e=>moscowDay(new Date(e.start))===day);
 async function mutate(body:unknown){
  if(busy)return false;setBusy(true);setError('');setNotice('');
  try{await request('calendar-save',body);await load();setNotice('Календарь обновлён');return true;}
  catch(e){setError((e as Error).message);return false;}finally{setBusy(false);}
 }
 function create(date=day){const start=local(new Date(Date.now()+3600000).toISOString());setDraft({id:clientId(),revision:0,title:'',start:start.slice(0,10)===date?start:date+'T09:00',note:'',remindMinutes:notesOnly?-1:60,entryType:notesOnly?'note':'reminder'});setError('');}
 return <section className="p1-panel p1-ops-panel">
  <h2><CalendarDays size={22}/>{notesOnly?'Мои заметки':'Мой календарь'}</h2>
  <p>{notesOnly?'Здесь видны все личные заметки, в том числе с напоминаниями.':onTask?(readOnly?'Нажмите дату, чтобы создать задачу от имени руководителя. Откроется ваш рабочий кабинет.':'Нажмите дату, чтобы запланировать задачу.'):'Выберите день, чтобы увидеть задачи и личные записи.'} Время по Москве.</p>
  {error&&<p className="p1-error" role="alert">{error}</p>}{notice&&<p className="p1-success" role="status">{notice}</p>}
  <div className="p1-ops-toolbar">{onTask&&<button className="p1-primary" disabled={busy} onClick={()=>onTask(day)}>Новая задача</button>}
   {!readOnly&&<button className={onTask?'p1-secondary':'p1-primary'} disabled={busy} onClick={()=>create()}>Добавить запись</button>}<CalendarDownload entries={active}/><button className="p1-link" onClick={()=>{setDay(moscowDay());setMonth(moscowDay().slice(0,7))}}>Сегодня</button></div>
  {loading&&<p>Загружаем календарь…</p>}
  <section className="p1-calendar-month" aria-label="Календарь на месяц">
   <h3>{first.toLocaleDateString('ru-RU',{month:'long',year:'numeric',timeZone:'Europe/Moscow'})}</h3>
   <div className="p1-calendar-controls"><button className="p1-secondary" onClick={()=>shift(-1)}>Предыдущий месяц</button><button className="p1-secondary" onClick={()=>shift(1)}>Следующий месяц</button></div>
   <div className="p1-calendar-grid">
    {['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(w=><span key={w}>{w}</span>)}
    {Array.from({length:offset},(_,i)=><span key={'empty'+i}/>)}
    {Array.from({length:days},(_,i)=>{
     const date=month+'-'+String(i+1).padStart(2,'0'),count=active.filter(e=>moscowDay(new Date(e.start))===date).length;
     return <button key={date} className={date===day?'active':''} aria-pressed={date===day} aria-label={date+(count?' · событий '+count:'')} onClick={()=>{setDay(date);if(onTask)onTask(date);else if(!readOnly)create(date)}}><b>{i+1}</b>{count>0&&<small>{count}</small>}</button>;
    })}
   </div>
  </section>
  <h3>{new Date(day+'T12:00:00+03:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',weekday:'long',timeZone:'Europe/Moscow'})}</h3>
  {!loading&&!selected.length&&<p>{notesOnly?'Заметок на этот день нет.':'Событий на этот день нет.'}</p>}
  <div className="p1-ops-grid">{selected.map(e=><article className="p1-ops-card" key={e.id}>
   <h4>{time(e.start)} · {e.title}</h4><p>{e.kind}{e.assigneeName?' · '+e.assigneeName:''}</p>{e.note&&<p className="p1-route-text">{e.note}</p>}
   {e.personal?<div className="p1-ops-toolbar">
    {!readOnly&&<><button className="p1-secondary" disabled={busy} onClick={()=>{setDraft({id:e.id,revision:e.revision??0,title:e.title,start:local(e.start),note:e.note,remindMinutes:e.remindMinutes??60,entryType:personalEntryType(e)});setError('')}}>Изменить</button>
     <button className="p1-link" disabled={busy} onClick={()=>mutate({id:e.id,revision:e.revision,action:'status',status:'done'})}>Выполнено</button>
     <button className="p1-link" disabled={busy} onClick={()=>mutate({id:e.id,revision:e.revision,action:'status',status:'cancelled'})}>Отменить</button></>}
    <SingleDownload item={e}/>
   </div>:<button className="p1-link" onClick={()=>onOpen(e.id,day)}>Открыть в CRM</button>}
  </article>)}</div>
  {history.length>0&&<details className="p1-ops-card"><summary>{notesOnly?'Завершённые и отменённые заметки':'Завершённые и отменённые события'}</summary>{history.map(e=><article key={e.id}><h4>{e.title}</h4><p>{new Date(e.start).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} · {e.status==='done'?'Выполнено':'Отменено'}</p>{e.note&&<p>{e.note}</p>}</article>)}</details>}
  {draft&&!readOnly&&<WorkProfileDialog title={notesOnly?'Личная заметка':'Запись в календаре'} busy={busy} error={error} onClose={()=>setDraft(null)}><form className="p1-form" onSubmit={async e=>{e.preventDefault();if(await mutate({...draft,start:draft.start+':00+03:00'})){setDay(draft.start.slice(0,10));setMonth(draft.start.slice(0,7));setDraft(null)}}}>
   {!notesOnly&&<label>Тип записи<select value={draft.entryType??'reminder'} onChange={e=>setDraft({...draft,entryType:e.target.value,remindMinutes:e.target.value==='note'?-1:60})}><option value="reminder">Напоминание</option><option value="event">Событие</option><option value="note">Личная заметка</option></select></label>}<label>Название<input required maxLength={180} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
   <label>Дата и время, МСК<input required type="datetime-local" value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/></label>
   <label>Когда напомнить<select value={draft.remindMinutes} onChange={e=>setDraft({...draft,remindMinutes:Number(e.target.value)})}><option value={-1}>Не напоминать</option><option value={0}>В указанное время</option><option value={60}>За час</option><option value={1440}>За день</option></select></label>
   <label>Комментарий<textarea maxLength={1000} value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})}/></label>
   <p>Telegram-напоминания доставляются через общую очередь. Проверка выполняется раз в час, возможна задержка доставки.</p>
   <button className="p1-primary" disabled={busy}>Сохранить запись</button>
  </form></WorkProfileDialog>}
 </section>;
}
