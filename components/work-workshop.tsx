'use client';
import ExcelDownload from './excel-download';
import {useLayoutEffect,useEffect,useRef,useState,type FormEvent} from 'react';
import {Factory,Plus} from 'lucide-react';
import WorkTimesheet from './work-timesheet';
import WorkProfileDialog from './work-profile-dialog';
import {downloadCsv} from '../lib/csv-export';
import type {WorkshopContact} from '../lib/workshop';
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
const blank={name:'',position:'',phone:'',additionalPhone:'',email:'',active:true};
const fields=[
 ['name','Фамилия, имя, отчество',160,'text'],
 ['position','Должность',120,'text'],
 ['phone','Рабочий телефон',50,'tel'],
 ['additionalPhone','Дополнительный телефон',50,'tel'],
 ['email','Электронная почта',160,'email'],
] as const;
export default function WorkWorkshop({request,readOnly=false,canSeeTimesheet=false,initialTab='contacts',saveAsOwner}:{
 request:Request;readOnly?:boolean;canSeeTimesheet?:boolean;initialTab?:'contacts'|'timesheet';saveAsOwner?:(contact:WorkshopContact)=>Promise<unknown>;
}){
 const ref=useRef(request);useLayoutEffect(()=>{ref.current=request;},[request]);
 const [section,setSection]=useState(initialTab);
 const [data,setData]=useState<{contacts:WorkshopContact[];canManage:boolean}|null>(null);
 const [draft,setDraft]=useState<WorkshopContact|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const mayEdit=!!data?.canManage&&(!readOnly||!!saveAsOwner);
 async function load(){setData(await ref.current('workshop'))}
 useEffect(()=>{load().catch(e=>setError(e.message))},[]);
 async function save(event:FormEvent){
  event.preventDefault();if(!draft||busy||!mayEdit)return;
  setBusy(true);setError('');setNotice('');
  try{
   if(saveAsOwner)await saveAsOwner(draft);
   else await request('workshop-contact-save',draft);
   await load();setDraft(null);setNotice('Карточка сотрудника сохранена');
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 function edit(contact?:WorkshopContact){
  setError('');setNotice('');setDraft(contact?{...contact}:{id:crypto.randomUUID(),revision:0,...blank});
 }
 const contacts=()=>[
    ['ФИО','Должность','Рабочий телефон','Дополнительный телефон','Почта'],
    ...(data?.contacts??[]).filter(contact=>contact.active).map(contact=>[contact.name,contact.position,contact.phone,contact.additionalPhone,contact.email]),
   ];
 const navigation=canSeeTimesheet&&<div className="p1-stage-filters">
  <button className={section==='contacts'?'active':''} onClick={()=>setSection('contacts')}>Сотрудники цеха</button>
  <button className={section==='timesheet'?'active':''} onClick={()=>setSection('timesheet')}>Табель</button>
 </div>;
 if(section==='timesheet'&&canSeeTimesheet)return <section>{navigation}<WorkTimesheet request={request} readOnly={readOnly}/></section>;
 return <section>
  {navigation}
  <div className="p1-section-head"><h2><Factory size={24}/> Сотрудники цеха</h2></div>
  <div className="p1-action-row">
   {mayEdit&&<button className="p1-primary" onClick={()=>edit()}><Plus size={17}/>Новый сотрудник</button>}
   {!!data?.contacts.some(contact=>contact.active)&&<>
    <ExcelDownload name="Kontakty_ceha" label="Контакты Excel" build={()=>({title:'Сотрудники цеха',rows:contacts(),widths:[36,28,24,24,38],landscape:true})}/>
    <button className="p1-secondary" onClick={()=>downloadCsv('Kontakty_ceha.csv',contacts())}>Контакты CSV</button>
   </>}
  </div>
  {!draft&&error&&<p className="p1-error" role="alert">{error}</p>}
  {notice&&<p className="p1-success" role="status">{notice}</p>}
  {draft&&<WorkProfileDialog title={data?.contacts.some(contact=>contact.id===draft.id)?'Карточка сотрудника':'Новый сотрудник'} busy={busy} error={error} onClose={()=>setDraft(null)}>
   <form className="p1-form" onSubmit={save}>
    {fields.map(([key,label,limit,type])=><label key={key}>{label}<input type={type} maxLength={limit} required={key==='name'} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></label>)}
    <label className="p1-contact-checkbox"><input type="checkbox" checked={draft.active} onChange={e=>setDraft({...draft,active:e.target.checked})}/>Сотрудник работает в цехе</label>
    {saveAsOwner&&<p className="p1-file-status">Изменение сохраняется от имени руководителя.</p>}
    <button className="p1-primary" disabled={busy}>Сохранить сотрудника</button>
   </form>
  </WorkProfileDialog>}
  {!data&&!error&&<p>Загружаем контакты…</p>}
  {data&&!data.contacts.length&&<p>Карточек сотрудников пока нет.</p>}
  <div className="p1-contact-grid">{data?.contacts.map(contact=><article className="p1-panel p1-contact-pad" key={contact.id}>
    <h3>{contact.name}</h3>
    <p>{[contact.position,!contact.active?'В архиве':''].filter(Boolean).join(' · ')}</p>
    <ContactLinks phone={contact.phone} additionalPhone={contact.additionalPhone} email={contact.email}/>
    {mayEdit&&<button className="p1-secondary" onClick={()=>edit(contact)}>Редактировать карточку</button>}
   </article>)}</div>
 </section>;
}
export function ContactLinks({phone,additionalPhone,email}:{phone?:string;additionalPhone?:string;email?:string}){
 return <div className="p1-contact-links">
  {phone&&<a href={'tel:'+phone.replace(/[^+\d]/g,'')}>Телефон: {phone}</a>}
  {additionalPhone&&<a href={'tel:'+additionalPhone.replace(/[^+\d]/g,'')}>Дополнительный: {additionalPhone}</a>}
  {email&&<a href={'mailto:'+email}>{email}</a>}
 </div>;
}
