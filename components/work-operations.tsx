'use client';
import {useEffectEvent,useEffect,useState,type FormEvent,type ReactNode} from 'react';
import {useWorkResource} from './use-work-resource';

import {paintPhoto} from '../lib/attachment-preview';
import {FilePreview,ReceiptThumbnail} from './mail-drawings';
import {movePage,receiptPages,uploadReceiptPages} from '../lib/receipt-pages';
import SaveCopy from './save-copy';
import WorkCorporateMail from './work-corporate-mail';

import WorkProfileDialog from './work-profile-dialog';
import {clientId} from '../lib/client-id';
import {tripKinds,type LogisticsTrip,directoryKinds,supplierKinds,stockUnits,legalForms,equipmentEvents,type Equipment,type CoatingOrder,type DirectoryContact,type DirectoryKind,type StockMovement} from '../lib/operations-shared';
import {moscowDay} from '../lib/workflow-shared';

type Request = <T=unknown>(path:string, body?:unknown)=>Promise<T>;
type Props = {request:Request; readOnly:boolean};
type ContactDraft = Omit<DirectoryContact,'id'|'revision'>;
const contactDraft=(kind:DirectoryKind):ContactDraft=>({kind,name:'',region:'',city:'',contact:'',phone:'',email:'',website:'',assortment:'',note:''});

const profileTemplates=[
 ['СИАЛ','сиал','sial'],
 ['АЛВИД','алвид','alvid'],
 ['VIDNAL','виднал','vidnal'],
 ['KRAUSS','краус','krauss'],
 ['ALUMARK','алюмарк','alumark'],
 ['ТАТПРОФ','татпроф','tatprof'],
 ['ALFORM','алформ','alform'],
 ['Алрокс','алрокс','alrox']
] as const;

function Input({label,value,change,required,type='text',max=180}:{label:string;value:string;change:(v:string)=>void;required?:boolean;type?:string;max?:number}){
 return <label>{label}<input type={type} value={value} required={required} maxLength={max} onChange={e=>change(e.target.value)}/></label>;
}
function Panel({title,children}:{title:string;children:ReactNode}){
 return <section className="p1-panel p1-ops-panel"><h2>{title}</h2>{children}</section>;
}

