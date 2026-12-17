'use client';
import {useEffectEvent,useEffect,useRef,useState} from 'react';

import {speechConstructor,type SpeechInput} from '../lib/browser-input';

import {CalendarDays,ClipboardList,FileSpreadsheet,History,Mic,Send,ShieldCheck,Square} from 'lucide-react';
import SecretaryFileMail,{isFileMailCommand} from './secretary-file-mail';
import SecretaryExpense,{expenseCommand} from './secretary-expense';

import {clientId} from '../lib/client-id';
import type {SecretaryEntry} from '../lib/secretary';

type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;

const templates=[
 {label:'Задача',text:'Поставь задачу сотруднику (имя): (что сделать) до (дата и время).'},
 {label:'Напоминание',text:'Напомни мне (дата и время): (о чём напомнить).'},
 {label:'Заметка',text:'Сохрани заметку: '},
 {label:'Счёт',text:'Подготовь счёт от (наша организация) для (контрагент) за (товар или услуга), (количество), (цена и НДС).'},
];

const shortcuts=[
 {label:'Мои заметки',icon:ClipboardList},
 {label:'Календарь',icon:CalendarDays},
 {label:'Презентации',icon:FileSpreadsheet},
 {label:'Юридический отдел',icon:ShieldCheck},
];

export default function WorkSecretary({personalOnly=false,request,onCatalog,onNavigate,availableSections,expenseOrders,onNewTask,readOnly=false}:{
 personalOnly?:boolean;
 readOnly?:boolean;
 onNewTask?:()=>void;
 expenseOrders?:{id:string;title:string;client?:string}[];
 request:Request;
 onCatalog:(key:string)=>void;
 onNavigate:(section:string)=>void;
 availableSections:readonly string[];
}){
 const [expense,setExpense]=useState<string|null>(null);
 const [mailCommand,setMailCommand]=useState<string|null>(null);
 const [history,setHistory]=useState<SecretaryEntry[]>([]);
 const [query,setQuery]=useState('');
 const [configured,setConfigured]=useState<boolean|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [listening,setListening]=useState(false);
 const [voice]=useState(()=>typeof window!=='undefined'&&!!speechConstructor());
 const [speak,setSpeak]=useState(false);
 const editor=useRef<HTMLTextAreaElement>(null);
 const recognizer=useRef<SpeechInput|null>(null);
 const pending=useRef<{id:string;query:string}|null>(null);

 const fetchResource=useEffectEvent(request);
 useEffect(()=>{
  let active=true;
  fetchResource<{configured:boolean;history:SecretaryEntry[]}>('secretary').then(data=>{
   if(!active)return;
   setConfigured(data.configured);
   setHistory(data.history);
  }).catch(e=>{
   if(!active)return;
   setConfigured(false);
   setError(e.message);
  });

  return()=>{
   active=false;
   window.speechSynthesis?.cancel();
   const recognition=recognizer.current;
   if(recognition){
    recognition.onend=null;
    recognition.onerror=null;
    recognition.onresult=null;
    recognition.abort();
   }
  };
 },[]);

 function fillTemplate(text:string){
  setQuery(text);
  const firstField=text.indexOf('(');
  requestAnimationFrame(()=>{
   editor.current?.focus();
   editor.current?.setSelectionRange(firstField<0?text.length:firstField,firstField<0?text.length:text.indexOf(')',firstField)+1);
  });
 }

 function dictate(){
  if(readOnly)return;
  if(listening){
   recognizer.current?.stop();
   return;
  }
  const Recognition=speechConstructor();
  if(!Recognition){
   editor.current?.focus();
   return;
  }
  window.speechSynthesis?.cancel();
  const recognition=new Recognition();
  recognizer.current=recognition;
  recognition.lang='ru-RU';
  recognition.interimResults=false;
  recognition.onresult=(e)=>{
   const text=(query+' '+e.results[0][0].transcript).trim().slice(0,4000);
   setQuery(text);
   if(expenseOrders&&expenseCommand(text)){setExpense(text);return}
   if(!personalOnly&&isFileMailCommand(text)){setMailCommand(text);return}
   editor.current?.focus();
  };
  recognition.onend=()=>setListening(false);
  function voiceError(){
   setListening(false);
   setError('Не удалось распознать речь. Можно воспользоваться микрофоном клавиатуры.');
  }
  recognition.onerror=voiceError;
  setError('');
  try{
   recognition.start();
   setListening(true);
  }catch{
   voiceError();
  }
 }

 async function send(text=query,dictated=false){
  if(readOnly||busy||!text.trim()||hasTemplateFields)return;
  if(expenseOrders&&expenseCommand(text)){setExpense(text);return}
   if(isFileMailCommand(text)){setMailCommand(text);return}
  setBusy(true);
  setError('');
  const command=pending.current?.query===text?pending.current:{id:clientId(),query:text};
  pending.current=command;
  try{
   const result=await request<SecretaryEntry>('secretary-command',command);
   setHistory(entries=>entries.some(entry=>entry.id===result.id)?entries:[...entries,result]);
   if((dictated||speak)&&window.speechSynthesis){const reply=new SpeechSynthesisUtterance(result.answer);reply.lang='ru-RU';window.speechSynthesis.speak(reply)}
   setQuery('');
   pending.current=null;
  }catch(e){
   setError((e as Error).message);
  }finally{
   setBusy(false);
  }
 }

 const choices=personalOnly?[{label:'Задача себе',text:'Поставь задачу себе завтра в 10:00 (что сделать)'},templates[1]]:templates;
 const hasTemplateFields=choices.some(template=>template.text.match(/\([^()]+\)/g)?.some(field=>query.includes(field)));
 const links=shortcuts.filter(({label})=>availableSections.includes(label));

 return <div className="p1-secretary">
  <div className="p1-secretary-layout">
   <section className="p1-panel p1-secretary-card" aria-labelledby="secretary-compose">
    <h2 id="secretary-compose">Новое поручение</h2>
    {readOnly?<p>Поручения можно отправлять из рабочего аккаунта инженера.</p>:<>
    <div className="p1-secretary-templates"  role="group" aria-label="Шаблоны поручений">
     {onNewTask&&<button type="button" disabled={busy||listening} onClick={onNewTask}>Новая задача</button>}
     {!personalOnly&&<button type="button" disabled={busy||listening} onClick={()=>setMailCommand(query)}>Отправить файл</button>}
     {expenseOrders&&<button type="button" disabled={busy||listening} onClick={()=>setExpense(query)}>Разнести счёт</button>}
     {choices.map(({label,text})=><button key={label} type="button" disabled={busy||listening||!!query.trim()} onClick={()=>fillTemplate(text)}>{label}</button>)}
    </div>
    {expense!==null&&expenseOrders?<SecretaryExpense command={expense} orders={expenseOrders} request={request} close={()=>{setExpense(null);setQuery('')}}/>:mailCommand!==null?<SecretaryFileMail key={mailCommand} command={mailCommand} request={request} onClose={()=>{setMailCommand(null);setQuery('')}}/>:<form className="p1-secretary-form" onSubmit={e=>{e.preventDefault();void send()}}>
     <label htmlFor="secretary-query">Что нужно сделать?</label>
     <textarea id="secretary-query" ref={editor} required maxLength={4000} readOnly={busy} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Например, напомни мне завтра в 10:00 уточнить срок поставки профиля"/>
     {voice&&<small>После диктовки проверьте текст, дату и исполнителя. Нажмите «Выполнить поручение» для подтверждения.</small>}
     {hasTemplateFields&&<small>Замените поля в скобках своими данными.</small>}
     <div className="p1-secretary-actions">
      <button type="button" className="p1-secondary" disabled={busy} aria-pressed={listening} onClick={dictate}>{listening?<Square size={17}/>:<Mic size={17}/>} {listening?'Остановить запись':'Продиктовать'}</button>
      <button type="submit" className="p1-primary" disabled={busy||listening||!query.trim()||hasTemplateFields}><Send size={17}/> {busy?'Выполняю…':'Выполнить поручение'}</button>
     </div>
     <label><input type="checkbox" checked={speak} onChange={e=>setSpeak(e.target.checked)}/>Озвучивать ответы на введённые поручения</label>
     {!voice&&<small>Для диктовки нажмите микрофон на клавиатуре телефона.</small>}
     <div aria-live="polite">
      {listening&&<p>Слушаю…</p>}
      {personalOnly&&<p>Поручения и напоминания сохраняются в вашем календаре. Время московское.</p>}
      {!personalOnly&&configured===false&&!error&&<p>Задачу можно поставить через форму, а напоминание — командой с датой и временем.</p>}
      {error&&<p className="p1-error" role="alert">{error}</p>}
     </div>
    </form>}</>}
   </section>
   <section className="p1-panel p1-secretary-card" aria-labelledby="secretary-history">
    <h2 id="secretary-history"><History size={20}/> История поручений</h2>
    <div className="p1-secretary-history" aria-live="polite">
     {history.length?[...history].reverse().map(entry=><article key={entry.id}>
      <time dateTime={entry.at}>{new Date(entry.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})}</time>
      <p className="p1-secretary-request p1-preserve-text">{entry.query}</p>
      <p className="p1-preserve-text">{entry.answer}</p>{entry.catalogKey&&<button type="button" onClick={()=>onCatalog(entry.catalogKey!)}>Открыть карточку</button>}
     </article>):<p className="p1-secretary-empty">{configured===null?'Загружаю историю…':error&&configured===false?'Историю пока не удалось загрузить.':'Здесь появятся поручения и ответы секретаря.'}</p>}
    </div>
   </section>
  </div>
  {!!links.length&&<nav className="p1-secretary-links" aria-label="Связанные разделы">
   {links.map(({label,icon:Icon})=><button key={label} type="button" className="p1-secondary" onClick={()=>onNavigate(label)}><Icon size={18}/>{label}</button>)}
  </nav>}
 </div>;
}
