'use client';
import {telegramApp} from '../lib/work-startup';
import WorkSecretInput from './work-secret-input';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,Copy,Maximize2,Minimize2,Monitor,X} from 'lucide-react';
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
export default function WorkDisplay({request,authenticated,forApp=false,passwordOnly=false}:{request:Request;authenticated:boolean;forApp?:boolean;passwordOnly?:boolean}){
 const [full,setFull]=useState(false),[panel,setPanel]=useState(forApp),[code,setCode]=useState(''),[expires,setExpires]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const codeInput=useRef<HTMLInputElement>(null);
 async function copyCode(){
  const input=codeInput.current;
  if(!input)return;
  input.focus();
  input.select();
  input.setSelectionRange(0,input.value.length);
  // Some embedded browsers only allow copying during the tap itself.
  try{
   if(document.execCommand('copy')){setMessage('Код скопирован');return;}
  }catch{}
  try{
   await navigator.clipboard.writeText(input.value);
   setMessage('Код скопирован');
  }catch{
   setMessage('Код выделен. Нажмите и удерживайте его, затем выберите «Копировать».');
  }
 }
 useEffect(()=>{const tg=telegramApp();const sync=()=>{const active=!!(document.fullscreenElement||tg?.isFullscreen);setFull(active);document.documentElement.classList.toggle('p1-is-fullscreen',active)};const failed=()=>setMessage('Эта версия Telegram не разрешила развернуть окно. Для большого рабочего окна используйте «В браузере».');sync();document.addEventListener('fullscreenchange',sync);if(tg?.isVersionAtLeast?.('8.0')){tg.onEvent?.('fullscreenChanged',sync);tg.onEvent?.('fullscreenFailed',failed)}return()=>{document.removeEventListener('fullscreenchange',sync);if(tg?.isVersionAtLeast?.('8.0')){tg.offEvent?.('fullscreenChanged',sync);tg.offEvent?.('fullscreenFailed',failed)}document.documentElement.classList.remove('p1-is-fullscreen')}},[]);
 const [context,setContext]=useState({authenticated,forApp});
 if(context.authenticated!==authenticated||context.forApp!==forApp){
  setContext({authenticated,forApp});setCode('');setExpires(0);setPanel(forApp);setMessage('');
 }
 async function fullscreen(){setMessage('');const tg=telegramApp();try{if(document.fullscreenElement){await document.exitFullscreen();return}if(tg?.initData&&tg.isVersionAtLeast?.('8.0')){if(tg.isFullscreen)tg.exitFullscreen();else{tg.expand?.();tg.requestFullscreen()}return}if(document.fullscreenEnabled&&document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();return}tg?.expand?.();setMessage('Telegram ограничивает размер этого окна. Откройте CRM кнопкой «В браузере».')}catch{setMessage('Развернуть окно не удалось. Для работы на компьютере откройте CRM кнопкой «В браузере».')}}
 async function makeCode(){setBusy(true);setMessage('');setCode('');try{const value=await request<{code:string;expires:number}>('browser-code',{});setCode(value.code);setExpires(value.expires)}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 function openBrowser(e:React.MouseEvent<HTMLAnchorElement>){const tg=telegramApp();if(tg?.initData&&tg.openLink){e.preventDefault();tg.openLink(window.location.origin+'/work')}}
 return <section className="p1-display"><div className="p1-display-actions">{!forApp&&<button className="p1-secondary" onClick={fullscreen}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>} {full?'Свернуть экран':'На весь экран'}</button>}{!passwordOnly&&<button className="p1-secondary" aria-expanded={panel} onClick={()=>{setPanel(v=>!v);setMessage('');setCode('')}}><Monitor size={16}/>{forApp?'Войти в приложение по коду':'В браузере'}</button>}</div>{message&&<p className="p1-display-message" role="status">{message}</p>}
 {!passwordOnly&&panel&&<section className="p1-panel p1-browser-panel"><div className="p1-section-head"><h3>{forApp?'Вход в установленное приложение':'Вход в браузере'}</h3><button className="p1-icon" aria-label="Закрыть вход в браузере" onClick={()=>{setPanel(false);setCode('');setMessage('')}}><X size={16}/></button></div>{authenticated?<><ol><li>Получите одноразовый код для своего аккаунта.</li><li>Откройте установленный ярлык P1 Control и вставьте код в поле «Код из Telegram».</li></ol><button className="p1-primary" disabled={busy} onClick={makeCode}>{code?'Получить новый код':'Получить код для входа'}</button>{code&&<div className="p1-browser-code"><span>Одноразовый код</span><input ref={codeInput} className="p1-browser-code-value" aria-label="Одноразовый код" value={code} readOnly onFocus={event=>event.currentTarget.select()}/><button type="button" className="p1-link" onClick={copyCode}><Copy size={16}/>Скопировать код</button><small>Действует до {new Date(expires).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})} МСК, используется один раз. Откроется ваш аккаунт с вашими правами.</small></div>}</>:<p>Получите код в уже открытом кабинете Telegram: «В браузере» → «Получить код для входа».</p>}<a className="p1-secondary" href="/work" target="_blank" rel="noopener noreferrer" onClick={openBrowser}>Открыть CRM в браузере <ArrowUpRight size={16}/></a></section>}
 </section>;
}
export function WorkBrowserLogin({onLogin}:{onLogin:(code:string)=>Promise<void>}){
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <section className="p1-browser-login"><h2>Вход в ярлык</h2><p>В открытой CRM в Telegram нажмите «Вход в ярлык» → «Получить код для входа».</p><form className="p1-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await onLogin(code);setCode('')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}><WorkSecretInput label="Код из Telegram" visibilityLabel="код из Telegram" autoComplete="one-time-code" spellCheck={false} autoCapitalize="characters" value={code} required maxLength={64} onChange={e=>setCode(e.target.value)}/>{error&&<p className="p1-error" role="alert">{error}</p>}<button className="p1-primary" disabled={busy||!code.trim()}><Monitor size={17}/>{busy?'Проверяем код…':'Войти в CRM'}</button></form></section>;
}
