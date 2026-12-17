'use client';
import {useLayoutEffect,useEffect,useRef,useState} from 'react';
import {speechConstructor,type SpeechInput} from '../lib/browser-input';
import {clientId} from '../lib/client-id';
type Snapshot={username?:string;events:{id:string;due:string;title:string;deal:string}[];messages:{event:number;chat:string;body:string}[]};
export default function PhoenixAssistant({request,deals,telegram}:{telegram:boolean;request:<T>(path:string,body?:unknown)=>Promise<T>;deals:{id:string;title:string}[]}){
 const [data,setData]=useState<Snapshot>(),[command,setCommand]=useState(''),[deal,setDeal]=useState(''),[token,setToken]=useState(''),[chat,setChat]=useState(''),[answer,setAnswer]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const speech=useRef<SpeechInput|null>(null),requestRef=useRef(request);useLayoutEffect(()=>{requestRef.current=request;},[request]);
 useEffect(()=>{let live=true;
  requestRef.current<Snapshot>('phoenix-assistant').then(v=>{if(live)setData(v)}).catch(e=>{if(live)setStatus(e.message)});
  return ()=>{live=false;speech.current?.abort()}
 },[]);
 async function act(action?:Record<string,unknown>){
  setBusy(true);setStatus('');
  try{setData(await request<Snapshot>('phoenix-assistant',action));
   if(action?.action==='remind'){setCommand('');setStatus('Сохранено в календаре партнёра')}
   if(action?.action==='reply'){setAnswer('');setStatus('Ответ отправлен')}
   if(action?.action==='connect'){setToken('');setStatus('Telegram подтвердил подключение')}
  }catch(e){setStatus((e as Error).message)}finally{setBusy(false)}
 }
 function dictate(){
  const R=speechConstructor();
  if(!R){setStatus('Можно использовать микрофон клавиатуры или ввести команду текстом');return}
  speech.current?.abort();const r=new R();speech.current=r;r.lang='ru-RU';r.onresult=(e)=>setCommand(e.results[0][0].transcript);r.onerror=()=>setStatus('Диктовка прервана. Попробуйте ещё раз или введите текст.');r.start();
 }
 return <section className="p1-panel p1-form">{!telegram&&<><h3 id="phoenix-secretary">Секретарь партнёра</h3><label>Сделка<select value={deal} onChange={e=>setDeal(e.target.value)}><option value="">Без привязки</option>{deals.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
 <textarea aria-label="Поручение секретарю" value={command} onChange={e=>setCommand(e.target.value)} placeholder="Напомни завтра в 10:00 позвонить клиенту"/>
 <button type="button" onClick={dictate}>Надиктовать</button> <button disabled={busy||!command.trim()} onClick={()=>act({action:'remind',id:clientId(),command,deal})}>Сохранить в календарь</button>
 <h4>Календарь партнёра · московское время</h4>{data?.events.map(e=><p key={e.id}>{new Date(e.due).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} — {e.title} {deals.find(d=>d.id===e.deal)?.title}</p>)}
 </>}{telegram&&<><h3 id="phoenix-telegram">Клиентский Telegram партнёра</h3>{data?.username&&<a href={'https://t.me/'+data.username}>@{data.username}</a>}
 <details><summary>Настроить отдельного бота</summary><label>Токен от BotFather<input type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)}/></label><button disabled={busy||!token} onClick={()=>act({action:'connect',token})}>Подключить</button></details>
 <button disabled={busy} onClick={()=>act()}>Обновить сообщения</button>
 {data?.messages.map(m=><p key={m.event}>{m.body} <button onClick={()=>setChat(m.chat)}>Ответить в чат {m.chat}</button></p>)}
 {chat&&<label>Ответ в чат {chat}<textarea value={answer} onChange={e=>setAnswer(e.target.value)}/><button disabled={busy||!answer.trim()} onClick={()=>act({action:'reply',chat,text:answer})}>Отправить</button></label>}
 </>}<p role="status">{status}</p></section>
}
