'use client';
import {useLayoutEffect,useEffect,useRef,useState} from 'react';
import {BriefcaseBusiness,Mail,CalendarDays,MessagesSquare,ChevronRight} from 'lucide-react';
import {clientId} from '../lib/client-id';
import PhoenixAssistant from './phoenix-assistant';
import PhoenixMail from './phoenix-mail';
import {salesStages} from '../lib/workflow-shared';
type Deal={id:string;title:string;stage:string;revision:number};
type Pilot={name:string;contact:string;phone:string;taxId:string;city:string;deals:Deal[]};
export default function WorkPartnerPilot({request,onExit}:{onExit:()=>void;request:<T>(path:string,body?:unknown)=>Promise<T>}){
 const [screen,setScreen]=useState('Главная');
 const sections=[{title:'Сделки',icon:BriefcaseBusiness},{title:'КП и почта',icon:Mail},{title:'Секретарь и календарь',icon:CalendarDays},{title:'Telegram-чат',icon:MessagesSquare}];
 const [pilot,setPilot]=useState<Pilot|null>(null),[title,setTitle]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const requestRef=useRef(request);useLayoutEffect(()=>{requestRef.current=request;},[request]);
 useEffect(()=>{let active=true;requestRef.current<Pilot>('partner-pilot-phoenix').then(value=>{if(active)setPilot(value)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);
 async function load(deal?:Deal){
  setBusy(true);setError('');
  try{setPilot(await request<Pilot>('partner-pilot-phoenix',deal));if(deal?.revision===0)setTitle('')}
  catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <section className="phoenix-shell">
 <header><strong>P1 CONTROL · Партнёр</strong><button className="p1-secondary" onClick={onExit}>Выйти из просмотра</button></header>
 <p>Просмотр кабинета партнёра</p><h1>{screen==='Главная'?'Кабинет партнёра':screen}</h1>
 {screen!=='Главная'&&<button className="p1-secondary" onClick={()=>setScreen('Главная')}>← Главная партнёра</button>}
 {error&&<p role="alert">{error} <button onClick={()=>{void load()}}>Повторить загрузку</button></p>}
 {!pilot&&!error&&<p role="status">Открываем кабинет…</p>}
 {pilot&&<>{screen==='Главная'&&<nav className="phoenix-tiles" aria-label="Разделы партнёра">{sections.map(({title,icon:Icon})=><button key={title} onClick={()=>setScreen(title)}><Icon/><strong>{title}</strong><ChevronRight size={18}/></button>)}</nav>}
 {screen==='Сделки'&&<section className="p1-panel p1-form">
 <form onSubmit={e=>{e.preventDefault();if(!busy)void load({id:clientId(),revision:0,title,stage:salesStages[0]})}}>
 <label>Название сделки<input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <button className="p1-primary" disabled={busy||!title.trim()}>Создать сделку</button></form>
 {pilot.deals.length===0&&<p>Тестовых сделок пока нет.</p>}
 {pilot.deals.map(d=><label key={d.id}>{d.title}<select disabled={busy} value={d.stage} onChange={e=>void load({...d,stage:e.target.value})}>{salesStages.map(s=><option key={s}>{s}</option>)}</select></label>)}</section>}{screen==='КП и почта'&&<PhoenixMail request={request}/>}
 {(screen==='Секретарь и календарь'||screen==='Telegram-чат')&&<PhoenixAssistant telegram={screen==='Telegram-чат'} request={request} deals={pilot.deals}/>}</>}
 </section>
}
