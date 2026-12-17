'use client';
import {useState} from 'react';
import {clientId} from '../lib/client-id';
import type {CorporateMailResult} from '../lib/corporate-mail-shared';

export default function ObjectSupplierRequest({id,address,request}:{id:string;address:string;request:<T>(route:string,body?:unknown)=>Promise<T>}){
 const [kind,setKind]=useState('Алюминий'),[email,setEmail]=useState(''),[details,setDetails]=useState(''),[file,setFile]=useState<File|null>(null);
 const [formVersion,setFormVersion]=useState(0),[attempt,setAttempt]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[sent,setSent]=useState(false);
 async function send(){
  setBusy(true);setNotice('');
  try{
   let result:CorporateMailResult;
   if(attempt)result=await request('corporate-mail-status/'+attempt);
   else{
    const key=clientId(),body=new FormData();
    body.set('id',key);body.set('to',email);body.set('subject',(id+' · '+kind+' · '+address).slice(0,180));
    body.set('body','Добрый день! Просим направить предложение, счёт и срок поставки по объекту '+address+' ('+id+').\n'+kind+'. '+details+'\nПожалуйста, сохраните адрес и номер объекта в теме ответа.');
    if(file)body.set('file',file);setAttempt(key);result=await request('order-supplier-mail/'+encodeURIComponent(id)+'/'+({Алюминий:'material',Стекло:'glass',Покраска:'paint'}[kind]),body);
   }
   setSent(result.status==='sent');setNotice({sent:'Запрос принят рабочей почтой.',failed:'Почта отклонила запрос.',unknown:'Проверьте отправленные письма.',sending:'Запрос обрабатывается.'}[result.status]);
   if(result.status==='failed')setAttempt('');
  }catch(e){if((e as Error&{status?:number}).status===404)setAttempt('');setNotice((e as Error).message)}
  finally{setBusy(false)}
 }
 return <details><summary>Запросить счёт у поставщика</summary><form className="p1-form" onSubmit={e=>{e.preventDefault();void send()}}>
 <fieldset key={formVersion} disabled={busy||!!attempt}><p>{address} · {id}</p><label>Что запрашиваем<select value={kind} onChange={e=>setKind(e.target.value)}>{['Алюминий','Стекло','Покраска'].map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Почта поставщика<input required type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label>Что нужно рассчитать<textarea required value={details} maxLength={8000} onChange={e=>setDetails(e.target.value)}/></label>
 <label>Спецификация или чертёж<input type="file" onChange={e=>setFile(e.target.files?.[0]||null)}/></label></fieldset>
 {sent?<button type="button" onClick={()=>{setFormVersion(n=>n+1);setSent(false);setAttempt('');setEmail('');setDetails('');setFile(null);setNotice('');}}>Следующий запрос</button>:<button disabled={busy||!address}>{attempt?'Проверить отправку':'Отправить запрос'}</button>}{notice&&<p role="status">{notice}</p>}</form></details>;
}