export function WorkDirectory({request,readOnly,suppliersOnly=false,driversOnly=false,profilesOnly=false,presetRows}:Props&{suppliersOnly?:boolean;driversOnly?:boolean;profilesOnly?:boolean;presetRows?:DirectoryContact[]}){
 const [driverFiles,setDriverFiles]=useState<{files:{id:string;record_id:string;name:string}[];fileStorage:boolean}|null>(null);
 const [kind,setKind]=useState<DirectoryKind>(driversOnly?'driver':profilesOnly?'profile':suppliersOnly?'hardware':'dealer'),[query,setQuery]=useState('');
 const [book,setBook]=useState<{rows:DirectoryContact[];actorRole:string;fileStorage?:boolean;supplierFiles?:{id:string;record_id:string;name:string}[];drivers:{id:string;name:string}[]}|null>(null);
 const [draft,setDraft]=useState<(ContactDraft&{id:string;revision:number})|null>(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const load=useWorkResource<NonNullable<typeof book>>(presetRows?null:suppliersOnly||profilesOnly?'suppliers':'directory',request,setBook,setError);
 const manager=!!book&&['director','manager'].includes(book.actorRole);
 const canReadDriverFiles=kind==='driver'&&(manager||book?.actorRole==='accountant');
 const loadDriverFiles=useWorkResource<NonNullable<typeof driverFiles>>(canReadDriverFiles?'driver-files':null,request,setDriverFiles,setError);
 const canManageSupplier=!!book&&supplierKinds.has(kind);
 const canAdd=!presetRows&&!readOnly&&(manager||canManageSupplier||book?.actorRole==='installer'&&['dealer','installer'].includes(kind));
 const rows=presetRows??book?.rows??[];
 const templates:DirectoryContact[]=profilesOnly&&book?profileTemplates.flatMap(([name,ru,en],index)=>{
  const id='3ddd340e-5ac0-4beb-8f75-'+String(index+1).padStart(12,'0');
  const exists=rows.some(row=>row.id===id||row.kind==='profile'&&[row.name,row.companyName??''].some(value=>value.toLowerCase().split(/[^a-zа-яё]+/i).some(word=>word===ru||word===en)));
  return exists?[]:[{...contactDraft('profile'),name,id,revision:0}];
 }):[];
 const filtered=[...rows,...templates].filter(row=>row.kind===kind&&[row.name,row.companyName,row.region,row.city,row.assortment,row.contact,row.phone,row.email].join(' ').toLowerCase().includes(query.trim().toLowerCase()));

 function change(key:keyof ContactDraft,value:string){setDraft(current=>current&&({...current,[key]:value}));}
 async function save(e:FormEvent){
  e.preventDefault();if(!draft||busy)return;setBusy(true);setError('');setNotice('');
  try {await request('directory-save',draft);setDraft(null);setNotice('Карточка сохранена');await load();}
  catch(e){setError((e as Error).message);} finally{setBusy(false);}
 }
 return <Panel title={driversOnly?"Водители и перевозчики":profilesOnly?"Производители алюминиевого профиля":suppliersOnly?"Поставщики":"Контакты по России"}>
  <div className="p1-stage-filters">{Object.entries(directoryKinds).filter(([id])=>!driversOnly&&!profilesOnly&&(!suppliersOnly||supplierKinds.has(id))).map(([id,label])=><button key={id} aria-pressed={kind===id} className={kind===id?'active':''} disabled={busy} onClick={()=>{setKind(id as DirectoryKind);setDraft(null);setError('');setNotice('');}}>{label}</button>)}</div>
  <div className="p1-ops-toolbar"><label className="p1-search"><input aria-label="Поиск по справочнику" placeholder="Компания, регион, город или система" value={query} onChange={e=>setQuery(e.target.value)}/></label>{canAdd&&<button className="p1-primary" onClick={()=>{setError('');setNotice('');setDraft({...contactDraft(kind),id:clientId(),revision:0});}}>{profilesOnly?"Добавить производителя":supplierKinds.has(kind)?"Добавить поставщика":"Добавить контакт"}</button>}</div>
  {error&&<p className="p1-error" role="alert">{error}</p>}{notice&&<p className="p1-success" role="status">{notice}</p>}
  {draft&&<WorkProfileDialog title={kind==='profile'?"Карточка производителя":"Карточка контрагента"} busy={busy} error={error} onClose={()=>setDraft(null)}><form className="p1-form p1-ops-form" onSubmit={save}>
   <fieldset className="p1-profile-block"><legend>Форма работы</legend><label>Статус<select value={draft.legalForm??''} required={kind!=='profile'} onChange={e=>change('legalForm',e.target.value)}><option value="">Выберите форму</option>{legalForms.map(form=><option key={form}>{form}</option>)}</select></label></fieldset>
   <fieldset className="p1-profile-block"><legend>{draft.legalForm==='ООО'?'Организация':'Исполнитель'}</legend>
    <Input label={kind==='profile'?'Бренд / производитель':draft.legalForm==='ООО'?'Название организации':draft.legalForm==='ИП'?'Наименование ИП':'Фамилия, имя, отчество / название'} value={draft.name} change={v=>change('name',v)} required/>
    {kind==='profile'&&<Input label="Полное наименование юрлица" value={draft.companyName??''} change={v=>change('companyName',v)}/>}
    <Input label="ИНН" value={draft.taxId??''} change={v=>change('taxId',v)} max={12}/>
    {(kind==='profile'||draft.legalForm==='ООО')&&<Input label="КПП" value={draft.kpp??''} change={v=>change('kpp',v)} max={9}/>}
    {(kind==='profile'||['ООО','ИП'].includes(draft.legalForm??''))&&<Input label={draft.legalForm==='ИП'?'ОГРНИП':'ОГРН'} value={draft.registrationNumber??''} change={v=>change('registrationNumber',v)} max={15}/>}
    <Input label="Адрес" value={draft.pickupAddress??''} change={v=>change('pickupAddress',v)} max={300}/>
   </fieldset>
   <fieldset className="p1-profile-block"><legend>Контакты</legend>
    <Input label="Контактное лицо" value={draft.contact} change={v=>change('contact',v)} max={160}/>
    <Input label="Телефон" value={draft.phone} change={v=>change('phone',v)} type="tel" max={60}/>
    <Input label="Электронная почта" value={draft.email} change={v=>change('email',v)} type="email"/>
    <Input label="Регион" value={draft.region} change={v=>change('region',v)} required={['dealer','installer'].includes(kind)} max={120}/>
    <Input label="Город" value={draft.city} change={v=>change('city',v)} max={100}/>
    <Input label="Сайт" value={draft.website} change={v=>change('website',v)} type="url" max={240}/>
   </fieldset>
   <fieldset className="p1-profile-block"><legend>Банковские реквизиты</legend>
    <Input label="Банк" value={draft.bank??''} change={v=>change('bank',v)}/>
    <Input label="БИК" value={draft.bik??''} change={v=>change('bik',v)} max={9}/>
    <Input label="Расчётный счёт" value={draft.account??''} change={v=>change('account',v)} max={20}/>
    <Input label="Корреспондентский счёт" value={draft.correspondent??''} change={v=>change('correspondent',v)} max={20}/>
   </fieldset>
   <fieldset className="p1-profile-block"><legend>{kind==='driver'?'Транспорт и работа':'Направление работы'}</legend>
    {kind==='driver'&&<Input label="Машина, госномер, грузоподъёмность" value={draft.vehicle??''} change={v=>change('vehicle',v)} max={120}/>}
    <Input label="Товары, услуги и специализация" value={draft.assortment} change={v=>change('assortment',v)} max={250}/>
    <label>Рабочая заметка<textarea value={draft.note} maxLength={500} onChange={e=>change('note',e.target.value)}/></label>
    {kind==='driver'&&book?.actorRole==='director'&&<label>Сотрудник Telegram<select value={draft.telegramActorId??''} onChange={e=>change('telegramActorId',e.target.value)}><option value="">Без привязки</option>{book.drivers.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>}
   </fieldset>
   <div className="p1-ops-toolbar"><button className="p1-primary" disabled={busy}>Сохранить</button><button type="button" className="p1-secondary" disabled={busy} data-p1-local-back onClick={()=>setDraft(null)}>Закрыть</button></div>
  </form>{profilesOnly&&!readOnly&&draft.email&&<WorkCorporateMail request={request} mode="mail" readOnly={false} recipient={draft.email}/>}</WorkProfileDialog>}
  <div className="p1-ops-grid">{filtered.map(row=><article key={row.id} className="p1-ops-card">
   <h3>{canAdd?<button type="button" className="p1-link" onClick={()=>{setDraft({...row});setError('');setNotice('')}}>{row.name}</button>:row.name}</h3>{row.revision===0&&<small>Карточка для заполнения</small>}{row.companyName&&<p>{row.companyName}</p>}<p>{[row.region,row.city,row.contact].filter(Boolean).join(' · ')}</p>
   {[row.legalForm,row.taxId&&'ИНН '+row.taxId,row.kpp&&'КПП '+row.kpp,row.registrationNumber&&'ОГРН / ОГРНИП '+row.registrationNumber].some(Boolean)&&<p>{[row.legalForm,row.taxId&&'ИНН '+row.taxId,row.kpp&&'КПП '+row.kpp,row.registrationNumber&&'ОГРН / ОГРНИП '+row.registrationNumber].filter(Boolean).join(' · ')}</p>}{row.vehicle&&<p>{row.vehicle}</p>}{row.pickupAddress&&<p>{row.pickupAddress}</p>}{row.assortment&&<p>{row.assortment}</p>}{row.note&&<p>{row.note}</p>}
   {(row.bank||row.account)&&<details><summary>Банковские реквизиты</summary><p>{row.bank}</p><p>БИК {row.bik}</p><p>Р/с {row.account}</p><p>К/с {row.correspondent}</p></details>}
   <div className="p1-ops-links">
    {row.phone&&<a href={'tel:'+row.phone.replace(/[^+\d]/g,'')}>{row.phone}</a>}
    {row.email&&<a href={'mailto:'+row.email+'?subject='+encodeURIComponent('Запрос на поставку · Производство №1')+'&body='+encodeURIComponent('Добрый день!\nПросим уточнить наличие, цену и срок поставки.\n\nАртикул и наименование:\nКоличество:\nНужная дата:\n\nПроизводство №1')}>{['hardware','profile'].includes(kind)?'Подготовить заявку':'Написать'} · {row.email}</a>}
    {row.website&&<a href={row.website} target="_blank" rel="noopener noreferrer">Сайт</a>}
    {(manager||canManageSupplier)&&!readOnly&&<button className="p1-link" onClick={()=>{setDraft(row);setNotice('');setError('');}}>Редактировать</button>}
    {canReadDriverFiles&&driverFiles?.files.filter(f=>f.record_id===row.id).map(f=><button key={f.id} className="p1-link" onClick={async()=>{
     try{const file=await request<Blob>('driver-file/'+f.id),url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError((e as Error).message);}
    }}>{f.name}</button>)}
   </div>
   {book?.supplierFiles?.filter(f=>f.record_id===row.id).map(f=><button type="button" key={f.id} className="p1-link" onClick={async()=>{
    try{const file=await request<Blob>('supplier-file/'+f.id),url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError((e as Error).message);}
   }}>{f.name}</button>)}
   {row.revision>0&&supplierKinds.has(kind)&&canAdd&&<>{book?.fileStorage?<label className="p1-ops-file">Прикрепить файлы до 10 МБ каждый<input type="file" multiple disabled={busy} onChange={async e=>{
    const files=Array.from(e.target.files??[]);e.target.value='';setBusy(true);setError('');setNotice('');
    try{for(const file of files){const body=new FormData();body.set('kind','coating_document');body.set('recordId',row.id);body.set('file',file);await request('supplier-file-upload',body);}setNotice('Файлы сохранены');}
    catch(e){setError((e as Error).message);}finally{try{await load();}catch(e){setError((e as Error).message);}setBusy(false);}
   }}/></label>:<p>Хранилище файлов пока не подключено.</p>}</>}
   {canReadDriverFiles&&!readOnly&&driverFiles?.fileStorage&&<label className="p1-ops-file">Договор, счёт или документ перевозчика<input type="file" disabled={busy} onChange={async e=>{
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    const body=new FormData();body.set('kind','driver_document');body.set('recordId',row.id);body.set('file',file);
    setError('');setBusy(true);try{await request('driver-file-upload',body);await loadDriverFiles();setNotice('Документ сохранён');}catch(e){setError((e as Error).message);}finally{setBusy(false);}
   }}/></label>}
  </article>)}</div>
  {!filtered.length&&<p className="p1-ops-muted">{book?'Здесь пока нет подходящих контактов.':'Загружаем справочник…'}</p>}
 </Panel>;
}

type Balance = Pick<StockMovement,'warehouse'|'sku'|'item'|'unit'|'quantity'>;
type StockData = {rows:StockMovement[];balances:Balance[];files:{id:string;record_id:string;name:string}[];canWrite:boolean;fileStorage:boolean;canReview?:boolean};
const stockDraft=()=>({id:clientId(),direction:'in',date:moscowDay(),warehouse:'Основной · Вешки',sku:'',item:'',unit:'шт.',quantity:'',counterparty:'',document:'',orderId:'',note:''});

export function WorkStock({request,readOnly,orders,workshop=false,objectId,actorId,ownerMode=false}:{ownerMode?:boolean;orders:{id:string;title:string}[];workshop?:boolean;objectId?:string;actorId?:string}&Props){
 const [stock,setStock]=useState<StockData|null>(null),[draft,setDraft]=useState<ReturnType<typeof stockDraft>|null>(null);
 const [mode,setMode]=useState<'movements'|'balances'>('movements'),[query,setQuery]=useState('');
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [selectedFile,setSelectedFile]=useState<File|null>(null);
 const [receipt,setReceipt]=useState<{manual:boolean;contents:string;id:string;orderId:string;note:string;date:string;counterparty:string;document:string}|null>(null);
 const [photos,setPhotos]=useState<{id:string;file:File;uploaded?:boolean}[]>([]);
 const [started,setStarted]=useState(false);
 const [review,setReview]=useState<{id:string;status:'verified'|'clarify';note:string;reviewAt:string}|null>(null);
 const load=useWorkResource<StockData>('stock',request,setStock,setError,20000);
 const canWrite=stock?.canWrite&&!readOnly;
 const search=query.trim().toLowerCase();
 function change(key:keyof ReturnType<typeof stockDraft>,value:string){setDraft(current=>current&&({...current,[key]:value}));}
 async function upload(id:string,file:File,uploadId?:string){
  const body=new FormData();body.set('kind','stock_receipt');body.set('recordId',id);body.set('file',file);
  if(uploadId)body.set('uploadId',uploadId);
  await request('stock-file-upload',body);
 }
 async function scanReceipt(file:File){
  if(busy||!receipt||started)return;
  setBusy(true);setError('');setNotice('');
  try{
   const canvas=document.createElement('canvas');
   await paintPhoto(file,canvas,1800,undefined,true);
   const image=canvas.toDataURL('image/jpeg',0.85);
   canvas.width=canvas.height=0;
   const fields=await request<{counterparty:string;document:string;contents:string}>('receipt-read',{confirm:true,image});
   setReceipt(current=>current?.id===receipt.id?{...current,counterparty:current.counterparty||fields.counterparty,document:current.document||fields.document,contents:current.contents||fields.contents}:current);
   setNotice(Object.values(fields).some(Boolean)?'Проверьте поставщика, номер и количество до сохранения. Заполненные поля сохранены.':'Данные не читаются. Заполните поля вручную.');
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 function startReceipt(manual=false){
  setNotice('');
  setReceipt({manual,contents:'',id:clientId(),orderId:objectId||'',note:'',date:moscowDay(),counterparty:'',document:''});
  setPhotos([]);setStarted(false);setError('');setNotice('');
 }
 function addPhotos(list:FileList|null){
  const files=Array.from(list||[]);
  if(files.some(file=>!file.size||file.size>10*1024*1024)||photos.length+files.length>10){
   setError('Можно прикрепить до 10 файлов, до 10 МБ каждый');return;
  }
  setPhotos([...photos,...files.map(file=>({id:clientId(),file}))]);setError('');
 }
 async function publishReceipt(id:string,fileIds:string[]){
  await request('workshop-receipt-update',{id,action:'publish',fileIds});
 }
 async function saveReceipt(e:FormEvent){
  e.preventDefault();
  if(!receipt||(!receipt.manual&&!photos.length)||busy)return;
  setBusy(true);setError('');setNotice('');
  try{
   if(!started)await request('workshop-receipt-start',receipt);
   if(!receipt.manual){
   setStarted(true);
   const ids=await uploadReceiptPages(photos,photo=>upload(receipt.id,photo.file,photo.id),
    id=>setPhotos(list=>list.map(p=>p.id===id?{...p,uploaded:true}:p)));
   await publishReceipt(receipt.id,ids);
   }
   setReceipt(null);setPhotos([]);setStarted(false);setQuery('');
   await load().catch(()=>setError('Накладная сохранена. Обновите список, чтобы увидеть её.'));
   setNotice('Поступление и накладная сохранены');
  }catch(e){setError((e as Error).message);await load().catch(()=>{});}finally{setBusy(false);}
 }
 async function save(e:FormEvent){
  e.preventDefault();if(!draft||busy)return;setError('');setNotice('');
  if(draft.direction==='document'&&!selectedFile){setError('Выберите фото или файл накладной');return;}
  setBusy(true);
  try{
   await request('stock-save',{...draft,quantity:Number(draft.quantity)});
   setDraft(null);setSelectedFile(null);setMode('movements');setQuery('');
   if(selectedFile){
    try{await upload(draft.id,selectedFile);}
    catch(e){setError('Запись сохранена. Файл не загрузился: '+(e as Error).message+' Прикрепите его к записи.');}
   }
   setNotice('Складская операция сохранена');await load();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function download(id:string,name:string){
  setError('');
  try{
   const blob=await request<Blob>('stock-file/'+encodeURIComponent(id)),url=URL.createObjectURL(blob);
   const link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){setError((e as Error).message);}
 }
 function start(direction:'in'|'document'){setDraft({...stockDraft(),direction});setSelectedFile(null);setError('');setNotice('');}
 const matches=(row:Balance|StockMovement)=>Object.values(row).join(' ').toLowerCase().includes(search);
 const rows=(stock?.rows??[]).filter(row=>(!workshop||row.workshopReceipt)&&(!objectId||row.orderId===objectId));
 return <Panel title={workshop?"Поступления и накладные":"Склад и накладные"}>
  {!workshop&&<div className="p1-stage-filters"><button className={mode==='movements'?'active':''} aria-pressed={mode==='movements'} onClick={()=>setMode('movements')}>Приход и расход</button><button className={mode==='balances'?'active':''} aria-pressed={mode==='balances'} onClick={()=>setMode('balances')}>Остатки</button></div>}
  {ownerMode&&<p className="p1-ops-muted">Накладная сохранится от имени руководителя.</p>}
  {canWrite&&!receipt&&<div className="p1-receipt-actions">
   <button type="button" className="p1-primary p1-add-receipt" disabled={busy} onClick={()=>startReceipt(true)}>＋ Создать накладную</button>
   <button type="button" className="p1-secondary" disabled={busy} onClick={()=>stock?.fileStorage?startReceipt(false):load().catch(e=>setError(e.message))}>{stock?.fileStorage?"Загрузить фото или файл":"Повторить подключение хранилища"}</button>
  </div>}
  {readOnly&&workshop&&<p>Только просмотр. Загрузить накладную можно в рабочем кабинете инженера.</p>}
  {canWrite&&!workshop&&<button className="p1-primary" disabled={busy} onClick={()=>start('in')}>Добавить операцию</button>}
  {error&&<p className="p1-error" role="alert">{error}</p>}{notice&&<p className="p1-success" role="status">{notice}</p>}
  {stock&&!stock.fileStorage&&<p className="p1-ops-muted">Загрузка файлов недоступна. Накладную можно оформить вручную.</p>}
  {receipt&&<form className="p1-form p1-ops-form" onSubmit={saveReceipt}>
   <h3>Новая накладная</h3>
   {objectId&&<p>Объект · {objectId}</p>}
   <label>Дата поступления<input required type="date" value={receipt.date} disabled={started||busy} onChange={e=>setReceipt({...receipt,date:e.target.value})}/></label>
   {!receipt.manual&&<><p>До 10 файлов по 10 МБ. Достаточно фото или файла.</p>
   <label>Сфотографировать накладную<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{addPhotos(e.target.files);e.target.value=''}}/></label>
   <label>Выбрать файл или фото<input type="file" multiple disabled={busy} onChange={e=>{addPhotos(e.target.files);e.target.value=''}}/></label>
   {!started&&photos.length===1&&photos[0].file.type.startsWith('image/')&&<details><summary>Распознать накладную по фото</summary>
   <p>Для распознавания снимок будет передан в OpenAI. Проверьте, что на нём нет закрытых данных. Можно сохранить документ без распознавания.</p>
   <button type="button" className="p1-secondary" disabled={busy} onClick={()=>scanReceipt(photos[0].file)}>Передать фото и заполнить пустые поля</button></details>}
   {photos.length>0&&<ol className="p1-receipt-pages">{photos.map((photo,index)=><li key={photo.id}>
    <strong>{index+1}. {photo.file.name}{photo.uploaded?' · Загружено':''}</strong>
    <div className="p1-ops-toolbar">
     <ReceiptThumbnail file={photo.file}/><FilePreview name={photo.file.name} load={async()=>photo.file} disabled={busy}/>
     {photos.length>1&&<>
      <button type="button" className="p1-secondary" disabled={busy||index===0} aria-label={'Выше · '+photo.file.name} onClick={()=>setPhotos(list=>movePage(list,index,-1))}>↑ Выше</button>
      <button type="button" className="p1-secondary" disabled={busy||index===photos.length-1} aria-label={'Ниже · '+photo.file.name} onClick={()=>setPhotos(list=>movePage(list,index,1))}>↓ Ниже</button>
     </>}
     <button type="button" className="p1-link" disabled={busy} onClick={()=>setPhotos(list=>list.filter(item=>item.id!==photo.id))}>Убрать</button>
    </div>
   </li>)}</ol>}
   </>}
   {!objectId&&<label>Объект<select value={receipt.orderId} disabled={started||busy||!!objectId} onChange={e=>setReceipt({...receipt,orderId:e.target.value})}><option value="">Общий склад</option>{orders.map(order=><option key={order.id} value={order.id}>{order.title}</option>)}</select></label>}
   <label>Поставщик<input required={receipt.manual} value={receipt.counterparty} disabled={started||busy} maxLength={180} onChange={e=>setReceipt({...receipt,counterparty:e.target.value})}/></label>
   <label>Номер накладной<input value={receipt.document} disabled={started||busy} maxLength={100} onChange={e=>setReceipt({...receipt,document:e.target.value})}/></label>
   {<label>Что поступило и в каком количестве<textarea required={receipt.manual} rows={4} maxLength={1200} disabled={busy||started} placeholder="Например, профиль V60 — 12 шт., уплотнитель — 30 м" value={receipt.contents} onChange={e=>setReceipt({...receipt,contents:e.target.value})}/></label>}
   <label>Недостача, повреждения или примечание<textarea value={receipt.note} disabled={started||busy} maxLength={500} onChange={e=>setReceipt({...receipt,note:e.target.value})}/></label>
   {started&&<p>Загружено страниц {photos.filter(p=>p.uploaded).length} из {photos.length}. Черновик сохранён.</p>}
   <div className="p1-ops-toolbar"><button className="p1-primary" disabled={busy||(!receipt.manual&&!photos.length)}>{busy?'Сохраняем…':started?'Продолжить сохранение':'Сохранить накладную'}</button><button type="button" data-p1-local-back className="p1-secondary" disabled={busy} onClick={()=>{setReceipt(null);setPhotos([]);setStarted(false)}}>Закрыть</button></div>
  </form>}
  {draft&&<form className="p1-form p1-ops-form" onSubmit={save}>
   <div className="p1-ops-fields">
    <label>Операция<select value={draft.direction} onChange={e=>{change('direction',e.target.value);setSelectedFile(null);}}><option value="in">Приход</option><option value="out">Расход</option>{stock?.fileStorage&&<option value="document">Только накладная</option>}</select></label>
    <Input label="Дата" value={draft.date} change={v=>change('date',v)} type="date" required/>
    <Input label="Склад" value={draft.warehouse} change={v=>change('warehouse',v)} max={120} required/>
    {draft.direction!=='document'&&<>
    <Input label="Артикул" value={draft.sku} change={v=>change('sku',v)} max={100} required/>
    <Input label="Наименование" value={draft.item} change={v=>change('item',v)} required/>
    <label>Единица измерения<select value={draft.unit} onChange={e=>change('unit',e.target.value)}>{stockUnits.map(unit=><option key={unit}>{unit}</option>)}</select></label>
    <label>Количество<input type="number" min=".001" max="10000000" step=".001" value={draft.quantity} onChange={e=>change('quantity',e.target.value)} required/></label>
    </>}
    <Input label={draft.direction==='out'?'Получатель':'Поставщик'} value={draft.counterparty} change={v=>change('counterparty',v)} required={draft.direction!=='out'}/>
    <Input label="Номер накладной / документа" value={draft.document} change={v=>change('document',v)} max={100} required={draft.direction!=='out'}/>
    <label>Объект<select value={draft.orderId} onChange={e=>change('orderId',e.target.value)}><option value="">Без привязки</option>{orders.map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
   </div>
   {draft.direction!=='out'&&stock?.fileStorage&&<label>Фото или файл накладной<input type="file" onChange={e=>setSelectedFile(e.target.files?.[0]??null)}/></label>}
   <label>Примечание<textarea value={draft.note} maxLength={500} onChange={e=>change('note',e.target.value)}/></label>
   <div className="p1-ops-toolbar"><button className="p1-primary" disabled={busy}>Провести</button><button type="button" className="p1-secondary" disabled={busy} data-p1-local-back onClick={()=>setDraft(null)}>Закрыть</button></div>
  </form>}
  {(!workshop||rows.length>0)&&<label className="p1-search"><input aria-label="Поиск по складу" placeholder={workshop?'Поставщик или номер накладной':'Артикул, товар, склад или накладная'} value={query} onChange={e=>setQuery(e.target.value)}/></label>}
  <div className="p1-ops-grid">{mode==='balances'?(stock?.balances??[]).filter(matches).map(row=><article className="p1-ops-card" key={JSON.stringify([row.warehouse,row.sku,row.unit])}><h3>{row.item}</h3><p>{row.sku} · {row.warehouse}</p><b>{row.quantity} {row.unit}</b></article>):rows.filter(matches).map(row=><article className="p1-ops-card" key={row.id}>
   <small>{row.direction==='in'?'Приход':row.direction==='out'?'Расход':'Накладная'} · {row.date} · {row.warehouse}</small><h3>{row.item}</h3>{row.direction!=='document'&&<p>{row.sku} · <b>{row.quantity} {row.unit}</b></p>}
   <p>{[row.counterparty,row.document,orders.find(o=>o.id===row.orderId)?.title || row.orderId,row.enteredBy].filter(Boolean).join(' · ')}</p>
   {row.note&&<p>{row.note}</p>}
   {row.workshopReceipt?.contents&&<><small>{row.workshopReceipt.fileIds?.length?'Состав поставки':'Внесено вручную · без файла'}</small><p className="p1-preserve-text">{row.workshopReceipt.contents}</p></>}
   {row.workshopReceipt&&<p>{row.workshopReceipt.at?'Поступило в цех':'Черновик поступления'} · {row.workshopReceipt.review?.status==='verified'?'Проверено бухгалтерией':row.workshopReceipt.review?.status==='clarify'?'Нужно уточнение':'Ожидает проверки'}</p>}
   {row.workshopReceipt?.review?.note&&<p>{row.workshopReceipt.review.note} · {row.workshopReceipt.review.by}</p>}
   {stock?.canReview&&!readOnly&&row.workshopReceipt?.at&&review?.id!==row.id&&<button type="button" className="p1-secondary" onClick={()=>setReview({id:row.id,status:'verified',note:'',reviewAt:row.workshopReceipt?.review?.at||''})}>Проверить накладную</button>}
   {review?.id===row.id&&<form className="p1-form" onSubmit={async e=>{
    e.preventDefault();setBusy(true);setError('');
    try{await request('workshop-receipt-update',{...review,action:'review'});setReview(null);await load();}
    catch(e){setError((e as Error).message);await load().catch(()=>{});}finally{setBusy(false);}
   }}><label>Результат<select value={review.status} onChange={e=>setReview({...review,status:e.target.value as 'verified'|'clarify'})}><option value="verified">Проверено</option><option value="clarify">Нужно уточнение</option></select></label>
    <label>Комментарий<textarea maxLength={500} required={review.status==='clarify'} value={review.note} onChange={e=>setReview({...review,note:e.target.value})}/></label>
    <div className="p1-ops-toolbar"><button className="p1-primary" disabled={busy}>Сохранить проверку</button><button type="button" className="p1-secondary" data-p1-local-back disabled={busy} onClick={()=>setReview(null)}>Закрыть</button></div>
   </form>}
   <div className="p1-receipt-pages">{receiptPages(stock?.files??[],row.id,row.workshopReceipt?.fileIds).map((f,index)=><div key={f.id}>
    <strong>{index+1}. {f.name}</strong>
    <div className="p1-ops-links">
     <FilePreview name={f.name} load={()=>request<Blob>('stock-file/'+encodeURIComponent(f.id))}/>
     <button type="button" className="p1-link" aria-label={'Скачать · '+f.name} onClick={()=>download(f.id,f.name)}>Скачать</button>
     <SaveCopy name={f.name} load={()=>request<Blob>('stock-file/'+encodeURIComponent(f.id))}/>
    </div>
   </div>)}</div>
   {row.workshopReceipt&&!row.workshopReceipt.at&&receipt?.id!==row.id&&stock?.files.some(f=>f.record_id===row.id)&&canWrite&&row.workshopReceipt.authorId===actorId&&<button type="button" className="p1-primary" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await publishReceipt(row.id,stock.files.filter(f=>f.record_id===row.id).reverse().map(f=>f.id));await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>Сохранить поступление</button>}
   {row.direction!=='out'&&canWrite&&stock?.fileStorage&&(!row.workshopReceipt||!row.workshopReceipt.at&&row.workshopReceipt.authorId===actorId)&&<label className="p1-ops-file">Прикрепить накладную<input type="file" disabled={busy} onChange={async e=>{
    const file=e.target.files?.[0];e.target.value='';if(!file||busy)return;
    setError('');setNotice('');setBusy(true);try{await upload(row.id,file);await load();setNotice('Накладная прикреплена');}catch(error){setError((error as Error).message);}finally{setBusy(false);}
   }}/></label>}
  </article>)}</div>
  {!receipt&&!(mode==='balances'?stock?.balances:rows)?.some(matches)&&<p className="p1-ops-muted">{stock?workshop&&!query?'Накладных пока нет.':'По этому запросу записей пока нет.':'Загружаем склад…'}</p>}
 </Panel>;
}

function useOperations<T>(request:Request,endpoint:string,enabled=true){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=useWorkResource<T>(enabled?endpoint:null,request,setData,setError);
 async function save(body:unknown){
  if(busy)return false;
  setBusy(true);setError('');
  try {await request(endpoint+'-save',body);await load();return true;}
  catch(e){setError((e as Error).message);return false;}
  finally{setBusy(false);}
 }
 return {data,error,busy,save,reload:load};
}

export function WorkEquipment({request,readOnly}:Props){
 const {data,error,busy,save}=useOperations<{rows:Equipment[]}>(request,'equipment');
 const [selected,setSelected]=useState(''),[adding,setAdding]=useState(false);
 const [name,setName]=useState(''),[model,setModel]=useState(''),[serial,setSerial]=useState(''),[started,setStarted]=useState('');
 const [kind,setKind]=useState<string>(equipmentEvents[0]),[date,setDate]=useState(moscowDay()),[details,setDetails]=useState('');
 const current=data?.rows.find(row=>row.id===selected);
 return <Panel title="Оборудование и обслуживание цеха">
  {error&&<p className="p1-error" role="alert">{error}</p>}
  <div className="p1-ops-toolbar">{!readOnly&&<button className="p1-primary" onClick={()=>setAdding(v=>!v)}>Добавить станок</button>}</div>
  {adding&&<form className="p1-form p1-ops-form" onSubmit={async e=>{e.preventDefault();const id=clientId();if(await save({id,name,model,serial,started})){setSelected(id);setAdding(false);setName('');setModel('');setSerial('');setStarted('');}}}>
   <div className="p1-ops-fields"><Input label="Название" value={name} change={setName} required/><Input label="Модель" value={model} change={setModel}/><Input label="Серийный номер" value={serial} change={setSerial}/><Input label="Дата запуска" value={started} change={setStarted} type="date"/></div>
   <button className="p1-primary" disabled={busy}>Сохранить станок</button>
  </form>}
  <div className="p1-ops-grid">{data?.rows.map(row=><button key={row.id} className="p1-ops-card" onClick={()=>setSelected(row.id)} aria-pressed={selected===row.id}><h3>{row.name}</h3><p>{[row.model,row.serial,row.started].filter(Boolean).join(' · ')}</p></button>)}</div>
  {current&&<section className="p1-ops-form"><button type="button" className="p1-secondary" data-p1-local-back disabled={busy} onClick={()=>setSelected('')}>Назад к заявкам на покраску</button>
   <h3>{current.name} · журнал</h3>
   {!readOnly&&<form className="p1-form" onSubmit={async e=>{e.preventDefault();if(await save({id:clientId(),equipmentId:current.id,kind,date,details}))setDetails('');}}>
    <div className="p1-ops-fields"><label>Операция<select value={kind} onChange={e=>setKind(e.target.value)}>{equipmentEvents.map(v=><option key={v}>{v}</option>)}</select></label><Input label="Дата" value={date} change={setDate} type="date" required/></div>
    <label>Что сделали, марка масла или артикул диска<textarea required maxLength={800} value={details} onChange={e=>setDetails(e.target.value)}/></label>
    <button className="p1-primary" disabled={busy}>Записать в журнал</button>
   </form>}
   {current.events.map(event=><article className="p1-ops-card" key={event.id}><h3>{event.kind} · {event.date}</h3><p>{event.details}</p><small>{event.by}</small></article>)}
  </section>}
 </Panel>;
}

type CoatingData={fileStorage:boolean;files:{id:string;record_id:string;name:string}[];rows:(CoatingOrder&{delivery:string;mail:{id:string;to:string;state:string}[]})[];partners:(DirectoryContact&{telegramLinked:boolean})[]};
const coatingDraft=()=>({orderId:'',profile:'',color:'',quantity:'',deadline:moscowDay(),pickup:''});

type DeliveryJob={batchId?:string;id:string;address:string;cargo:string;receiverName:string;receiverPhone:string;due:string;released:string;tripStatus?:LogisticsTrip['status']};
type LogisticsObjectTask={id:string;title:string;due:string;status:'open'|'in_progress'|'review'|'done'|'cancelled';report:string;description:string;revision:number};
const objectTaskStatus={open:'Поставлено',in_progress:'В работе',review:'На проверке',done:'Выполнено',cancelled:'Отменено'};
type LogisticsData={objectTasks?:LogisticsObjectTask[];deliveries:DeliveryJob[];dispatcher:boolean;canManage:boolean;contacts:Pick<DirectoryContact,'id'|'kind'|'name'|'phone'|'pickupAddress'>[];rows:(Omit<LogisticsTrip,'routeRecipient'>&{delivery:string})[]};
const tripStatus={planned:'Назначен',in_transit:'В пути',delivered:'Доставлен',cancelled:'Отменён'};
const routeDelivery:Record<string,string>={sent:'Telegram принял задание',pending:'В очереди Telegram',retry:'Ожидает повторной отправки',unlinked:'Telegram водителя не привязан',failed:'Ошибка доставки',sending:'Отправляется',unknown:'Доставка не подтверждена',cancelled:'Отправка отменена'};
const tripDraft=()=>({batchId:"",releaseDispatch:false,id:clientId(),kind:'profile',orderId:'',previousId:'',driverId:'',cargo:'',pickup:'',destination:'',deadline:moscowDay(),note:''});
function LogisticsTaskCard({task,readOnly,onReport}:{task:LogisticsObjectTask;readOnly:boolean;onReport:(status:'in_progress'|'review',report:string)=>Promise<void>}){
 const [report,setReport]=useState(task.report),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function update(status:'in_progress'|'review'){
  setBusy(true);setError('');
  try{await onReport(status,report)}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <article className="p1-ops-card">
  <h4>{task.title}</h4>
  <p>{objectTaskStatus[task.status]} · {new Date(task.due).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})}</p>
  <p className="p1-preserve-text">{task.description}</p>
  {error&&<p className="p1-error" role="alert">{error}</p>}
  {!readOnly&&['open','in_progress'].includes(task.status)?<div className="p1-form">
   <label>Отчёт инженеру<textarea value={report} maxLength={8000} onChange={e=>setReport(e.target.value)}/></label>
   <div className="p1-action-row">
    <button className="p1-secondary" disabled={busy} onClick={()=>void update('in_progress')}>{task.status==='open'?'Взять в работу':'Сохранить отчёт'}</button>
    <button className="p1-primary" disabled={busy||!report.trim()} onClick={()=>void update('review')}>Передать отчёт инженеру</button>
   </div>
  </div>:task.report&&<p className="p1-preserve-text">Отчёт · {task.report}</p>}
 </article>;
}
export function WorkLogistics({request,orders,onCoating,onDrivers,readOnly,canUseWithoutOrder}:{request:Request;orders:{id:string;title:string;address?:string}[];onCoating:()=>void;onDrivers:()=>void;readOnly:boolean;canUseWithoutOrder:boolean}){
 const {data,error,busy,save,reload}=useOperations<LogisticsData>(request,'logistics');
 const {data:coating}=useOperations<CoatingData>(request,'coating',!!data?.canManage&&!data.dispatcher);
 const [draft,setDraft]=useState<ReturnType<typeof tripDraft>|null>(null);
 const drivers=data?.contacts.filter(p=>p.kind==='driver')??[];
 const addressed=data?.contacts.filter(p=>p.kind!=='driver'&&p.pickupAddress)??[];
 const canManage=!!data?.canManage&&!readOnly;
 const loadCurrent=useEffectEvent(()=>reload());
 useEffect(()=>{
  if(!data?.canManage)return;
  const refresh=()=>{if(document.visibilityState==='visible')void loadCurrent().catch(()=>{})};
  const timer=window.setInterval(refresh,10000);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[data?.canManage]);
 const title=(id:string)=>orders.find(o=>o.id===id)?.title||id;
 function change(field:keyof ReturnType<typeof tripDraft>,value:string){setDraft(current=>current&&({...current,[field]:value}));}
 function nextTrip(row:LogisticsData['rows'][number]){
  setDraft({...tripDraft(),kind:row.kind==='profile'?'coating_out':row.kind==='coating_out'?'coating_back':'warehouse',orderId:row.orderId,previousId:row.id,driverId:row.driverId,cargo:row.cargo,pickup:row.destination});
 }
 return <Panel title="Логистика">
  {data?.dispatcher&&<section><h3>Поручения от инженеров</h3>
   {!data.objectTasks?.length&&<p>Назначенных поручений пока нет.</p>}
   <div className="p1-ops-grid">{(data.objectTasks??[]).map(task=><LogisticsTaskCard key={task.id+':'+task.revision} task={task} readOnly={readOnly} onReport={async(status,report)=>{
    await request('logistics-object-task-report',{id:task.id,revision:task.revision,status,report});await reload();
   }}/>)}</div>
  </section>}
  {data?.canManage&&!data.dispatcher&&<div className="p1-ops-toolbar">{canManage&&<button className="p1-primary" onClick={()=>setDraft({...tripDraft(),orderId:orders[0]?.id??''})}>Новый рейс</button>}<button className="p1-secondary" onClick={onDrivers}>Водители и перевозчики</button><button className="p1-secondary" onClick={onCoating}>Заявки на покраску</button></div>}
  {error&&<p className="p1-error" role="alert">{error}</p>}
  {!data&&!error&&<p>Загружаем рейсы…</p>}
  {data?.canManage&&<section><h3>Доставка заказов на объекты</h3>{data.deliveries.length===0&&<p>Заказов с доставкой пока нет.</p>}{data.deliveries.map(job=><article className="p1-ops-card" key={job.batchId||job.id}><h4>{job.address}</h4><p>{job.id} · {job.due} · {job.tripStatus?tripStatus[job.tripStatus]:job.released?'Готово к доставке':'Ожидает выпуска из цеха'}</p><p>{job.cargo}</p><p>Встречает {job.receiverName} · <a href={'tel:'+job.receiverPhone.replace(/[^+\d]/g,'')}>{job.receiverPhone}</a></p>{canManage&&job.released&&!job.tripStatus&&<button className="p1-secondary" onClick={()=>setDraft({...tripDraft(),batchId:job.batchId||"",releaseDispatch:true,kind:'site',orderId:job.id,destination:job.address,cargo:job.cargo,note:job.receiverName+' · '+job.receiverPhone,deadline:job.due})}>Назначить водителя</button>}</article>)}</section>}
  {draft&&canManage&&<form className="p1-form p1-ops-form" onSubmit={async e=>{e.preventDefault();if(await save({...draft,action:'create'}))setDraft(null)}}>
   <h3>{draft.previousId?'Следующий рейс':'Новый рейс'}</h3>
   <div className="p1-ops-fields">
    <label>Вид рейса<select disabled={draft.releaseDispatch} value={draft.kind} onChange={e=>change('kind',e.target.value)}>{Object.entries(tripKinds).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <label>Объект<select required={!canUseWithoutOrder} disabled={!!draft.previousId||draft.releaseDispatch} value={draft.orderId} onChange={e=>change('orderId',e.target.value)}><option value="">{canUseWithoutOrder?'Без привязки к объекту':'Выберите объект'}</option>{(draft.releaseDispatch?[{id:draft.orderId,title:draft.destination}]:orders).map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
    <label>Водитель<select required value={draft.driverId} onChange={e=>change('driverId',e.target.value)}><option value="">Выберите водителя</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
    {draft.releaseDispatch?<p>{draft.cargo}</p>:<Input label="Груз и объём" value={draft.cargo} change={v=>change('cargo',v)} required max={300}/>}
    <Input label="Забрать по адресу" value={draft.pickup} change={v=>change('pickup',v)} required max={300}/>
    {draft.releaseDispatch?<p>{draft.destination}</p>:<Input label="Доставить по адресу" value={draft.destination} change={v=>change('destination',v)} required max={300}/>}
    <Input label="Нужно к дате" type="date" value={draft.deadline} change={v=>change('deadline',v)} required/>
   </div>
   {!draft.releaseDispatch&&!!addressed.length&&<label>Подставить адрес забора из справочника<select value="" onChange={e=>{const contact=addressed.find(p=>p.id===e.target.value);if(contact?.pickupAddress)change('pickup',contact.pickupAddress)}}><option value="">Выберите поставщика</option>{addressed.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
   {!draft.releaseDispatch&&!!addressed.length&&<label>Подставить адрес доставки из справочника<select value="" onChange={e=>{const contact=addressed.find(p=>p.id===e.target.value);if(contact?.pickupAddress)change('destination',contact.pickupAddress)}}><option value="">Выберите поставщика или покраску</option>{addressed.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
   {!draft.releaseDispatch&&orders.find(o=>o.id===draft.orderId)?.address&&<button type="button" className="p1-link" onClick={()=>change('destination',orders.find(o=>o.id===draft.orderId)?.address??'')}>Подставить адрес объекта</button>}
   <label>Комментарий водителю<textarea readOnly={draft.releaseDispatch} maxLength={500} value={draft.note} onChange={e=>change('note',e.target.value)}/></label>
   {!drivers.length&&data?.dispatcher&&<p>Руководитель добавляет водителей в справочник.</p>}{!drivers.length&&!data?.dispatcher&&<button type="button" className="p1-link" onClick={onDrivers}>Добавить водителя в справочник</button>}
   <div className="p1-ops-toolbar"><button className="p1-primary" disabled={busy||!drivers.length}>Назначить рейс</button><button type="button" className="p1-secondary" disabled={busy} data-p1-local-back onClick={()=>setDraft(null)}>Закрыть</button></div>
  </form>}
  {data&&!data.rows.length&&!coating?.rows.some(r=>r.driverId)&&<p>Назначенных рейсов пока нет.</p>}
  <div className="p1-ops-grid">{data?.rows.map(row=>{
   const driver=drivers.find(d=>d.id===row.driverId);
   const update=(status:string)=>save({action:'status',id:row.id,revision:row.revision,status});
   return <article key={row.id} className="p1-ops-card"><h3>{tripKinds[row.kind]}</h3>
    <p>{[title(row.orderId),row.deadline,tripStatus[row.status]].filter(Boolean).join(' · ')}</p>
    <p>Груз: {row.cargo}</p><p>Забрать: {row.pickup}</p><p>Доставить: {row.destination}</p>
    {row.note&&<p>{row.note}</p>}{row.previousId&&<p>Связан с предыдущим рейсом</p>}
    {driver&&<p>Водитель: {driver.name}{driver.phone&&<> · <a href={'tel:'+driver.phone.replace(/[^+\d]/g,'')}>{driver.phone}</a></>}</p>}
    {data.canManage&&<p>{routeDelivery[row.delivery]??row.delivery}</p>}
    {!readOnly&&<div className="p1-ops-toolbar">
     {row.status==='planned'&&<button disabled={busy} className="p1-primary" onClick={()=>update('in_transit')}>Груз забран</button>}
     {row.status==='in_transit'&&<button disabled={busy} className="p1-primary" onClick={()=>update('delivered')}>Груз доставлен</button>}
     {canManage&&!data.dispatcher&&row.status!=='cancelled'&&<button className="p1-secondary" onClick={()=>nextTrip(row)}>Следующий рейс</button>}
     {canManage&&['planned','in_transit'].includes(row.status)&&<button disabled={busy} className="p1-link" onClick={()=>update('cancelled')}>Отменить</button>}
    </div>}
   </article>;
  })}</div>
  {coating?.rows.some(r=>r.driverId)&&<section><h3>Перевозки по заявкам на покраску</h3><div className="p1-ops-grid">{coating.rows.filter(r=>r.driverId).map(row=><article className="p1-ops-card" key={row.id}><h4>{title(row.orderId)||row.profile}</h4><p>{row.profile} · {row.quantity}</p><p>Забрать: {row.pickup}</p><p>Доставить: {row.destination}</p><p>{drivers.find(d=>d.id===row.driverId)?.name} · {routeDelivery[row.delivery]??row.delivery}</p>{canManage&&<button className="p1-secondary" onClick={()=>setDraft({...tripDraft(),kind:'coating_back',orderId:row.orderId,previousId:row.id,driverId:row.driverId,cargo:row.profile+' · '+row.quantity,pickup:row.destination})}>Запланировать забор с покраски</button>}</article>)}</div></section>}
 </Panel>;
}
export function WorkCoating({request,readOnly,orders,canUseWithoutOrder,technicalOnly=false}:{technicalOnly?:boolean;orders:{id:string;title:string}[];canUseWithoutOrder:boolean}&Props){
 const [supplierDraft,setSupplierDraft]=useState<(ContactDraft&{id:string;revision:number})|null>(null);
 const [supplierBusy,setSupplierBusy]=useState(false);
 const [fileBusy,setFileBusy]=useState(false);
 const [localError,setLocalError]=useState('');
 const [mailError,setMailError]=useState('');
 const {data,error,busy,save,reload}=useOperations<CoatingData>(request,'coating');
 const [draft,setDraft]=useState<ReturnType<typeof coatingDraft>|null>(null),[include,setInclude]=useState<string[]>([]);
 const [selected,setSelected]=useState(''),[partner,setPartner]=useState(''),[price,setPrice]=useState(''),[ready,setReady]=useState(''),[note,setNote]=useState('');
 const [driver,setDriver]=useState(''),[destination,setDestination]=useState('');
 const suppliers=data?.partners.filter(p=>p.kind==='coating')??[],drivers=data?.partners.filter(p=>p.kind==='driver')??[];
 const current=data?.rows.find(row=>row.id===selected);
 const partnerById=(id:string)=>data?.partners.find(p=>p.id===id);
 const change=(key:keyof ReturnType<typeof coatingDraft>,value:string)=>setDraft(d=>d&&({...d,[key]:value}));
 function choose(row:CoatingOrder){setSelected(row.id);setPartner(row.selected||'');setDriver(row.driverId);setDestination(row.destination);setPrice('');setReady('');setNote('');}
 const requestText=(row:CoatingOrder)=>['Добрый день! Просим сообщить стоимость и ближайшую свободную дату покраски.','Профиль: '+row.profile,'Цвет / RAL: '+row.color,'Объём: '+row.quantity,'Желаемый срок: '+row.deadline,'Производство №1'].join('\n');
 const route=current?.driverId?['Задание на перевозку профиля','Забрать: '+current.pickup,'Доставить: '+current.destination,'Груз: '+current.profile+' · '+current.quantity,'Срок: '+current.deadline].join('\n'):'';
 function supplierField(key:keyof ContactDraft,value:string){setSupplierDraft(row=>row&&({...row,[key]:value}));}
 async function saveSupplier(e:FormEvent){
  e.preventDefault();if(!supplierDraft||supplierBusy)return;
  setSupplierBusy(true);setLocalError('');
  try{await request('directory-save',supplierDraft);setSupplierDraft(null);await reload();}
  catch(e){setLocalError((e as Error).message);}finally{setSupplierBusy(false);}
 }
 function filesFor(recordId:string){
  return <div className="p1-ops-links">
   {data?.files.filter(f=>f.record_id===recordId).map(f=><button type="button" key={f.id} className="p1-link" onClick={async()=>{
    setLocalError('');
    try{const blob=await request<Blob>('coating-file/'+f.id),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    catch(e){setLocalError((e as Error).message);}
   }}>{f.name}</button>)}
   {!readOnly&&data?.fileStorage&&<label className="p1-ops-file">Прикрепить файлы до 10 МБ каждый<input type="file" multiple disabled={fileBusy} onChange={async e=>{
    const files=Array.from(e.target.files??[]);e.target.value='';setLocalError('');setFileBusy(true);
    try{for(const file of files){const body=new FormData();body.set('kind','coating_document');body.set('recordId',recordId);body.set('file',file);await request('coating-file-upload',body);}}
    catch(e){setLocalError((e as Error).message);}
    finally{try{await reload();}catch(e){setLocalError((e as Error).message);}setFileBusy(false);}
   }}/></label>}
   {!readOnly&&data&&!data.fileStorage&&<p>Хранилище файлов пока не подключено.</p>}
  </div>;
 }
 return <Panel title="Покраска и логистика">
  {error&&<p className="p1-error" role="alert">{error}</p>}
  {!readOnly&&<div className="p1-ops-toolbar"><button className="p1-primary" onClick={()=>{setDraft(coatingDraft());setInclude([]);}}>Запросить покраску</button></div>}
  {localError&&<p className="p1-error" role="alert">{localError}</p>}
  {data&&<section className="p1-ops-card">
   <div className="p1-ops-toolbar"><h3>Поставщики покраски ({suppliers.length})</h3>{!readOnly&&<button type="button" className="p1-secondary" disabled={supplierBusy} onClick={()=>{setLocalError('');setSupplierDraft({...contactDraft('coating'),id:clientId(),revision:0});}}>Добавить поставщика</button>}</div>
   {supplierDraft&&<WorkProfileDialog title="Поставщик покраски" busy={supplierBusy} error={localError} onClose={()=>setSupplierDraft(null)}><form className="p1-form p1-ops-form" onSubmit={saveSupplier}>
    <fieldset className="p1-profile-block"><legend>Форма работы</legend><label>Статус<select required value={supplierDraft.legalForm??''} onChange={e=>supplierField('legalForm',e.target.value)}><option value="">Выберите форму</option>{legalForms.map(form=><option key={form}>{form}</option>)}</select></label></fieldset>
    <fieldset className="p1-profile-block"><legend>Организация / исполнитель</legend>
     <Input label="Наименование / ФИО" required value={supplierDraft.name} change={v=>supplierField('name',v)}/>
     <Input label="ИНН" value={supplierDraft.taxId??''} change={v=>supplierField('taxId',v)} max={12}/>
     {supplierDraft.legalForm==='ООО'&&<Input label="КПП" value={supplierDraft.kpp??''} change={v=>supplierField('kpp',v)} max={9}/>}
     {['ИП','ООО'].includes(supplierDraft.legalForm??'')&&<Input label="ОГРН / ОГРНИП" value={supplierDraft.registrationNumber??''} change={v=>supplierField('registrationNumber',v)} max={15}/>}
     <Input label="Адрес" value={supplierDraft.pickupAddress??''} change={v=>supplierField('pickupAddress',v)} max={300}/>
    </fieldset>
    <fieldset className="p1-profile-block"><legend>Контакты</legend>
     <Input label="Контактное лицо" value={supplierDraft.contact} change={v=>supplierField('contact',v)} max={160}/>
     <Input label="Телефон" value={supplierDraft.phone} change={v=>supplierField('phone',v)} type="tel" max={60}/>
     <Input label="Электронная почта" value={supplierDraft.email} change={v=>supplierField('email',v)} type="email"/>
    </fieldset>
    <fieldset className="p1-profile-block"><legend>Банковские реквизиты</legend>
     <Input label="Банк" value={supplierDraft.bank??''} change={v=>supplierField('bank',v)}/>
     <Input label="БИК" value={supplierDraft.bik??''} change={v=>supplierField('bik',v)} max={9}/>
     <Input label="Расчётный счёт" value={supplierDraft.account??''} change={v=>supplierField('account',v)} max={20}/>
     <Input label="Корреспондентский счёт" value={supplierDraft.correspondent??''} change={v=>supplierField('correspondent',v)} max={20}/>
    </fieldset>
    <div className="p1-ops-toolbar"><button className="p1-primary" disabled={supplierBusy}>Сохранить поставщика</button><button type="button" className="p1-link" disabled={supplierBusy} onClick={()=>setSupplierDraft(null)}>Закрыть</button></div>
   </form></WorkProfileDialog>}
   {suppliers.map(p=><details className="p1-ops-card" key={p.id}><summary>{p.name}</summary>
    {p.taxId&&<p>ИНН {p.taxId}</p>}{p.pickupAddress&&<p>{p.pickupAddress}</p>}{p.contact&&<p>{p.contact}</p>}
    <div className="p1-ops-links">{p.phone&&<a href={'tel:'+p.phone.replace(/[^+\d]/g,'')}>{p.phone}</a>}{p.email&&<a href={'mailto:'+p.email}>{p.email}</a>}</div>
    {!readOnly&&<div className="p1-ops-toolbar"><button type="button" className="p1-link" disabled={supplierBusy} onClick={()=>{setLocalError('');setSupplierDraft(p);}}>Редактировать</button><button type="button" className="p1-secondary" onClick={()=>{setDraft(coatingDraft());setInclude([p.id]);}}>Создать запрос этому поставщику</button></div>}
    {filesFor(p.id)}
   </details>)}
  </section>}
  {draft&&<form className="p1-form p1-ops-form" onSubmit={async e=>{e.preventDefault();const id=clientId();if(await save({...draft,id,action:'create',suppliers:include})){setDraft(null);setSelected(id);setPartner('');setDriver('');setDestination('');}}}>
   <div className="p1-ops-fields">
    <label>Объект<select required={!canUseWithoutOrder} value={draft.orderId} onChange={e=>change('orderId',e.target.value)}><option value="">{canUseWithoutOrder?'Без привязки':'Выберите объект'}</option>{orders.map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
    <Input label="Профиль" value={draft.profile} change={v=>change('profile',v)} required max={300}/><Input label="Цвет / RAL" value={draft.color} change={v=>change('color',v)} required/>
    <Input label="Объём и единица измерения" value={draft.quantity} change={v=>change('quantity',v)} required/><Input label="Нужен к дате" value={draft.deadline} change={v=>change('deadline',v)} type="date" required/><Input label="Откуда забрать профиль" value={draft.pickup} change={v=>change('pickup',v)} required max={300}/>
   </div>
   <fieldset><legend>Кому запросить цену</legend>{suppliers.map(p=><label key={p.id} className="p1-ops-option"><input type="checkbox" checked={include.includes(p.id)} onChange={e=>setInclude(rows=>e.target.checked?[...rows,p.id]:rows.filter(id=>id!==p.id))}/>{p.name}</label>)}{!suppliers.length&&<p>Добавьте компании в справочник «Покраска профиля».</p>}</fieldset>
   <div className="p1-ops-toolbar"><button className="p1-primary" disabled={busy||!include.length}>Сохранить запрос</button><button type="button" className="p1-secondary" data-p1-local-back onClick={()=>setDraft(null)}>Закрыть</button></div>
  </form>}
  <div className="p1-ops-grid">{data?.rows.map(row=><button key={row.id} className="p1-ops-card" aria-pressed={selected===row.id} onClick={()=>choose(row)}><h3>{row.profile} · {row.color}</h3><p>{row.deadline} · {row.driverId?'Маршрут подготовлен':'Ответов: '+row.suppliers.filter(s=>technicalOnly?!!s.ready:s.price!==null).length+'/'+row.suppliers.length}</p></button>)}</div>
  {current&&<section className="p1-ops-form">
   <h3>Предложения · {current.profile}</h3>
   {filesFor(current.id)}
   {!readOnly&&current.suppliers.some(s=>partnerById(s.id)?.email)&&<button type="button" className="p1-primary" disabled={busy||!!current.mail.length} onClick={async()=>{
    if(!window.confirm('Поставить в очередь отдельные письма выбранным поставщикам?'))return;
    try{await request('supplier-mail-queue',{id:current.id,revision:current.revision});await reload();}catch(e){setMailError((e as Error).message);}
   }}>Отправить запросы поставщикам</button>}
   {mailError&&<p className="p1-error" role="alert">{mailError}</p>}
   {current.mail.map(item=><p key={item.id}>{item.to} · {({queued:'В очереди',sending:'Отправляется',sent:'Принято почтой',unknown:'Статус не подтверждён',failed:'Ошибка отправки'} as Record<string,string>)[item.state]}</p>)}

   {current.suppliers.some(s=>partnerById(s.id)?.email)&&<a className="p1-secondary" href={'mailto:?bcc='+encodeURIComponent(current.suppliers.map(s=>partnerById(s.id)?.email).filter(Boolean).join(','))+'&subject='+encodeURIComponent('Запрос на покраску профиля')+'&body='+encodeURIComponent(requestText(current))}>Открыть общий запрос в почте</a>}
   <div className="p1-ops-grid">{[...current.suppliers].sort((a,b)=>(a.price??Infinity)-(b.price??Infinity)).map(row=>{const p=partnerById(row.id);return <article className="p1-ops-card" key={row.id}><h3>{p?.name??'Партнёр'}{current.selected===row.id?' · выбран':''}</h3><p>{technicalOnly?(row.ready||'Ожидаем ответ'):row.price===null?'Ожидаем ответ':new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'}).format(row.price)+' · '+row.ready}</p>{row.note&&<p>{row.note}</p>}{p?.email&&<a href={'mailto:'+p.email+'?subject='+encodeURIComponent('Запрос на покраску профиля')+'&body='+encodeURIComponent(requestText(current))}>Открыть письмо с запросом</a>}</article>})}</div>
   {!readOnly&&<><form className="p1-form" onSubmit={async e=>{e.preventDefault();if(technicalOnly)return;if(await save({id:current.id,revision:current.revision,action:'quote',supplierId:partner,price:Number(price),ready,note})){setPrice('');setReady('');setNote('');}}}>
    <div className="p1-ops-fields"><label>Партнёр<select required value={partner} onChange={e=>{const quote=current.suppliers.find(s=>s.id===e.target.value);setPartner(e.target.value);setPrice(quote?.price?.toString()??'');setReady(quote?.ready??'');setNote(quote?.note??'');}}><option value="">Выберите партнёра</option>{current.suppliers.map(s=><option key={s.id} value={s.id}>{partnerById(s.id)?.name}</option>)}</select></label>{!technicalOnly&&<><Input label="Цена, ₽" value={price} change={setPrice} type="number" required/><Input label="Может начать" value={ready} change={setReady} type="date" required/><Input label="Примечание к предложению" value={note} change={setNote} max={300}/></>}</div>
    {!technicalOnly&&<button className="p1-primary" disabled={busy}>Записать ответ</button>}
   </form>
   <form className="p1-form" onSubmit={e=>{e.preventDefault();void save({id:current.id,revision:current.revision,action:'assign',supplierId:partner,driverId:driver,destination});}}>
    <div className="p1-ops-fields"><label>Водитель<select required value={driver} onChange={e=>setDriver(e.target.value)}><option value="">Выберите водителя</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.name}{d.telegramLinked?' · Telegram':' · без Telegram'}</option>)}</select></label><Input label="Адрес покраски" value={destination} change={setDestination} required max={300}/></div>
    <button className="p1-primary" disabled={busy||!current.suppliers.some(s=>s.id===partner&&(technicalOnly?!!s.ready:s.price!==null))}>Назначить перевозку</button>
   </form></>}
   {route&&<article className="p1-ops-card"><h3>Маршрут · {partnerById(current.driverId)?.name}</h3><p className="p1-route-text">{route}</p><p>{({sent:'Telegram принял задание',pending:'В очереди Telegram',retry:'Telegram попросил повторить позже',sending:'Отправляется',failed:'Ошибка отправки',unknown:'Доставка не подтверждена',cancelled:'Отправка отменена',unlinked:'Telegram водителя не привязан'} as Record<string,string>)[current.delivery]}</p>{partnerById(current.driverId)?.phone&&<a href={'tel:'+partnerById(current.driverId)!.phone.replace(/[^+\d]/g,'')}>Позвонить водителю</a>}</article>}
  </section>}
 </Panel>;
}
