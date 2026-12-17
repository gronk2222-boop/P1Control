'use client';
import {useEffect,useRef,useState} from 'react';
import {clientId} from '../lib/client-id';
import type {BillParty} from '../lib/billing-shared';
import {companyLetterheadFile} from '../lib/company-letterhead-file';
import {companyRequisitesText,requisitesSubject,type CorporateMailResult} from '../lib/corporate-mail-shared';

type Upload={created_at:string;group:string;id:string;name:string};
type Request=<T>(path:string,body?:unknown)=>Promise<T>;

const attachmentWords=/(?:файл|документ|договор|паспорт|допуск|вложение|предложение|черт[её]ж|\.pdf|\.docx?|\.xlsx?)/i;
const companyDetailsCommand=(text:string)=>/реквизит/i.test(text)&&!/реквизит\S*\s+(?:клиента|покупателя|поставщика|подрядчика|партн[её]ра)|запроси|попроси/i.test(text);
const emailAddress=/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
export function isFileMailCommand(text:string){
 return /(?:отправ[ьи]|перешли|вышли|отошли|пошли|напиши|подтверди)/i.test(text)&&(companyDetailsCommand(text)||attachmentWords.test(text)||emailAddress.test(text)||/письмо|почт/i.test(text));
}

export default function SecretaryFileMail({request,command,onClose}:{request:Request;command:string;onClose:()=>void}){
 const company=companyDetailsCommand(command);
 const attachment=!company&&(!command.trim()||attachmentWords.test(command));
 const [info,setInfo]=useState<{party:BillParty;companyRevision:number;sender:string}|null>(null);
 const specifiedBody=command.split(/(?:текст(?: письма)?|сообщение)\s*[:,]?\s+/i).slice(1).join(' ').trim();
 const [body,setBody]=useState(specifiedBody||(company?'Добрый день! Направляем реквизиты нашей компании. Фирменный бланк приложен к письму.':attachment?'Добрый день! Направляем документ во вложении.':command.replace(emailAddress,'').replace(/^(?:подтверди)\s+/i,'Подтверждаю ').replace(/(?:на|по)\s+(?:электронн\S*\s+)?(?:почт\S*|адрес)\s*$/i,'').trim()));
 const [files,setFiles]=useState<Upload[]>([]),[selected,setSelected]=useState(''),[search,setSearch]=useState('');
 const [to,setTo]=useState(command.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)?.[0]||'');
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [attempt,setAttempt]=useState(''),[done,setDone]=useState(false);
 const load=useRef(request);
 const key=(file:Upload)=>file.group+'/'+file.id;
 useEffect(()=>{
  let active=true;
  Promise.all([company?Promise.resolve([] as Upload[]):load.current<Upload[]>('visible-uploads'),load.current<{connected:boolean;party:BillParty;companyRevision:number;sender:string}>('corporate-mail')]).then(([rows,mail])=>{
   if(!active)return;
   setInfo(mail);setFiles(rows);setReady(mail.connected);
   const matches=rows.filter(f=>command.toLowerCase().includes(f.name.toLowerCase()));
   if(matches.length===1)setSelected(key(matches[0]));
   if(!mail.connected)setNotice('Подключите рабочий ящик в разделе «Почта».');
   else if(attachment&&!rows.length)setNotice('В CRM пока нет доступных вам файлов.');
  }).catch(e=>{if(active)setNotice(e.message)});
  return ()=>{active=false};
 },[command,company,attachment]);
 const file=files.find(f=>key(f)===selected);
 async function submit(){
  if(busy||attachment&&!file||!body.trim()||!ready||done)return;
  setBusy(true);
  try{
   let result:CorporateMailResult;
   if(attempt)result=await request('corporate-mail-status/'+attempt);
   else{

    const form=new FormData(),id=clientId();
    form.set('id',id);form.set('to',to.trim());form.set('subject',(company?requisitesSubject:file?.name||body).replace(/[\r\n]+/g,' ').slice(0,180));
    form.set('body',body);
    if(company&&info){
     form.set('requisites','yes');form.set('revision',String(info.companyRevision));
     form.set('file',await companyLetterheadFile(info.party));
    }
    if(file)form.set('file',await request<Blob>('visible-upload/'+key(file)),file.name);
    setAttempt(id);
    result=await request('corporate-mail-send',form);
   }
   setNotice({sent:'Рабочая почта приняла письмо для отправки.',sending:'Письмо обрабатывается.',failed:'Почта отклонила письмо. Проверьте адрес.',unknown:'Подтверждение не получено. Проверьте отправленные в рабочей почте.'}[result.status]);
   if(result.status==='failed')setAttempt('');
   if(result.status==='sent'||result.status==='unknown')setDone(true);
  }catch(e){
   const error=e as Error&{status?:number};
   if((error.status===404&&attempt)||error.status===400||error.status===409)setAttempt('');
   setNotice(error.message);
  }finally{setBusy(false)}
 }
 return <form className="p1-form" onSubmit={e=>{e.preventDefault();void submit()}}>
  <h3>{company?'Секретарь · реквизиты компании':attachment?'Отправить файл из CRM':'Письмо из CRM'}</h3>
  {company&&info&&<><p>Отправитель: {info.sender} · Вложение: фирменный бланк PDF</p><details><summary>Посмотреть реквизиты компании</summary><pre className="p1-company-requisites-text">{companyRequisitesText(info.party)}</pre></details></>}
  <fieldset disabled={busy||!!attempt}>{attachment&&<><label>Поиск по имени файла<input value={search} onChange={e=>{setSearch(e.target.value);setSelected('')}}/></label>
  <label>Вложение<select required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Выберите файл</option>{files.filter(f=>f.name.toLowerCase().includes(search.toLowerCase())).map(f=><option key={key(f)} value={key(f)}>{f.name} · {new Date(f.created_at).toLocaleDateString('ru-RU')}</option>)}</select></label></>}
  <label>Электронная почта получателя<input type="email" required value={to} onChange={e=>setTo(e.target.value)}/></label><label>Текст письма<textarea required maxLength={12000} value={body} onChange={e=>setBody(e.target.value)}/></label></fieldset>
  {notice&&<p role="status">{notice}</p>}
  {!done&&<button className="p1-primary" disabled={busy||!ready||attachment&&!file||!body.trim()||!to.trim()}>{attempt?'Проверить отправку':'Отправить письмо'}</button>}
  <button type="button" className="p1-secondary" disabled={busy} onClick={onClose}>Закрыть</button>
 </form>;
}

export function ClientRequisites({request,email}:{request:Request;email?:string}){
 const [open,setOpen]=useState(false);
 return open?<SecretaryFileMail command={'Отправь наши реквизиты '+(email||'')} request={request} onClose={()=>setOpen(false)}/>:<button type="button" className="p1-secondary" onClick={()=>setOpen(true)}>Отправить реквизиты через секретаря</button>;
}
