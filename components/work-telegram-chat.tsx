'use client';
import {useEffectEvent,useEffect,useRef,useState} from 'react';

import {useWorkClock} from './use-work-clock';

import {ArrowLeft,MessageCircle,RefreshCw,Send} from 'lucide-react';
import {clientId} from '../lib/client-id';

type Request=<T>(path:string,body?:unknown)=>Promise<T>;
type Inbox={configured:boolean;managed?:boolean;syncWarning?:boolean;threads:{received?:number;responded?:number;chat_id:string;name:string;assignee:string|null;worked:boolean;updated_at:number}[];assignees:{id:string;name:string}[]};
type Message={id:string;body:string;sender:string;at:number;status:string};

export default function WorkTelegramChat({request,owner,manager,readOnly=false}:{request:Request;owner:boolean;manager:boolean;readOnly?:boolean}){
 const now=useWorkClock();
 const [inbox,setInbox]=useState<Inbox|null>(null);
 const [filter,setFilter]=useState<'all'|'new'|'assigned'|'worked'>('all');
 const [chat,setChat]=useState('');
 const [messages,setMessages]=useState<Message[]>([]);
 const [draft,setDraft]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [refresh,setRefresh]=useState(0);
 const [botToken,setBotToken]=useState('');
 const [username,setUsername]=useState('');
 const pending=useRef<{id:string;text:string;chat:string}|null>(null);
 const threads=inbox?.threads||[];
 const visible=threads.filter(item=>filter==='all'||(filter==='worked'?item.worked:!item.worked&&(filter==='new'?!item.responded:!!item.assignee)));
 const thread=inbox?.threads.find(item=>item.chat_id===chat);

 const fetchResource=useEffectEvent(request);
 useEffect(()=>{
  let active=true;
  let timer:ReturnType<typeof setTimeout>;
  async function load(){
   try{
    const data=await fetchResource<Inbox>('telegram-chats');
    if(!active)return;
    setInbox(data);
    setError('');
    if(chat&&data.threads.some(item=>item.chat_id===chat)){
     const result=await fetchResource<{messages:Message[]}>('telegram-chat?chat='+encodeURIComponent(chat));
     if(active)setMessages(result.messages);
    }else if(chat){
     setChat('');
     setMessages([]);
    }
   }catch(e){if(active)setError((e as Error).message);}
   finally{if(active)timer=setTimeout(load,5000);}
  }
  void load();
  return()=>{active=false;clearTimeout(timer);};
 },[chat,refresh]);

 function select(id:string){
  setMessages([]);
  setDraft('');
  setError('');
  setChat(id);
 }
 async function action(operation:()=>Promise<void>){
  setBusy(true);
  setError('');
  try{await operation();}
  catch(e){setError((e as Error).message);}
  finally{setBusy(false);setRefresh(value=>value+1);}
 }
 function send(){
  const text=draft.trim();
  if(!text||busy||!thread)return;
  const command=pending.current?.text===text&&pending.current.chat===chat?pending.current:{id:'out:'+clientId(),chat,text};
  pending.current=command;
  void action(async()=>{
   await request('telegram-chat-send',command);
   pending.current=null;
   setDraft('');
  });
 }

 return <div className="p1-telegram">
  <div className="p1-telegram-toolbar">
   <button className="p1-secondary" disabled={busy} onClick={()=>{setError('');setRefresh(value=>value+1);}}><RefreshCw size={16}/> Обновить</button>
   {owner&&inbox?.configured&&!inbox.managed&&<button className="p1-secondary" disabled={busy} onClick={()=>void action(async()=>{
    const bot=await request<{username:string}>('telegram-chat-connect',{});
    setUsername(bot.username);
   })}>Подключить бота</button>}
   {username&&<a href={'https://t.me/'+username} target="_blank" rel="noreferrer">Ссылка для клиентов · @{username}</a>}
  </div>
  {inbox?.syncWarning&&<p role="status">Показаны сохранённые диалоги. Обновление из Telegram временно недоступно.</p>}
  {error&&<p className="p1-error" role="alert">{error}</p>}
  {!inbox?!error&&<p role="status">Загружаю переписки…</p>:!inbox.configured?
   <section className="p1-panel p1-telegram-card"><h2>Клиентский Telegram ещё не подключён</h2>{owner&&!readOnly?<form className="p1-form" onSubmit={e=>{e.preventDefault();void action(async()=>{const result=await request<{username:string}>('telegram-chat-connect',{token:botToken.trim()});setUsername(result.username);setBotToken('')})}}><label>Токен клиентского бота<input type="password" autoComplete="off" required value={botToken} onChange={e=>setBotToken(e.target.value)}/></label><button disabled={busy||!botToken.trim()}>Подключить бота</button></form>:<p>Переписки появятся после подключения клиентского бота руководителем.</p>}</section>:
   <div className={'p1-telegram-layout'+(thread?' has-thread':'')}>
    <section className="p1-panel p1-telegram-card p1-telegram-inbox" aria-label="Список диалогов">
     <h2>Диалоги</h2>
    <div className="p1-telegram-toolbar" aria-label="Фильтр диалогов">
     {([{id:'all',label:'Все'},{id:'new',label:'Новые заявки'},{id:'assigned',label:'В работе'},{id:'worked',label:'Отработано'}] as const).map(item=><button key={item.id} type="button" className="p1-secondary" aria-pressed={filter===item.id} onClick={()=>setFilter(item.id)}>{item.label}{item.id==='new'?' · '+threads.filter(thread=>!thread.responded&&!thread.worked).length:''}</button>)}
    </div>
     {visible.length?visible.map(item=><button type="button" className="p1-secondary" key={item.chat_id} disabled={busy} aria-pressed={chat===item.chat_id} onClick={()=>{
      if(manager&&!readOnly&&!item.assignee){
       void action(async()=>{
        await request('telegram-chat-claim',{chat:item.chat_id});
        select(item.chat_id);
       });
      }else select(item.chat_id);
     }}><MessageCircle size={16}/><span>{item.name}{item.received&&<small>{item.responded?'Первый ответ через '+Math.ceil(Math.max(0,item.responded-item.received)/1000)+' с':now-item.received>=120000?'Без ответа более 2 минут':'Ожидает первого ответа'}</small>}{item.worked?<small>Отработано</small>:!item.assignee&&<small>{manager?'Взять в работу':'Без ответственного'}</small>}</span></button>):<p>В этой очереди диалогов пока нет.</p>}
    </section>
    {thread&&<section className="p1-panel p1-telegram-card p1-telegram-thread" aria-label={thread.name}>
     <button className="p1-secondary p1-telegram-back" disabled={busy} onClick={()=>select('')}><ArrowLeft size={16}/> К диалогам</button>
     <h2>{thread.name}</h2>
     {!readOnly&&<button type="button" className="p1-secondary" disabled={busy} onClick={()=>void action(()=>request('telegram-chat-status',{chat,worked:!thread.worked,updatedAt:thread.updated_at}))}>{thread.worked?'Вернуть в работу':'Отметить отработанным'}</button>}
     {!readOnly&&!!inbox.assignees.length&&<label>Ответственный <select disabled={busy} value={thread.assignee||''} onChange={e=>{
      const assignee=e.target.value||null;
      void action(()=>request('telegram-chat-assign',{chat,assignee}));
     }}><option value="">Без ответственного</option>{inbox.assignees.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
     <div className="p1-telegram-messages" aria-label="Последние сообщения">
      {[...messages].reverse().map(message=><article key={message.id} className={message.sender?'outgoing':''}>
       <div><strong>{message.sender||thread.name}</strong><time dateTime={new Date(message.at).toISOString()}>{new Date(message.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</time></div>
       <p className="p1-preserve-text">{message.body}</p>
       {message.status==='failed'&&<small>Telegram отклонил сообщение</small>}
       {['unknown','sending'].includes(message.status)&&<small>Отправка пока не подтверждена</small>}
      </article>)}
     </div>
     {!readOnly&&<form onSubmit={e=>{e.preventDefault();send();}}>
      <label htmlFor="p1-tg-reply">Ответ клиенту</label>
      <textarea id="p1-tg-reply" maxLength={4096} value={draft} readOnly={busy} onChange={e=>setDraft(e.target.value)} placeholder="Введите сообщение"/>
      <button className="p1-primary" disabled={busy||!draft.trim()}><Send size={16}/> Отправить</button>
     </form>}
    </section>}
   </div>}
 </div>;
}
