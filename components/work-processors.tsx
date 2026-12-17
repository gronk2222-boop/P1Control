'use client';
import {useState} from 'react';
import {useWorkResource} from './use-work-resource';

import SupplierDossier from './work-supplier-dossier';
import WorkCorporateMail from './work-corporate-mail';
import WorkProfileDialog from './work-profile-dialog';
import {clientId} from '../lib/client-id';
type StoredFile={id:string;name:string;record_id:string;created_at:string};
type ResponseData={files:StoredFile[];fileStorage?:boolean;rows:import('../lib/document-register').Processor[];};
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
const blank=()=>({id:clientId(),revision:0,name:'',region:'Москва',city:'',taxId:'',address:'',contact:'',managerName:'',managerPhone:'',managerEmail:'',phone:'',email:'',website:'',systems:'',services:'',note:''});
const fields={name:'Компания',city:'Город',taxId:'ИНН',address:'Адрес',contact:'Контактное лицо',phone:'Телефон',email:'Электронная почта',website:'Сайт',systems:'Профильные системы',services:'Направления / возможности производства',managerName:'Менеджер переработчика',managerPhone:'Прямой телефон менеджера',managerEmail:'Почта менеджера'};
export default function WorkProcessors({request}:{request:Request}){
 const [data,setData]=useState<ResponseData|null>(null),[draft,setDraft]=useState<ReturnType<typeof blank>|null>(null),[selected,setSelected]=useState(''),[region,setRegion]=useState('Все'),[search,setSearch]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const load=useWorkResource<ResponseData>('processors',request,setData,setError);
 async function act(fn:()=>Promise<unknown>){setBusy(true);setError('');try{await fn();await load()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function upload(id:string,files:File[]){for(const file of files){const form=new FormData();form.set('kind','processor_document');form.set('recordId',id);form.set('file',file);await request('processor-file-upload',form)}}
 async function download(id:string,name:string){const b=await request<Blob>('processor-file/'+id),url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 function attachments(id:string){return <>{data?.files.filter((f )=>f.record_id===id).map((f )=><p key={f.id}><button onClick={()=>act(()=>download(f.id,f.name))}>{f.name} ↓</button></p>)}<label>Прикрепить документы<input type="file" multiple disabled={busy} onChange={e=>{const fs=Array.from(e.target.files??[]);act(()=>upload(id,fs));e.target.value='';}}/></label><small>До 10 МБ на файл.</small></>}
 const row=data?.rows.find((r )=>r.id===selected);
 return <section className="p1-panel"><div className="p1-section-head"><button className="p1-primary" onClick={()=>setDraft(blank())}>Добавить переработчика</button></div>{error&&<p className="p1-error" role="alert">{error}</p>}
 <div className="p1-filter-row"><label>Регион<select value={region} onChange={e=>setRegion(e.target.value)}>{['Все','Москва','Московская область','Россия'].map(s=><option key={s}>{s}</option>)}</select></label><label>Поиск<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Компания, город, ИНН, система"/></label></div>
 <div className="p1-department-list">{data?.rows.filter((r )=>(region==='Все'||r.region===region)&&[r.name,r.city,r.taxId,r.systems,r.services].join(' ').toLowerCase().includes(search.toLowerCase())).map((r )=><button key={r.id} className="p1-department-card" onClick={()=>setSelected(r.id)}><strong>{r.name}</strong><span>{r.region} · {r.city}</span></button>)}</div>{data&&!data.rows.length&&<p>Карточек пока нет. Добавьте переработчика.</p>}
 {draft&&<WorkProfileDialog title="Карточка переработчика" busy={busy} error={error} onClose={()=>setDraft(null)}><form className="p1-form" onSubmit={e=>{e.preventDefault();act(async()=>{await request('processor-save',draft);setSelected(draft.id);setDraft(null)})}}><label>Регион<select value={draft.region} onChange={e=>setDraft({...draft,region:e.target.value})}>{['Москва','Московская область','Россия'].map(s=><option key={s}>{s}</option>)}</select></label>{Object.entries(fields).map(([k,label])=><label key={k}>{label}<input required={k==='name'} maxLength={400} value={draft[k as keyof typeof draft]??''} type={(k==='email'||k==='managerEmail')?'email':k==='phone'?'tel':'text'} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}<label>Дополнительная информация<textarea maxLength={8000} value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})}/></label><button className="p1-primary" disabled={busy}>Сохранить карточку</button></form></WorkProfileDialog>}
 {row&&!draft&&<WorkProfileDialog title={row.name} busy={busy} error={error} onClose={()=>setSelected('')}>{(row.managerEmail||row.email)&&<details><summary>Запрос стоимости и история писем</summary><WorkCorporateMail request={request} mode="mail" readOnly={false} recipient={row.managerEmail||row.email}/></details>}{Object.entries(fields).map(([k,label])=>row[k as keyof typeof fields]&&<p key={k}><strong>{label}</strong><br/>{row[k as keyof typeof fields]}</p>)}<SupplierDossier key={row.id} company={row.id} request={request}/><details><summary>Примечания</summary><p style={{whiteSpace:"pre-wrap"}}>{row.note||"Примечаний пока нет"}</p></details><button onClick={()=>setDraft({...row,managerEmail:row.managerEmail??'',managerName:row.managerName??'',managerPhone:row.managerPhone??''})}>Изменить карточку</button><details><summary>Документы компании</summary>{attachments(row.id)}</details></WorkProfileDialog>}
 </section>;
}
