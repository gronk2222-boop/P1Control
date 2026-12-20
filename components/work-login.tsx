'use client';
import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {ArrowLeft,ArrowRight,LockKeyhole,UserRoundPlus} from 'lucide-react';
import WorkSecretInput from './work-secret-input';
import WorkThemeToggle from './work-theme-toggle';

function GoogleIcon(){
 return <svg viewBox="0 0 48 48" width="19" height="19" aria-hidden="true">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.73 9.5 24 9.5Z"/>
  <path fill="#4285F4" d="M46.98 24.55c0-1.6-.15-3.13-.38-4.62H24v9.18h12.94a11.07 11.07 0 0 1-4.8 7.27l7.74 6C44.4 38.2 46.98 31.97 46.98 24.55Z"/>
  <path fill="#FBBC05" d="M10.53 28.59a14.41 14.41 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z"/>
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.62l-7.75-6c-2.15 1.45-4.9 2.3-8.15 2.3-6.27 0-11.57-4.22-13.47-9.91l-7.98 6.18A24 24 0 0 0 24 48Z"/>
 </svg>;
}

type Props={loading:boolean;demo?:boolean;error?:string;onLogin:(login:string,password:string)=>Promise<void>};
export default function WorkLogin({loading,demo=false,error:startupError,onLogin}:Props){
 const [login,setLogin]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [register,setRegister]=useState(false),[trialPassword,setTrialPassword]=useState(''),[notice,setNotice]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),moved=useRef(false);
 const illustration=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(moved.current)heading.current?.focus()},[register]);
 function changeForm(next:boolean){
  moved.current=true;setTrialPassword('');setPassword('');setNotice('');setError('');setRegister(next);
 }
 function parallax(event:PointerEvent<HTMLDivElement>){
  if(event.pointerType!=='mouse'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const frame=event.currentTarget.getBoundingClientRect();
  const x=(event.clientX-frame.left)/frame.width-.5;
  const y=(event.clientY-frame.top)/frame.height-.5;
  illustration.current?.style.setProperty('--p1-auth-x',x*40+'px');
  illustration.current?.style.setProperty('--p1-auth-y',y*32+'px');
 }
 function reset(){
  illustration.current?.style.removeProperty('--p1-auth-x');
  illustration.current?.style.removeProperty('--p1-auth-y');
 }
 const registration=demo&&register;
 return <main className="p1-auth">
  <div ref={illustration} className="p1-auth-visual" aria-hidden="true" onPointerMove={parallax} onPointerLeave={reset}>
   <div className="p1-auth-orbit p1-auth-orbit-a"/><div className="p1-auth-orbit p1-auth-orbit-b"/><div className="p1-auth-grid"/>
   <div className="p1-auth-visual-brand"><span>P1</span><strong>CONTROL</strong><small>ПРОИЗВОДСТВО №1</small></div>
  </div>
  <div className="p1-auth-content">
   <header className="p1-auth-header"><div className="p1-auth-brand"><span>P1</span><strong>CONTROL</strong></div><WorkThemeToggle/></header>
   <div className="p1-auth-formwrap">
    <div key={registration?'registration':'login'} className="p1-auth-stage">
     <div className="p1-auth-symbol">{registration?<UserRoundPlus size={23}/>:<LockKeyhole size={23}/>}</div>
     <h1 ref={heading} tabIndex={-1}>{registration?'Регистрация':'Вход в P1 Control'}</h1>
     {registration?<>
      <p className="p1-auth-subtitle">Учебная форма. Используйте вымышленные имя, почту и пароль.</p>
      <form className="p1-auth-form" autoComplete="off" onSubmit={event=>{
       event.preventDefault();
       event.currentTarget.reset();
       changeForm(false);
       setNotice('Учебная регистрация завершена. Учётная запись не создана.');
      }}>
       <label htmlFor="p1-trial-name">Имя</label>
       <input id="p1-trial-name" placeholder="Например, Анна Демо" required maxLength={100}/>
       <label htmlFor="p1-trial-mail">Почта</label>
       <input id="p1-trial-mail" type="email" placeholder="demo@example.invalid" required maxLength={120}/>
       <WorkSecretInput label="Учебный пароль" autoComplete="new-password" placeholder="Не меньше 8 символов" required minLength={8} maxLength={128} value={trialPassword} onChange={event=>setTrialPassword(event.target.value)}/>
       <button type="submit" className="p1-auth-submit">Проверить регистрацию<ArrowRight size={19}/></button>
      </form>
      <button type="button" className="p1-auth-link" onClick={()=>changeForm(false)}><ArrowLeft size={16}/>Ко входу</button>
     </>:<>
      <p className="p1-auth-subtitle">Введите логин или почту и пароль.</p>
      <form className="p1-auth-form" onSubmit={async e=>{
       e.preventDefault();if(busy||loading)return;
       setBusy(true);setError('');setNotice('');
       try{await onLogin(login.trim(),password);setPassword('')}catch(e){setError((e as Error).message)}finally{setBusy(false)}
      }}>
       <label htmlFor="p1-login">Логин или почта</label>
       <input id="p1-login" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Введите логин или email" required maxLength={120} value={login} onChange={e=>setLogin(e.target.value)} disabled={busy||loading}/>
       <WorkSecretInput label="Пароль" name="password" autoComplete="current-password" placeholder="Введите пароль" required maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} disabled={busy||loading}/>
       {(error||startupError)&&<p role="alert" className="p1-auth-error">{error||startupError}</p>}
       <button type="submit" className="p1-auth-submit" disabled={loading||busy||!login.trim()||!password}>{loading?'Проверяем сеанс…':busy?'Входим…':'Войти'}<ArrowRight size={19}/></button>
      </form>
      {demo&&<div className="p1-auth-options">
       <div><button type="button" className="p1-auth-link" disabled={busy} onClick={()=>changeForm(true)}>Регистрация</button><small>Учебный режим</small></div>
       <div className="p1-auth-providers">
        <button type="button" disabled={busy} onClick={()=>setNotice('Google · учебный предпросмотр. Для входа используйте локальную учётную запись P1 Control.')}><GoogleIcon/>Войти через Google</button>
        <button type="button" disabled={busy} onClick={()=>setNotice('Яндекс · учебный предпросмотр. Для входа используйте локальную учётную запись P1 Control.')}><span className="p1-auth-yandex" aria-hidden="true">Я</span>Войти через Яндекс</button>
       </div>
       {notice&&<p className="p1-auth-notice" role="status">{notice}</p>}
      </div>}
     </>}
    </div>
   </div>
   <footer>© P1 Control · Производство №1</footer>
  </div>
 </main>
}
