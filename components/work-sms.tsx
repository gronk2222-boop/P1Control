'use client';
import {useEffectEvent,useEffect,useRef,useState} from 'react';

import WorkSecretInput from './work-secret-input';

type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type Challenge={challenge:string;callPhone:string;expires:number};

export default function WorkPhone({request,settings=false,owner=false,onLogin,initialConfigured}:{request:Request;initialConfigured?:boolean;settings?:boolean;owner?:boolean;onLogin?:(memberId:string)=>Promise<void>}){
 const [phone,setPhone]=useState('');
 const [challenge,setChallenge]=useState<Challenge|null>(null);
 const [key,setKey]=useState('');
 const [configured,setConfigured]=useState<boolean|null>(initialConfigured??null);
 const [linked,setLinked]=useState(false);
 const [busy,setBusy]=useState(false);
 const [polling,setPolling]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const checking=useRef(false);

 const fetchResource=useEffectEvent(request);
 useEffect(()=>{
  if(!settings&&initialConfigured!==undefined)return;
  fetchResource<{configured:boolean;linked?:boolean}>(settings?'sms-settings':'sms-status').then(data=>{
   setConfigured(data.configured);setLinked(!!data.linked);
  }).catch(error=>setError(error.message));
 },[settings,initialConfigured]);

 async function checkCall(){
  if(!challenge||checking.current)return;
  if(Date.now()>=challenge.expires){setPolling(false);setChallenge(null);setMessage('');setError('Время подтверждения истекло. Начните вход заново.');return;}
  checking.current=true;
  try{
   const result=await request<{pending?:boolean;member:{id:string}}>(settings?'call-bind-finish':'call-auth-finish',{challenge:challenge.challenge});
   if(result.pending){setMessage('Ожидаем звонок с указанного вами номера.');return;}
   setPolling(false);setChallenge(null);
   if(settings){setLinked(true);setMessage('Номер подтверждён. Теперь используйте его для входа на сайте и в приложении.');}
   else await onLogin?.(result.member.id);
  }catch(error){setPolling(false);setMessage('');if((error as {status?:number}).status===401)setChallenge(null);setError((error as Error).message);}
  finally{checking.current=false;}
 }

 const pollCall=useEffectEvent(()=>checkCall());
 useEffect(()=>{
  if(!challenge||!polling)return;
  const timer=setInterval(()=>{void pollCall()},3000);
  return()=>clearInterval(timer);
 },[challenge,polling]);

 async function startCall(){
  setBusy(true);setError('');setMessage('');
  try{
   const result=await request<Challenge>(settings?'call-bind-start':'call-auth-start',{phone});
   setChallenge(result);setPolling(true);setMessage('Позвоните с номера, который указали. Сервис сбросит звонок и подтвердит вход.');
  }catch(error){setError((error as Error).message);}
  finally{setBusy(false);}
 }

 return <section className="p1-panel">
  <h2>{settings?'Подтвердить свой номер звонком':'Войти по звонку'}</h2>
  {!settings&&<p>Для входа нужен подтверждённый телефон. Если входите по звонку впервые, откройте свой кабинет через служебный Telegram или ярлык и выберите «Вход в ярлык» → «Подтвердить свой номер звонком».</p>}
  {settings&&owner&&<details>
   <summary>{configured===false?'Подключить SMS.RU':'Настройки подключения SMS.RU'}</summary>
   <form className="p1-form" onSubmit={async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{await request('sms-settings',{apiId:key});setKey('');setConfigured(true);setMessage('Подключение сохранено. Подтвердите свой номер звонком.');}
    catch(error){setError((error as Error).message);}
    finally{setBusy(false);}
   }}>
    <WorkSecretInput label="API ID SMS.RU" visibilityLabel="API ID SMS.RU" autoComplete="off" required value={key} onChange={event=>setKey(event.target.value)}/>
    <small>Используется сохранённое подключение SMS.RU. Ключ хранится зашифрованным.</small>
    <button disabled={busy}>Сохранить подключение</button>
   </form>
  </details>}
  {configured===false?<p>Вход по телефону ожидает подключения руководителем.</p>:linked&&settings?<p>Номер подтверждён. Вход на сайте и в приложении работает через звонок с вашего телефона.</p>:<>
   <form className="p1-form" onSubmit={event=>{event.preventDefault();if(configured===true)void startCall()}}>
    <label>Номер телефона<input type="tel" autoComplete="tel" placeholder="+7 9__ ___-__-__" required disabled={!!challenge} value={phone} onChange={event=>setPhone(event.target.value)}/></label>
    {!challenge&&<button className="p1-primary" disabled={busy||configured===null}>{configured===null?(error?'Не удалось проверить связь':'Проверяем доступность звонка…'):busy?'Подготавливаем вход…':'Получить номер для звонка'}</button>}
   </form>
   {configured===null&&error&&<button className="p1-link" type="button" onClick={()=>window.location.reload()}>Повторить загрузку</button>}
   {challenge&&<section className="p1-form" aria-label="Подтверждение звонком">
    <p>Со своего номера позвоните на</p>
    <a className="p1-primary" href={'tel:'+challenge.callPhone}>Позвонить {challenge.callPhone}</a>
    <small>На подтверждение даётся 5 минут. После звонка CRM проверит результат автоматически.</small>
    <button className="p1-secondary" disabled={busy} onClick={()=>{setError('');setPolling(true);void checkCall()}}>Я позвонил — проверить</button>
    <button className="p1-link" disabled={busy} onClick={()=>{setPolling(false);setChallenge(null);setMessage('');setError('')}}>Изменить номер / начать заново</button>
   </section>}
   {settings&&<small>Позвоните с того телефона, номер которого вводите. После подтверждения можно входить через ярлык.</small>}
  </>}
  {message&&<p role="status">{message}</p>}
  {error&&<p className="p1-error" role="alert">{error}</p>}
 </section>;
}
