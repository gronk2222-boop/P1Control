'use client';
import {useState,type FormEvent} from 'react';
import {useWorkResource} from './use-work-resource';

import type {ProcurementSupplier,Register} from '../lib/procurement-suppliers';
import WorkProfileDialog from './work-profile-dialog';

type Attachment={id:string;record_id:string;name:string};
type Book={rows:ProcurementSupplier[];files:Attachment[];fileStorage:boolean};
type RequestApi=<T>(path:string,body?:unknown)=>Promise<T>;
const empty:ProcurementSupplier={id:'',revision:0,name:'',inn:'',account:'',registrationDate:'',contact:'',phone:'',email:'',messengers:'',note:''};
const inputs=[
 ['name','Название','text',300],['inn','ИНН','text',12],
 ['account','Банковский счёт','text',100],['registrationDate','Дата регистрации','text',60],
 ['contact','Контактное лицо','text',160],['phone','Телефон','tel',120],
 ['email','Электронная почта','email',180],['messengers','Мессенджеры','text',500],
] as const;

export function WorkProcurementSuppliers({request,readOnly,register='supplier'}:{request:RequestApi;readOnly:boolean;register?:Register}){
 const buyer=register==='buyer';
 const endpoint='procurement-'+register;
 const title=buyer?'Покупатели':'Поставщики';
 const entity=buyer?'покупателя':'поставщика';
 const [book,setBook]=useState<Book>(),[query,setQuery]=useState('');
 const [draft,setDraft]=useState<ProcurementSupplier|null>(null);
 const [savedName,setSavedName]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const report=(e:unknown)=>setError(e instanceof Error?e.message:'Не удалось выполнить действие');
 const load=useWorkResource<Book>(endpoint+'s',request,setBook,setError);
 async function run(action:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setError('');
  try{await action();}catch(e){report(e);}finally{setBusy(false);}
 }
 function open(row:ProcurementSupplier){setSavedName('');setDraft(row);setError('');}
 function update(field:keyof typeof empty,value:string){setSavedName('');setDraft(row=>row&&({...row,[field]:value}));}
 function save(e:FormEvent){
  e.preventDefault();
  if(!draft||readOnly)return;
  void run(async()=>{
   const saved=await request<{id:string;revision:number}>(endpoint+'-save',draft);
   setDraft({...draft,...saved});
   setSavedName(draft.name.trim());
   await load();
  });
 }
 const term=query.trim().toLocaleLowerCase('ru');
 const rows=book?.rows.filter(row=>[row.name,row.inn,row.contact,row.phone,row.email].some(value=>value.toLocaleLowerCase('ru').includes(term)));
 return <section className="p1-panel p1-ops-panel">
  <h2>{title}{book&&' · '+book.rows.length}</h2>
  <div className="p1-ops-toolbar">
   <input aria-label={'Поиск '+entity} placeholder="Название, ИНН или контакт" value={query} onChange={e=>setQuery(e.target.value)}/>
   {!readOnly&&book&&<button className="p1-primary" onClick={()=>open(empty)}>Добавить {entity}</button>}
  </div>
  {!draft&&error&&<p className="p1-error" role="alert">{error}</p>}
  {rows?.length===0&&<p>{title} не найдены</p>}
  {rows?.map(row=><button className="p1-supplier-row" key={row.id} onClick={()=>open(row)}><strong>{row.name}</strong><span>{row.inn&&'ИНН '+row.inn}</span></button>)}
  {draft&&<WorkProfileDialog title={'Карточка '+entity+(draft.name?' · '+draft.name:'')} busy={busy} error={error} onClose={()=>setDraft(null)}>
   <form className="p1-form" onSubmit={save}>
    <fieldset className="p1-profile-block" disabled={busy||readOnly}>
     <legend>Реквизиты и контакты</legend>
     {inputs.filter(([name])=>!buyer||name!=='account').map(([name,label,type,max])=><label key={name}>{label}<input type={type} maxLength={max} required={name==='name'} value={draft[name]} onChange={e=>update(name,e.target.value)}/></label>)}
     <label className="p1-supplier-wide">Дополнительная информация<textarea rows={3} maxLength={4000} value={draft.note} onChange={e=>update('note',e.target.value)}/></label>
    </fieldset>
    {!readOnly&&<button type="submit" className="p1-primary" disabled={busy}>{busy?'Подождите…':'Сохранить карточку'}</button>}
    {savedName&&<p className="p1-success" role="status">Карточка «{savedName}» сохранена</p>}
   </form>
   {draft.revision>0&&<div className="p1-form">
    <h3>Файлы с реквизитами</h3>
    {book?.files.filter(file=>file.record_id===draft.id).map(file=><button key={file.id} type="button" disabled={busy} onClick={()=>void run(async()=>{
     const blob=await request<Blob>(endpoint+'-file/'+encodeURIComponent(file.id));
     const url=URL.createObjectURL(blob);
     const link=document.createElement('a');link.href=url;link.download=file.name;link.click();
     setTimeout(()=>URL.revokeObjectURL(url),1000);
    })}>{file.name}</button>)}
    {!readOnly&&(book?.fileStorage?<label>Прикрепить файлы до 10 МБ каждый
     <input type="file" multiple disabled={busy} onChange={e=>{
      const files=Array.from(e.target.files??[]);
      e.target.value='';
      void run(async()=>{
       try{
        for(const file of files){
         const body=new FormData();
         body.set('kind','procurement_'+register+'_document');
         body.set('recordId',draft.id);
         body.set('file',file);
         await request(endpoint+'-file-upload',body);
        }
       }finally{await load();}
      });
     }}/>
    </label>:<p>Хранилище файлов недоступно</p>)}
   </div>}
  </WorkProfileDialog>}
 </section>;
}
