'use client';
import {useState} from 'react';
import {ArrowRight,LockKeyhole} from 'lucide-react';
import WorkSecretInput from './work-secret-input';
export default function WorkLogin({loading,error:startupError,onLogin}:{loading:boolean;error?:string;onLogin:(login:string,password:string)=>Promise<void>}){
 const [login,setLogin]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <main className="p1-auth">
  <div className="p1-auth-visual" aria-hidden="true"><div className="p1-auth-orbit p1-auth-orbit-a"/><div className="p1-auth-orbit p1-auth-orbit-b"/><div className="p1-auth-grid"/><div className="p1-auth-visual-brand"><span>P1</span><strong>CONTROL</strong><small>ПРОИЗВОДСТВО №1</small></div></div>
  <div className="p1-auth-content"><div className="p1-auth-brand"><span>P1</span><strong>CONTROL</strong></div><div className="p1-auth-formwrap">
    <div className="p1-auth-symbol"><LockKeyhole size={23}/></div>
    <h1>Вход в P1 Control</h1><p className="p1-auth-subtitle">Введите логин или почту и пароль.</p>
    <form className="p1-auth-form" onSubmit={async e=>{e.preventDefault();if(busy||loading)return;setBusy(true);setError('');try{await onLogin(login.trim(),password);setPassword('')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}>
     <label htmlFor="p1-login">Логин или почта</label><input id="p1-login" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Введите логин или email" required maxLength={120} value={login} onChange={e=>setLogin(e.target.value)} disabled={busy||loading}/>
     <WorkSecretInput label="Пароль" name="password" autoComplete="current-password" placeholder="Введите пароль" required maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} disabled={busy||loading}/>
     {(error||startupError)&&<p role="alert" className="p1-auth-error">{error||startupError}</p>}
     <button type="submit" className="p1-auth-submit" disabled={loading||busy||!login.trim()||!password}>{loading?'Проверяем сеанс…':busy?'Входим…':'Войти'}<ArrowRight size={19}/></button>
    </form>
  </div><footer>© P1 Control · Производство №1</footer></div>
 </main>
}
