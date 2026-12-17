'use client';
import {useEffectEvent,useEffect,useState} from 'react';

import {bankFields,type BankFields} from '../lib/supplier-dossier-fields';
import {clientId} from '../lib/client-id';

type Attachment={id:string;name:string;record_id:string;created_at:string};
type Data={fields:Partial<BankFields>;revision:number;files:Attachment[]};
type Request=<T>(path:string,body?:unknown)=>Promise<T>;
export default function SupplierDossier({company,request}:{company:string;request:Request}){
 const base='supplier-dossier/'+encodeURIComponent(company);
 const [data,setData]=useState<Data|null>(null),[draft,setDraft]=useState<Partial<BankFields>|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const fetchResource=useEffectEvent(request);
 useEffect(()=>{
  let active=true;
  fetchResource<Data>(base).then(value=>{if(active)setData(value)}).catch(e=>{if(active)setError(e.message)});
  return ()=>{active=false};
 },[base]);
 async function run(fn:()=>Promise<void>){
  setBusy(true);setError('');setNotice('');
  try{await fn()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function save(){
  if(!draft||!data)return;
  const result=await request<Pick<Data,'fields'|'revision'>>(base+'/save',{fields:draft,revision:data.revision});
  setData({...data,...result});setDraft(null);setNotice('Реквизиты сохранены');
 }
 async function upload(file:File,kind:string){
  const form=new FormData();
  form.set('file',file);form.set('recordId',company+'/'+kind);form.set('kind','register_document');form.set('uploadId',clientId());
  await request(base+'/upload',form);
  setData(await request<Data>(base));setNotice('Файл сохранён');
 }
 async function download(file:Attachment){
  const blob=await request<Blob>(base+'/file/'+file.id);
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=file.name;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 }
 function documents(kind:string,label:string){
  return <>{data?.files.filter(file=>file.record_id===company+'/'+kind).map(file=><p key={file.id}><button type="button" disabled={busy} onClick={()=>run(()=>download(file))}>{file.name} ↓</button> <small>{new Date(file.created_at).toLocaleDateString('ru-RU')}</small></p>)}
  <label>{label}<input type="file" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void run(()=>upload(file,kind))}}/></label><small>До 10 МБ на файл</small></>;
 }
 return <section className="p1-supplier-dossier">
 {error&&<p role="alert" className="p1-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
 <details><summary>Реквизиты и карточка предприятия</summary>
 {data?(draft?<form className="p1-form" onSubmit={e=>{e.preventDefault();void run(save)}}>
 {(Object.keys(bankFields) as (keyof BankFields)[]).map(k=><label key={k}>{bankFields[k]}<input maxLength={1000} value={draft[k]??''} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}
 <button disabled={busy}>Сохранить реквизиты</button><button type="button" disabled={busy} onClick={()=>setDraft(null)}>Отмена</button></form>:<>
 <dl>{(Object.keys(bankFields) as (keyof BankFields)[]).filter(k=>data.fields[k]).map(k=><div key={k}><dt>{bankFields[k]}</dt><dd>{data.fields[k]}</dd></div>)}</dl>
 <button type="button" onClick={()=>setDraft({...data.fields})}>Редактировать реквизиты</button>
 {documents('card','Прикрепить карточку предприятия')}</>):!error&&<p>Загрузка…</p>}
 </details>
 <details><summary>Договоры и приложения{data?' ('+data.files.filter(f=>f.record_id===company+'/contract').length+')':''}</summary>{data&&documents('contract','Прикрепить договор или приложение')}</details>
 </section>;
}
