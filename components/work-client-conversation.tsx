'use client';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {MessageCircle,RefreshCw,Send} from 'lucide-react';
import {clientId} from '../lib/client-id';
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type Channel={id:string;label:string;target:string;enabled:boolean;reason:string};
type Message={id:string;channel:string;text:string;at:number;direction:'in'|'out'|'note';status:string;sender:string};
type Data={channels:Channel[];messages:Message[];readOnly:boolean};
const statusLabels:Record<string,string>={received:'Входящее',sent:'Отправлено',sending:'Отправляется',failed:'Не отправлено',unknown:'Не подтверждено',saved:'Внутренняя заметка'};
const labels:Record<string,string>={email:'Почта',telegram:'Telegram',avito:'Авито',max:'MAX',note:'Заметка'};
export default function WorkClientConversation({request,kind,id,readOnly=false}:{request:Request;kind:'inquiry'|'order';id:string;readOnly?:boolean}){
 const path='client-conversation/'+kind+'/'+encodeURIComponent(id);
 const [data,setData]=useState<Data|null>(null),[channel,setChannel]=useState(''),[text,setText]=useState(''),[busy,setBusy]=useState(false),[refreshing,setRefreshing]=useState(false),[error,setError]=useState('');
 const pending=useRef<{id:string;channel:string;text:string}|null>(null),messagesRef=useRef<HTMLDivElement>(null),follow=useRef(true),sequence=useRef(0);
 const requestRef=useRef(request);useLayoutEffect(()=>{requestRef.current=request},[request]);
 const load=useCallback(async()=>{const current=++sequence.current;setRefreshing(true);try{const result=await requestRef.current<Data>(path);if(current!==sequence.current)return;setData(result);setChannel(previous=>result.channels.some(c=>c.id===previous)?previous:result.channels.find(c=>c.enabled)?.id||result.channels[0]?.id||'');}catch(e){if(current===sequence.current)setError((e as Error).message);}finally{if(current===sequence.current)setRefreshing(false);}},[path]);
 useEffect(()=>{setData(null);setText('');setError('');pending.current=null;follow.current=true;void load();const timer=setInterval(()=>{if(!document.hidden)void load()},15000);return()=>{clearInterval(timer);sequence.current++}},[load]);
 useEffect(()=>{const list=messagesRef.current;if(list&&follow.current)list.scrollTop=list.scrollHeight},[data?.messages.length]);
 const selected=data?.channels.find(c=>c.id===channel),canSend=!!selected?.enabled&&!readOnly&&!data?.readOnly&&!busy;
 async function send(){if(!canSend||!text.trim())return;setBusy(true);setError('');follow.current=true;const payload=pending.current?.channel===channel&&pending.current.text===text.trim()?pending.current:{id:clientId(),channel,text:text.trim()};pending.current=payload;
  try{const response=await request<{status?:string}>(path,payload);setText('');pending.current=null;if(response.status==='failed'||response.status==='unknown')setError(response.status==='failed'?'Сообщение не отправлено. Проверьте подключение.':'Доставка не подтверждена. Не отправляйте повторно без проверки.');await load()}
  catch(e){setError((e as Error).message+' · Проверьте историю перед повторной отправкой.');await load()}finally{setBusy(false)}
 }
 return <section className="p1-client-conversation"><header><div><h3><MessageCircle size={19}/> Чат с клиентом</h3><p>Переписка по этой карточке</p></div><button type="button" className="p1-icon" aria-label="Обновить переписку" data-refreshing={refreshing} disabled={refreshing} onClick={()=>{setError('');void load()}}><RefreshCw size={17}/></button></header>
 <div className="p1-client-channels">{(data?.channels||[]).map(c=><button type="button" key={c.id} className={channel===c.id?'active':''} aria-pressed={channel===c.id} aria-label={c.label+(c.enabled?" · подключён":" · не подключён")} title={c.enabled?c.target:c.reason} onClick={()=>setChannel(c.id)}>{c.label}<span className={c.enabled?'connected':'disconnected'} aria-hidden="true" title={c.enabled?'Подключён':c.reason}/></button>)}</div>
 {selected&&<p className="p1-client-channel-status">{selected.enabled?selected.target:selected.reason}</p>}
 <div ref={messagesRef} className="p1-client-messages" role="log" aria-label="История переписки" aria-live="polite" onScroll={e=>{const el=e.currentTarget;follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<80}}>{!data?<div className="p1-client-empty"><MessageCircle size={26}/><p>{error?"Не удалось загрузить переписку":"Загрузка переписки…"}</p></div>:!data.messages.length?<div className="p1-client-empty"><MessageCircle size={28}/><strong>Переписка пока пуста</strong><p>Здесь появятся входящие и отправленные сообщения.</p></div>:data.messages.map(m=><article key={m.channel+':'+m.id} className={'p1-client-message '+m.direction}><small>{labels[m.channel]||m.channel} · {m.sender||'Клиент'} · {new Date(m.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small><p>{m.text}</p><small data-status={m.status}>{statusLabels[m.status]||m.status}</small></article>)}</div>
 {error&&<p className="p1-error" role="alert">{error}</p>}
 <div className="p1-client-composer"><textarea aria-label={channel==='note'?'Внутренняя заметка':'Сообщение клиенту'} value={text} onChange={e=>setText(e.target.value)} maxLength={4000} rows={3} disabled={!canSend} placeholder={canSend?(channel==='note'?'Добавьте внутреннюю заметку…':'Напишите сообщение…'):'Канал недоступен для отправки'} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();void send()}}}/><div className="p1-client-composer-foot"><small>{text.length}/4000 · Ctrl+Enter</small><button type="button" className="p1-primary" disabled={!canSend||!text.trim()} onClick={()=>void send()}><Send size={16} aria-hidden="true"/> {busy?(channel==='note'?'Сохранение…':'Отправка…'):channel==='note'?'Сохранить заметку':'Отправить'}</button></div></div>
 </section>
}

