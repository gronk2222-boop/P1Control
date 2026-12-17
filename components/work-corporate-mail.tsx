'use client';
import {useEffectEvent,useEffect,useState,type FormEvent} from 'react';

import WorkSecretInput from './work-secret-input';

import {Copy,Download,Mail} from 'lucide-react';
import {clientId} from '../lib/client-id';
import type {BillParty} from '../lib/billing-shared';
import {companyLetterheadSections,companyPdfFilename} from '../lib/company-letterhead';
import {companyRequisitesText,requisitesSubject,type CorporateMailResult} from '../lib/corporate-mail-shared';
import {companyLetterheadFile} from '../lib/company-letterhead-file';
import WorkProfileDialog from './work-profile-dialog';

type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type MailSetting={sender:string;connected:boolean;canConnect:boolean};
type MailInfo=MailSetting&{party:BillParty;companyRevision:number};
type Props={request:Request;mode:'requisites'|'mail';readOnly:boolean;recipient?:string};

export default function WorkCorporateMail({request,mode,readOnly,recipient=''}:Props){
 const [info,setInfo]=useState<MailInfo|null>(null);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[downloading,setDownloading]=useState(false);
 const [compose,setCompose]=useState(false),[connecting,setConnecting]=useState(false);
 const [password,setPassword]=useState(''),[busy,setBusy]=useState(false);
 const [id,setId]=useState(clientId),[to,setTo]=useState(recipient),[subject,setSubject]=useState(recipient?'Запрос стоимости от Производства №1':''),[body,setBody]=useState(recipient?'Добрый день! Просим рассчитать стоимость и указать срок поставки.':'');
 const [include,setInclude]=useState(false),[file,setFile]=useState<File|null>(null),[checkPending,setCheckPending]=useState(false);
 const [draftError,setDraftError]=useState(''),[fileReset,setFileReset]=useState(0);
 const [letters,setLetters]=useState<{subject:string;body:string;filename:string;status:string;created_at:number}[]>([]);
 const fetchLetters=useEffectEvent(request);
 useEffect(()=>{if(recipient)fetchLetters<typeof letters>('catalog-letters',{email:recipient}).then(setLetters).catch(e=>setError(e.message));},[recipient,notice]);
 const isRequisites=mode==='requisites';
 const requisites=info?companyRequisitesText(info.party):'';

 const fetchMailbox=useEffectEvent(request);
 useEffect(()=>{
  let active=true;
  fetchMailbox<MailInfo>('corporate-mail').then(value=>{if(active)setInfo(value);}).catch(e=>{if(active)setError(e.message);});
  return ()=>{active=false;};
 },[]);

 async function copy(){
  setError('');setNotice('');
  try{await navigator.clipboard.writeText(requisites);setNotice('Реквизиты скопированы.');}
  catch{setError('Не удалось скопировать автоматически. Выделите текст реквизитов и скопируйте его.');}
 }

 async function downloadRequisites(){
  if(!info||downloading)return;
  setDownloading(true);setError('');setNotice('');
  try{
   const url=URL.createObjectURL(await companyLetterheadFile(info.party));
   const link=document.createElement('a');
   link.href=url;link.download=companyPdfFilename;link.click();
   setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch{setError('Не удалось скачать бланк. Попробуйте ещё раз.');}
  finally{setDownloading(false);}
 }

 function openComposer(){
  if(!compose&&!checkPending){
   setSubject(requisitesSubject);setInclude(true);
  }
  setCompose(true);setNotice('');
 }

 async function connectMailbox(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy||!info)return;
  const appPassword=password.trim();
  setBusy(true);setError('');setNotice('');
  try{
   const result=await request<MailSetting>('corporate-mail-connect',{password:appPassword});
   setInfo({...info,...result});setPassword('');setConnecting(false);setNotice('Корпоративная почта подключена.');
  }catch(error){setError((error as Error).message);}
  finally{setBusy(false);}
 }

 async function send(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy||!info?.connected)return;
  setDraftError('');setNotice('');setBusy(true);
  try{
   let result:CorporateMailResult;
   if(checkPending){
    result=await request<CorporateMailResult>('corporate-mail-status/'+id);
   }else{
    const form=new FormData();
    if(recipient)form.set('catalog','yes');
    form.set('id',id);form.set('to',to);form.set('subject',subject);form.set('body',body);
    form.set('requisites',include?'yes':'no');form.set('revision',String(info.companyRevision));
    if(file)form.set('file',file);
    result=await request<CorporateMailResult>('corporate-mail-send',form);
   }
   setCheckPending(result.status==='sending');
   if(result.status==='sending')setDraftError('Письмо ещё обрабатывается. Проверьте результат через несколько секунд.');
   if(result.status==='failed'){
    setDraftError('Почта не приняла письмо. Проверьте адрес и попробуйте снова.');
    setId(clientId());
   }
   if(result.status==='sent'||result.status==='unknown'){
    setNotice(result.status==='sent'?'Почта приняла письмо для отправки.':'Подтверждение отправки не получено. Проверьте письмо в аккаунте Mail, прежде чем отправлять снова.');
    setId(clientId());setTo(recipient);setSubject(recipient?'Запрос стоимости от Производства №1':'');setBody('');setInclude(false);setFile(null);setFileReset(count=>count+1);setCompose(false);
   }
  }catch(error){
   const failure=error as Error&{status?:number};
   if(checkPending&&failure.status===404){
    setCheckPending(false);
    setDraftError('Отправку не удалось найти. Можно повторить попытку.');
   }else{
    setCheckPending(checkPending||failure.name==='TypeError'||(failure.status??0)>=500);
    setDraftError(failure.message);
   }
  }finally{setBusy(false);}
 }

 const composer=<form className="p1-form" onSubmit={send}>
  <label>Кому<input type="email" required maxLength={180} value={to} disabled={busy||checkPending} onChange={e=>setTo(e.target.value)} autoComplete="off" placeholder="client@example.ru"/></label>
  <label>Тема<input required maxLength={180} value={subject} disabled={busy||checkPending} onChange={e=>setSubject(e.target.value)}/></label>
  <label>Сообщение<textarea rows={5} maxLength={12000} value={body} disabled={busy||checkPending} onChange={e=>setBody(e.target.value)}/></label>
  <label className="p1-mail-check"><input type="checkbox" checked={include} disabled={busy||checkPending} onChange={e=>setInclude(e.target.checked)}/>Добавить реквизиты ТД «Президент»</label>
  {include&&<details><summary>Реквизиты в письме</summary><pre className="p1-company-requisites-text">{requisites}</pre></details>}
  <label>Файл до 10 МБ<input key={fileReset} type="file" disabled={busy||checkPending} onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
  {draftError&&<p className="p1-error" role="alert">{draftError}</p>}
  <button type="submit" className="p1-primary" disabled={busy||!subject.trim()||(!include&&!body.trim())}>
   <Mail size={16}/>{busy?'Отправляю…':checkPending?'Проверить результат':'Отправить письмо'}
  </button>
 </form>;

 return <section className="p1-panel p1-ops-panel p1-corporate-mail">
  {error&&!connecting&&<p className="p1-error" role="alert">{error}</p>}
  {notice&&<p className="p1-success" role="status">{notice}</p>}
  {!info&&!error&&<p>Загрузка…</p>}
  {info&&<>
   {isRequisites&&<>
    <div className="p1-letterhead">
     <header className="p1-letterhead-title">
      <p>ПРОИЗВОДСТВО <span>№1</span></p>
      <h2>{info.party.name}</h2>
     </header>
     <div className="p1-action-row">
      <button type="button" className="p1-primary" disabled={downloading} onClick={downloadRequisites}><Download size={16}/>{downloading?'Готовим PDF…':'Скачать бланк PDF'}</button>
      <button type="button" className="p1-secondary" onClick={copy}><Copy size={16}/>Копировать реквизиты</button>
      {!readOnly&&info.connected&&<button type="button" className="p1-secondary" onClick={openComposer}><Mail size={16}/>Отправить клиенту</button>}
     </div>
     {companyLetterheadSections(info.party).map(section=><section key={section.title} className="p1-letterhead-section">
      <h3>{section.title}</h3>
      <dl className="p1-company-requisites">
       {section.rows.map(({label,value})=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
     </section>)}
    </div>
   </>}
   <p className="p1-file-status">Отправитель: {info.sender}{info.connected?'':' · требуется подключение'}</p>
   {!readOnly&&info.canConnect&&info.connected&&<button type="button" className="p1-primary" disabled={busy} onClick={async()=>{
    setBusy(true);setError('');setNotice('');
    try{const r=await request<{created:number;continued:number;attachments:number;notices?:{checkAt?:number}}>('sales-mail-sync',{});
     const schedule=(at?:number)=>{if(at)window.setTimeout(async()=>{try{const check=await request<{checkAt?:number}>('sales-mail-owner-check',{});schedule(check.checkAt)}catch{/* background queue will retry */}},Math.max(1000,at-Date.now()+250))};
     schedule(r.notices?.checkAt);setNotice('Новых заявок — '+r.created+', продолжений — '+r.continued+', вложений — '+r.attachments+'. Обновите раздел «Продажи».')}
    catch{setError('Проверьте доступ к входящим Mail и хранилищу документов.')}
    finally{setBusy(false)}
   }}>Проверить заявки из почты</button>}
   {!readOnly&&info.canConnect&&
    <button type="button" className="p1-link" onClick={()=>{setError('');setNotice('');setConnecting(true);}}>
     {info.connected?'Заменить пароль приложения':'Подключить почту Mail'}
    </button>}
   {!isRequisites&&!readOnly&&info.connected&&composer}
   {recipient&&<details><summary>Мои исходящие запросы ({letters.length})</summary>{letters.map((m,i)=><article key={i}><strong>{m.subject}</strong><p>{new Date(m.created_at).toLocaleString('ru-RU')} · {({sent:'Отправлено',failed:'Ошибка',unknown:'Требует проверки',sending:'Отправляется'} as Record<string,string>)[m.status]}</p><p>{m.body}</p><small>{m.filename}</small></article>)}</details>}
  </>}
  {compose&&info?.connected&&<WorkProfileDialog title="Отправить реквизиты" busy={busy} onClose={()=>setCompose(false)}>{composer}</WorkProfileDialog>}
  {connecting&&<WorkProfileDialog title="Подключение почты Mail" busy={busy} error={error} onClose={()=>{setPassword('');setError('');setConnecting(false);}}>
   <p>Отправитель: {info?.sender}</p>
   <p>В Mail создайте отдельный пароль для P1 CONTROL с разрешением на чтение входящих по POP3 и отправку по SMTP. Скопируйте его в это поле.</p>
   <p><a className="p1-link" href="https://account.mail.ru/user/2-step-auth/passwords/" target="_blank" rel="noopener noreferrer">Открыть пароли для внешних приложений в Mail</a></p>
   <form className="p1-form" onSubmit={connectMailbox}>
    <WorkSecretInput label="Пароль приложения Mail" visibilityLabel="пароль приложения" name="mail-app-password" autoComplete="off" required maxLength={200} value={password} disabled={busy} onChange={e=>{setPassword(e.target.value);setError('');}}/>
    <button type="submit" className="p1-primary" disabled={busy||!password.trim()}>{busy?'Проверяю подключение…':'Проверить и подключить'}</button>
   </form>
  </WorkProfileDialog>}
 </section>;
}
