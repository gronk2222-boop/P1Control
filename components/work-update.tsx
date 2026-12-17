'use client';
import {useEffect,useRef,useState} from 'react';
import {build,updateAvailable} from '../lib/app-build';

export default function WorkUpdate({busy,settings}:{busy:boolean;settings:boolean}){
 const [available,setAvailable]=useState(false);
 const [status,setStatus]=useState('');
 const [checking,setChecking]=useState(false);
 const running=useRef(false);
 async function check(manual=false){
  if(running.current||(!manual&&document.hidden))return;
  running.current=true;
  setChecking(true);
  const controller=new AbortController();
  const timer=window.setTimeout(()=>controller.abort(),10000);
  try{
   const result=await fetch('/api/work/app-build',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
   if(!result.ok)throw Error();
   const data=await result.json() as {build?:unknown};
   if(typeof data?.build!=='number'||!Number.isSafeInteger(data.build)||data.build<=0)throw Error();
   const changed=updateAvailable(data.build);
   setAvailable(changed);
   setStatus(changed?'':'Установлена актуальная версия.');
   if(manual&&'serviceWorker' in navigator)void navigator.serviceWorker.getRegistration().then(reg=>reg?.update()).catch(()=>{});
  }catch{setStatus('Не удалось проверить обновление. Проверьте подключение и повторите попытку.')}
  finally{clearTimeout(timer);running.current=false;setChecking(false)}
 }
 useEffect(()=>{
  let last=Date.now();
  function poll(){
   if(!document.hidden&&Date.now()-last>=300000){last=Date.now();void check()}
  }
  const timer=setInterval(poll,60000);
  const first=setTimeout(()=>void check(),12000);
  document.addEventListener('visibilitychange',poll);
  window.addEventListener('online',poll);
  return ()=>{clearTimeout(first);clearInterval(timer);document.removeEventListener('visibilitychange',poll);window.removeEventListener('online',poll)};
 },[]);
 if(!settings&&!available)return null;
 return <section className="p1-panel" aria-label="Обновление приложения">
 {settings&&<><h3>Версия приложения</h3>
 <p>Сборка от {new Date(build).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК</p>
 <button type="button" className="p1-secondary" disabled={checking||busy} onClick={()=>void check(true)}>{checking?'Проверяем…':'Проверить обновления'}</button>
 {status&&<p role="status">{status}</p>}</>}
 {available&&<><p role="status">Доступна другая версия P1 CONTROL. Сохраните изменения и дождитесь завершения загрузки файлов.</p>
 <button type="button" disabled={busy||checking} className="p1-secondary" onClick={()=>{
  if(window.confirm('Перезагрузить приложение? Несохранённые изменения будут потеряны.'))window.location.reload();
 }}>Обновить приложение</button></>}
 </section>
}
