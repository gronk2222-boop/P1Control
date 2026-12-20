'use client';
import {useEffectEvent,useEffect,useState,useRef,type FormEvent,type InputHTMLAttributes} from 'react';

import {FilePreview} from './mail-drawings';
import {ObjectOverview,ObjectTabs,Field} from './object-overview';
import type {WorkshopContact} from '../lib/workshop';
import WorkObjectCoordination from './work-object-coordination';
import WorkKnowledge from './work-knowledge';
import {WorkStock} from './work-operations';
import {moscowDay,type ContactChannel} from '../lib/workflow-shared';
import {Camera,Scissors,Truck,Users,Paperclip,Download,FileText,Plus,RefreshCw,Send,Trash2,Upload,Wrench} from 'lucide-react';
import {vidnalFolders,commercialDocument,engineeringKinds,supplyStatuses,type EngineeringFile,type SupplyRequest} from '../lib/engineering-shared';
type TechnicalObject={managerName?:string;engineerName?:string;productionName?:string;installerName?:string;executionStage?:string;readiness?:number;installationMode?:string;assembly?:string;installation?:string;report?:string;id:string;title:string;client?:string;phone?:string;email?:string;telegramContact?:string;maxContact?:string;contactChannel?:ContactChannel;area?:number;quantity?:number;technicalTask?:string;address?:string;system:string;due:string;deliveryMode?:'delivery'|'pickup';deliveryDue?:string;deliveryAddress?:string;receiverName?:string;receiverPhone?:string;revision:number;inExecution:boolean};
type Data={objects:TechnicalObject[];vidnalPending?:{id:string;name:string;subject:string;folder:keyof typeof vidnalFolders}[];files:EngineeringFile[];requests:(SupplyRequest&{delivery:string})[];fileStorage:boolean;notificationsEnabled:boolean};
type Props={renderOrder?:(id:string)=>React.ReactNode;taskCount?:(id:string)=>number;renderTasks?:(id:string)=>React.ReactNode;receiptOwner?:{id:string;request:<T=unknown>(path:string,body?:unknown)=>Promise<T>};uploadAsOwner?:(form:FormData)=>Promise<unknown>;initialCoordinationId?:string;onCrewDirectory?:(orderId:string,create:boolean)=>void;onSchedule?:(section:'Календарь'|'Секретарь')=>void;onWorkshop?:(tab:'contacts'|'timesheet')=>void;readOnly?:boolean;role:string;initialSection?:'requests' | 'drawing' | 'objects';actorId:string;staff:{id:string;name:string;role:string}[];request:<T=unknown>(path:string,body?:unknown)=>Promise<T>;onChange:()=>Promise<void>};
function newId(){const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)}
const blankItem=()=>({name:'',article:'',quantity:'1',unit:'шт.'});
const deliveryLabels:Record<string,string>={sent:'Telegram подтвердил отправку',pending:'В очереди Telegram',retry:'Ожидает повтора после ограничения Telegram',sending:'Отправляется',failed:'Ошибка отправки — проверьте подключение бота',unknown:'Результат отправки не подтверждён; автоматического повтора не будет',cancelled:'Уведомление отменено',not_queued:'Уведомление ещё не отправлено'};
export default function WorkEngineering({taskCount,renderOrder,renderTasks,receiptOwner,uploadAsOwner,role,initialSection='drawing',actorId,staff,request,onChange,onWorkshop,onSchedule,onCrewDirectory,initialCoordinationId='',readOnly=false}:Props){
 const [objectSearch,setObjectSearch]=useState('');
 const [delivery,setDelivery]=useState({receiverName:'',receiverPhone:'',deliveryDue:'',deliveryAddress:''});
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [orderId,setOrderId]=useState(initialCoordinationId),[section,setSection]=useState<keyof typeof engineeringKinds|'overview'|'tasks'|'work'|'history'|'requests'|'knowledge'|'objects'|'receipts'|'delivery'|'coordination'>(initialCoordinationId?'coordination':initialSection),[history,setHistory]=useState(false);
 const [mailFile,setMailFile]=useState(''),[workshopContacts,setWorkshopContacts]=useState<WorkshopContact[]>([]),[mailRecipient,setMailRecipient]=useState('');
 async function prepareWorkshopMail(id:string){
  if(mailFile===id){setMailFile('');return}
  setError('');setMailRecipient('');setBusy(true);
  try{const {contacts}=await request<{contacts:WorkshopContact[]}>('workshop');setWorkshopContacts(contacts.filter(c=>c.active&&c.email));setMailFile(id);}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 const [file,setFile]=useState<File|null>(null),[fileKey,setFileKey]=useState(0),[fileId,setFileId]=useState(()=>newId()),[title,setTitle]=useState('');
 const [editing,setEditing]=useState(false),[requestId,setRequestId]=useState(''),[revision,setRevision]=useState(0),[formOrder,setFormOrder]=useState(''),[neededBy,setNeededBy]=useState(''),[comment,setComment]=useState(''),[items,setItems]=useState([blankItem()]),[decisions,setDecisions]=useState<Record<string,string>>({}),[filter,setFilter]=useState('all'),[focusId,setFocusId]=useState('');
 const entry=initialSection+':'+initialCoordinationId;
 const [lastEntry,setLastEntry]=useState('');
 if(lastEntry!==entry){
  setLastEntry(entry);
  const focus=typeof window==='undefined'?'':new URLSearchParams(window.location.search).get('request')||'';
  setSection(focus?'requests':initialCoordinationId?'coordination':initialSection);
  if(initialCoordinationId)setOrderId(initialCoordinationId);
  setEditing(false);setFocusId(focus);setError('');setNotice('');
 }
 function resetUpload(){setFile(null);setFileKey(v=>v+1);setFileId(newId());setTitle('')}
 function selectOrder(id:string){setOrderId(id);setFocusId('');resetUpload()}
 function selectSection(next:typeof section){setMailFile('');setSection(next);resetUpload();setError('');setNotice('')}
 function chooseFile(value:File|null){setError('');setFile(null);setFileId(newId());if(!value)return;if(value.size>10*1024*1024){setError('Файл больше 10 МБ. Выберите файл меньшего размера.');setFileKey(v=>v+1);return}setFile(value);if(!title.trim())setTitle(value.name.slice(0,120))}
 const orders=data?.objects??[];
 const selected=orders.find(order=>order.id===orderId);
 const searchable=objectSearch.trim().toLowerCase();
 const canRequest=['director','engineer'].includes(role),canWrite=canRequest&&!readOnly,isDirector=role==='director';
 const lastLoad=useRef(0);
 async function load(){
  const sequence=++lastLoad.current;
  const value=await request<Data>('engineering');
  if(sequence===lastLoad.current)setData(value);
  return value;
 }
 const pollEngineering=useEffectEvent(()=>load());
 useEffect(()=>{
  if(role!=='engineer')return;
  const refresh=()=>{
   if(document.visibilityState==='visible')pollEngineering().catch(e=>setError(e.message));
  };
  const timer=window.setInterval(refresh,15000);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[role]);
 const loadCurrent=useEffectEvent(()=>load());
 useEffect(()=>{loadCurrent().catch(e=>setError(e.message));},[]);
 async function mutate(action:string,body:unknown,message:string){setBusy(true);setError('');setNotice('');try{
  if(uploadAsOwner&&action==='engineering-file-upload'&&body instanceof FormData)await uploadAsOwner(body);
  else await request(action,body);
  await load();await onChange();setNotice(message);return true}catch(e){setError((e as Error).message);try{await load()}catch{}return false}finally{setBusy(false)}}
 function openDelivery(object:TechnicalObject){
  setOrderId(object.id);
  setDelivery({deliveryAddress:object.deliveryAddress||object.address||'',receiverName:object.receiverName||object.client||'',receiverPhone:object.receiverPhone||object.phone||'',deliveryDue:object.deliveryDue||object.due||moscowDay()});
  selectSection('delivery');
 }
 function newRequest(){setRequestId(newId());setRevision(0);setFormOrder(orders.some(o=>o.id===orderId&&o.inExecution)?orderId:orders.find(o=>o.inExecution)?.id||'');setNeededBy('');setComment('');setItems([blankItem()]);setEditing(true);setError('');setNotice('');}
 function edit(r:SupplyRequest){setRequestId(r.id);setRevision(r.revision);setFormOrder(r.orderId);setNeededBy(r.neededBy);setComment(r.comment);setItems(r.items.map(i=>({...i,quantity:String(i.quantity)})));setEditing(true);setFocusId('');}
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!orders.some(o=>o.id===formOrder&&o.inExecution)){setError('Выберите доступный объект для заявки.');return}const send=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='send';setBusy(true);setError('');setNotice('');try{
  await request('supply-save',{id:requestId,revision,orderId:formOrder,neededBy,comment,items:items.map(i=>({...i,quantity:Number(i.quantity)}))});
  const current=(await load()).requests.find(r=>r.id===requestId);if(!current)throw new Error('Обновите список заявок');setRevision(current.revision);
  if(send)await request('supply-status',{id:requestId,revision:current.revision,status:'submitted',decision:''});
  await load();await onChange();setEditing(false);setNotice(send?'Заявка передана руководителю в CRM. Статус Telegram показан в карточке.':'Черновик сохранён');
 }catch(e){setError((e as Error).message);try{await load()}catch{}}finally{setBusy(false)}}
 function updateItem(n:number,field:string,value:string){setItems(rows=>rows.map((i,j)=>n===j?{...i,[field]:value}:i));}
 const workspace=initialSection==='objects';
 const documents=workspace&&(section==='drawing'||section==='cutting'||section==='object_attachment');
 const inCard=workspace&&!!selected&&(documents||['overview','tasks','work','history','delivery','coordination','receipts'].includes(section));
 const meaningful=(text?:string)=>text&&/[а-яёa-z0-9]/i.test(text)?text.trim():'';
 const files=(data?.files||[]).filter(f=>{
  if(documents)return f.orderId===selected?.id&&(section==='drawing'?['drawing','specification'].includes(f.kind):section===f.kind);
  return (!orderId||f.orderId===orderId)&&f.kind===section;
 });
 const visibleFiles=history?files:files.filter(f=>!files.some(n=>n.orderId===f.orderId&&n.kind===f.kind&&n.title===f.title&&n.version>f.version&&n.status!=='withdrawn')&&f.status!=='withdrawn');
 const requests=(data?.requests||[]).filter(r=>(!orderId||r.orderId===orderId)&&(filter==='all'||r.status===filter)&&(!focusId||r.id===focusId));
 const objectName=(id:string)=>orders.find(o=>o.id===id)?.title||id;
 const changeStatus=(r:SupplyRequest,status:string)=>mutate('supply-status',{id:r.id,revision:r.revision,status,decision:decisions[r.id]||''},'Статус заявки обновлён');
 return <section className="p1-engineering">
  {!inCard&&<><div className="p1-section-head p1-engineering-heading"><div><h2><Wrench size={23}/>{initialSection==='requests'?'Материалы и закупки':'Инженерное пространство'}</h2><p>{initialSection==='requests'?'Создайте заявку, согласуйте закупку и отметьте получение материалов.':'Чертежи, спецификации и раскрой по объектам.'}</p></div><button className="p1-link" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await load()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}><RefreshCw size={16}/>Обновить</button></div>
  {initialSection==='objects'&&onWorkshop&&<div className="p1-action-row">
   <button className="p1-secondary" onClick={()=>onWorkshop('contacts')}>Контакты цеха</button>
   <button className="p1-secondary" onClick={()=>onWorkshop('timesheet')}>Табель сотрудников</button>
   {onSchedule&&<><button className="p1-secondary" onClick={()=>onSchedule('Календарь')}>Календарь</button>
    <button className="p1-secondary" onClick={()=>onSchedule('Секретарь')}>Секретарь</button></>}
  </div>}
  </>}
  {!inCard&&isDirector&&staff.some(s=>s.role==='engineer')&&<p className="p1-engineering-muted">Инженеры команды: {staff.filter(s=>s.role==='engineer').map(s=>s.name).join(', ')}. Назначение на объект — в карточке объекта → «Работа».</p>}
  {error&&<div className="p1-error" role="alert">{error}</div>}{notice&&<div className="p1-success" role="status">{notice}</div>}
  {data&&section!=='knowledge'&&section!=='requests'&&section!=='objects'&&section!=='receipts'&&!orders.length&&<p className="p1-assignment-note">{role==='engineer'?'После создания объекта здесь появятся его данные.':isDirector?'Создайте объект в разделе «Сделки», чтобы прикреплять документы.':'Сначала руководитель назначает производство в карточке объекта → «Работа». После назначения здесь появятся доступные объекты.'}</p>}
  {!inCard&&!documents&&!['knowledge','objects','receipts','delivery','coordination'].includes(section)&&<label className="p1-engineering-object">Объект<select value={orderId} onChange={e=>selectOrder(e.target.value)}><option value="">Все доступные объекты</option>{orders.map(o=><option key={o.id} value={o.id}>{o.address||o.title} · {o.id}</option>)}</select></label>}
  {!inCard&&<div className="p1-stage-filters">
   {initialSection==='objects'&&<><button className={section==='objects'?'active':''} onClick={()=>{selectOrder('');selectSection('objects')}}>Объект</button><button className={section==='receipts'?'active':''} onClick={()=>{setOrderId('');selectSection('receipts')}}>Поступления в цех</button></>}
   <button className={section==='knowledge'?'active':''} onClick={()=>selectSection('knowledge')}>Каталог профильных систем</button>{Object.entries(engineeringKinds).filter(([key])=>!key.startsWith('expense_')&&!commercialDocument(key)&&!Object.hasOwn(vidnalFolders,key)).filter(([id])=>id!=='contract_appendix'&&id!=='supplier_receipt'&&!workspace).map(([id,label])=><button key={id} className={section===id?'active':''} onClick={()=>selectSection(id as keyof typeof engineeringKinds)}>{label}</button>)}{canRequest&&<button className={section==='requests'?'active':''} onClick={()=>selectSection('requests')}>Заявки на закупку</button>}</div>}
  {!documents&&isDirector&&['drawing','objects'].includes(initialSection)&&!['objects','receipts','delivery','coordination'].includes(section)&&<details className="p1-panel p1-engineering-pad"><summary>VIDNAL · документы поставщика</summary>{isDirector&&!readOnly&&<><button disabled={busy} onClick={async()=>{setBusy(true);setError('');try{const r=await request<{attached:number;pending:number}>('vidnal-sync',{});await load();setNotice('Привязано файлов: '+r.attached+'. На разбор: '+r.pending)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}>Проверить почту сейчас</button>{!!data?.vidnalPending?.length&&<details><summary>Требуют привязки к объекту · {data.vidnalPending.length}</summary>{data.vidnalPending.map(f=><p key={f.id}>{f.name} · {vidnalFolders[f.folder]}<br/>{f.subject}<br/><button disabled={busy} onClick={async()=>{try{const blob=await request<Blob>('vidnal-original/'+f.id);const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=f.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError((e as Error).message)}}}>Скачать оригинал</button>{orderId&&<button disabled={busy} onClick={()=>mutate('vidnal-assign',{id:f.id,orderId},'Файл прикреплён к выбранному объекту')}>Прикрепить к выбранному объекту</button>}</p>)}</details>}</>}<div className="p1-stage-filters">{Object.entries(vidnalFolders).map(([id,label])=><button key={id} className={section===id?'active':''} onClick={()=>selectSection(id as keyof typeof vidnalFolders)}>{label}</button>)}</div></details>}
  {inCard&&selected&&<article className="p1-panel p1-object-sheet">
   <header><button type="button" className="p1-link" data-p1-local-back disabled={busy} onClick={()=>selectSection(section==='overview'?'objects':'overview')}>{section==='overview'?'← К списку объектов':'← К обзору объекта'}</button><small>{selected.id}</small></header>
   <h2>{meaningful(selected.title)||meaningful(selected.client)||'Объект'}</h2>
   {meaningful(selected.title)&&selected.client!==selected.title&&<div className="p1-card-subtitle">{selected.client}</div>}
   <ObjectTabs active={section==='overview'?'Обзор':section==='tasks'?'Задачи':section==='history'?'История':'Работа'} count={taskCount?.(selected.id)??0}
    change={tab=>selectSection(tab==='Обзор'?'overview':tab==='Задачи'?'tasks':tab==='История'?'history':'work')}/>
   {section==='overview'&&<>
    <section className="p1-card-stages"><Field label="Исполнение" value={selected.executionStage||'Подготовка'}/><Field label="Готовность изделий" value={(selected.readiness??0)+'%'}/></section>
    <ObjectOverview order={selected} contacts>
     <Field label="Инженер" value={selected.engineerName||'Не назначен'}/>
     <Field label="Цех" value={selected.productionName||'Не назначен'}/>
     <Field label="Монтаж" value={selected.installationMode==='without'?'Без монтажа':selected.installerName||'Бригада не назначена'}/>
     {selected.deliveryMode&&<Field label="Получение" value={selected.deliveryMode==='pickup'?'Самовывоз':'Доставка'}/>}
     {selected.deliveryMode==='delivery'&&<Field label="Получатель" value={[selected.receiverName,selected.receiverPhone].filter(Boolean).join(' · ')||'Не указан'}/>}
    </ObjectOverview>
   </>}
   {section==='overview'&&renderOrder?.(selected.id)}
   {section==='tasks'&&renderTasks?.(selected.id)}
   {section==='history'&&<section><h3>История рабочих файлов</h3>
    {!(data?.files||[]).some(f=>f.orderId===selected.id)&&<p>Рабочих файлов пока нет.</p>}
    {(data?.files||[]).filter(f=>f.orderId===selected.id).map(f=><div className="p1-work-note" key={f.id}><strong>{f.name} · v{f.version}</strong><p>{new Date(f.createdAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} · {f.status==='withdrawn'?'Удалён':f.status==='released'?'Передан в цех':'Загружен'}</p></div>)}
   </section>}
   {section!=='tasks'&&section!=='history'&&<>
   <nav aria-label="Разделы объекта">{([
    ['drawing','Чертёж и спецификация',FileText],['cutting','Раскрой',Scissors],
    ['receipts','Накладные',Camera],['object_attachment','Файлы и фото',Paperclip],
    ['delivery','Доставка',Truck],['coordination','Логистика и монтаж',Users]
   ] as const).map(([key,label,Icon])=><button type="button" key={key} aria-pressed={section===key} disabled={busy} onClick={()=>key==='delivery'?openDelivery(selected):selectSection(key)}><Icon size={19}/>{label}</button>)}</nav>
   </>}
   {(section==='work'||section==='overview')&&[['Инженерное задание',selected.technicalTask],['Задание цеху',selected.assembly],['Монтажное задание',selected.installation],['Отчёт по монтажу',selected.report]].map(([label,value])=>value?<section className="p1-work-note" key={label}><h3>{label}</h3><p>{value}</p></section>:null)}
  </article>}
  {inCard&&['overview','work','tasks','history'].includes(section)?null:section==='knowledge'?<WorkKnowledge request={request}/>:!data?<p className="p1-engineering-muted">Загружаем рабочие данные…</p>:section==='objects'?<>
   <label className="p1-search"><input aria-label="Найти клиента или объект" placeholder="Клиент, адрес, телефон или номер объекта" value={objectSearch} onChange={e=>setObjectSearch(e.target.value)}/></label>
   <div className="p1-ops-grid">{orders.filter(object=>[object.client,object.title,object.address,object.phone,object.email,object.telegramContact,object.maxContact,object.id].some(value=>value?.toLowerCase().includes(searchable))).map(object=>
    <article className="p1-ops-card" key={object.id}>
     <small>{object.id} · {object.inExecution?'В исполнении':'Подготовка'}</small>
     <h3>{meaningful(object.title)||object.client||object.id}</h3>
     <p>{object.client&&<>Клиент — {object.client}<br/></>}{meaningful(object.address)||'Адрес ещё не указан'}</p>
     {object.phone&&<a href={'tel:'+object.phone.replace(/[^+\d]/g,'')}>{object.phone}</a>}
     <p>{object.system}{object.deliveryMode==='delivery'&&<> · Доставка {object.deliveryDue||object.due}</>}</p>
     <div className="p1-ops-toolbar">
      <button className="p1-primary" onClick={()=>{selectOrder(object.id);selectSection('overview')}}>Открыть объект</button>
      <button className="p1-secondary" onClick={()=>{selectOrder(object.id);selectSection('receipts')}}>Накладные</button>
      <button className="p1-secondary" onClick={()=>openDelivery(object)}>Доставка</button>
      <button className="p1-secondary" onClick={()=>{selectOrder(object.id);selectSection('coordination')}}>Логистика и монтаж</button>
     </div>
    </article>)}</div>
   {!orders.length&&<p>Здесь появятся объекты, которые создаст менеджер или руководитель.</p>}
  </>:section==='receipts'?<WorkStock key={orderId} ownerMode={!!receiptOwner} request={receiptOwner?.request??request} readOnly={readOnly&&!receiptOwner} orders={orders} workshop objectId={orderId||undefined} actorId={receiptOwner?.id??actorId}/>:section==='coordination'&&selected?<WorkObjectCoordination key={selected.id} object={selected} request={request} readOnly={readOnly} onCrewDirectory={onCrewDirectory}/>:section==='delivery'&&selected?
   <form className="p1-panel p1-engineering-pad p1-form" onSubmit={async e=>{
    e.preventDefault();
    if(canWrite)await mutate('engineering-delivery-save',{orderId:selected.id,revision:selected.revision,...delivery},'Доставка привязана к объекту и видна в «Логистике»');
   }}>
    <h3>Доставка · {selected.title}</h3><p>{selected.client} · {selected.address||'Адрес ещё не указан'}</p>
    <Input label="Адрес доставки" required maxLength={400} value={delivery.deliveryAddress} disabled={!canWrite} onChange={v=>setDelivery({...delivery,deliveryAddress:v})}/>
    <Input label="Кто встречает на объекте" required maxLength={100} value={delivery.receiverName} disabled={!canWrite} onChange={e=>setDelivery({...delivery,receiverName:e})}/>
    <Input label="Телефон встречающего" type="tel" required maxLength={40} value={delivery.receiverPhone} disabled={!canWrite} onChange={e=>setDelivery({...delivery,receiverPhone:e})}/>
    <Input label="Желаемая дата доставки" type="date" required value={delivery.deliveryDue} disabled={!canWrite} onChange={e=>setDelivery({...delivery,deliveryDue:e})}/>
    {canWrite&&<button className="p1-primary" disabled={busy}>Сохранить доставку</button>}
   </form>:section==='requests'?<>
   <div className="p1-section-head"><select aria-label="Статус заявок" value={filter} onChange={e=>{setFilter(e.target.value);setFocusId('')}}><option value="all">Все статусы</option>{Object.entries(supplyStatuses).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>{canWrite&&<button className="p1-primary" disabled={busy} onClick={newRequest}><Plus size={17}/>Заявка на материалы</button>}</div>
   {!data.notificationsEnabled&&<p className="p1-file-status">Отправка в Telegram пока выключена. Заявки сохраняются здесь; руководитель может подключить бота в «Команда» → «Уведомления в Telegram».</p>}
   {focusId&&<button className="p1-link" onClick={()=>setFocusId('')}>Показать все заявки</button>}
   {editing&&!orders.some(o=>o.inExecution)&&<div className="p1-panel p1-engineering-pad">
    <h3>Для заявки нужен объект</h3>
    <p className="p1-engineering-muted">{isDirector?'Создайте объект в разделе «Сделки», затем вернитесь к заявке.':'Заявки на закупку доступны после запуска объекта в исполнение.'}</p>
    <button type="button" className="p1-link" data-p1-local-back onClick={()=>setEditing(false)}>Закрыть</button>
   </div>}
   {editing&&orders.some(o=>o.inExecution)&&<form className="p1-panel p1-engineering-pad p1-form" onSubmit={save}><h3>Заявка на закупку</h3><label>Для какого объекта<select value={formOrder} required disabled={revision>0} onChange={e=>setFormOrder(e.target.value)}><option value="">Выберите объект</option>{orders.map(o=><option key={o.id} value={o.id}>{o.address||o.title} · {o.id}</option>)}</select></label><Input label="Нужно к дате" type="date" required value={neededBy} onChange={setNeededBy}/><p className="p1-engineering-muted">Петли, ручки, фурнитура и другие расходники. До 15 позиций в одной заявке.</p>
    {items.map((i,n)=><div className="p1-supply-item" key={n}><b>{n+1}</b><Input label="Наименование" aria-label={'Наименование '+(n+1)} required maxLength={100} value={i.name} onChange={v=>updateItem(n,'name',v)} placeholder="Например, петля дверная"/><Input label="Артикул / марка" aria-label={'Артикул '+(n+1)} maxLength={40} value={i.article} onChange={v=>updateItem(n,'article',v)}/><Input label="Количество" aria-label={'Количество '+(n+1)} type="number" min="0.001" max="1000000" step="0.001" required value={i.quantity} onChange={v=>updateItem(n,'quantity',v)}/><Input label="Единица" aria-label={'Единица '+(n+1)} maxLength={12} required value={i.unit} onChange={v=>updateItem(n,'unit',v)}/><button type="button" className="p1-icon" disabled={busy||items.length===1} aria-label={'Удалить позицию '+(n+1)} onClick={()=>setItems(rows=>rows.filter((_,j)=>j!==n))}><Trash2 size={17}/></button></div>)}
    <button type="button" className="p1-link" disabled={busy||items.length>=15} onClick={()=>setItems(rows=>[...rows,blankItem()])}><Plus size={16}/>Добавить позицию</button><label>Комментарий<textarea rows={3} maxLength={300} value={comment} onChange={e=>setComment(e.target.value)}/></label><div className="p1-engineering-actions"><button className="p1-secondary" disabled={busy} value="draft">Сохранить черновик</button><button className="p1-primary" disabled={busy} value="send"><Send size={17}/>Сохранить и отправить</button><button type="button" className="p1-link" disabled={busy} data-p1-local-back onClick={()=>setEditing(false)}>Закрыть</button></div></form>}
   <div className="p1-supply-list">{requests.map(r=><article className="p1-panel p1-engineering-pad" key={r.id}><div className="p1-engineering-record-head"><h3>Заявка № {r.id.slice(0,8)}</h3><span>{supplyStatuses[r.status]}</span></div><h4>{objectName(r.orderId)}</h4><p className="p1-engineering-muted">{r.authorName} · Нужно к {r.neededBy.split('-').reverse().join('.')}</p><ol className="p1-supply-lines">{r.items.map((i,n)=><li key={n}><span>{i.name}{i.article&&<small>Артикул: {i.article}</small>}</span><b>{i.quantity} {i.unit}</b></li>)}</ol>{r.comment&&<p className="p1-engineering-comment">{r.comment}</p>}{r.decision&&<p className="p1-engineering-comment">Решение: {r.decision}</p>}{r.submittedAt&&<p className="p1-file-status">{deliveryLabels[r.delivery]||r.delivery}</p>}{canWrite&&<div className="p1-engineering-actions">{r.status==='draft'&&<><button className="p1-link" disabled={busy} onClick={()=>edit(r)}>Изменить</button><button className="p1-primary" disabled={busy} onClick={()=>changeStatus(r,'submitted')}><Send size={16}/>Отправить руководителю</button></>}{isDirector&&r.status==='submitted'&&<><button className="p1-primary" disabled={busy} onClick={()=>changeStatus(r,'approved')}>Согласовать</button><button className="p1-link" disabled={busy||!decisions[r.id]?.trim()} onClick={()=>changeStatus(r,'rejected')}>Отклонить</button></>}{isDirector&&r.status==='approved'&&<button className="p1-secondary" disabled={busy} onClick={()=>changeStatus(r,'ordered')}>Отметить заказанным</button>}{isDirector&&r.status==='ordered'&&<button className="p1-secondary" disabled={busy} onClick={()=>changeStatus(r,'received')}>Материалы получены</button>}{(isDirector?['draft','submitted','approved','ordered']:['draft','submitted']).includes(r.status)&&<button className="p1-link" disabled={busy} onClick={()=>changeStatus(r,'cancelled')}>Отменить заявку</button>}</div>}{canWrite&&isDirector&&['submitted','approved','ordered'].includes(r.status)&&<label className="p1-engineering-decision">Комментарий руководителя / причина отказа<input maxLength={300} value={decisions[r.id]||''} onChange={e=>setDecisions({...decisions,[r.id]:e.target.value})}/></label>}</article>)}</div>{!requests.length&&<p className="p1-engineering-muted">Заявок по выбранным условиям нет.</p>}
  </>:<>
   {!documents&&<p className="p1-file-status">{section==='contract_appendix'?'Исходное приложение №1 загружает руководитель или менеджер в карточке объекта. Первоначальные размеры сохраняются отдельно от рабочих чертежей и раскроя.':role==='production'?'Здесь только последние переданные в цех версии.':'Новый файл сохраняется как черновик. Кнопка «Передать в цех» открывает его назначенному производству. Одинаковые тип и название объединяют версии.'}</p>}
   {documents&&uploadAsOwner&&<p>Файлы сохраняются от имени руководителя.</p>}
   {(canWrite||documents&&uploadAsOwner)&&(!documents||selected)&&section!=='contract_appendix'&&<form className="p1-panel p1-engineering-pad p1-form" onSubmit={async e=>{e.preventDefault();if(!orderId||!file)return;const form=new FormData();form.set('id',fileId);form.set('orderId',orderId);form.set('kind',section);form.set('title',title);form.set('file',file);if(await mutate('engineering-file-upload',form,section==='object_attachment'?'Файл доступен в карточке менеджера и инженера':'Файл сохранён как черновик')){resetUpload()}}}><h3><Upload size={18}/>{documents?(section==='object_attachment'?'Загрузить файл или фото':section==='cutting'?'Загрузить раскрой':'Загрузить чертёж и спецификацию'):engineeringKinds[section as keyof typeof engineeringKinds]}</h3>{!documents&&<label>1. Объект для загрузки<select value={orderId} required disabled={busy||!orders.length} onChange={e=>selectOrder(e.target.value)}><option value="">Выберите объект</option>{orders.map(o=><option key={o.id} value={o.id}>{o.address||o.title} · {o.id}</option>)}</select></label>}{!orders.length&&<p className="p1-engineering-muted">Пока нет доступных объектов.</p>}<Input label="Название документа или комплекта" required disabled={busy||!orderId} maxLength={120} value={title} onChange={setTitle} placeholder="Например, дверной блок Д-1"/><div className="p1-engineering-upload-choice"><label>Выбрать документ или фото<input key={fileKey} type="file" disabled={busy||!orderId||!data.fileStorage} onChange={e=>chooseFile(e.target.files?.[0]||null)}/></label>{file?<p role="status">{file.name}<br/><small>{(file.size/1024/1024).toFixed(2)} МБ</small></p>:<p>{orderId?'Файл ещё не выбран. В окне выбора можно открыть папки телефона или подключённое облачное хранилище.':'Сначала выберите объект в пункте 1.'}</p>}</div><small className="p1-engineering-muted">Вложения до 10 МБ. Формат известных файлов проверяется при сохранении.</small><button className="p1-primary" disabled={busy||!orderId||!file||!data.fileStorage}><Upload size={17}/>{busy?'Сохраняю файл…':'Сохранить файл'}</button>{!data.fileStorage&&<p className="p1-error">Хранилище ещё не подключено.</p>}</form>}
   {canWrite&&<label className="p1-engineering-history"><input type="checkbox" checked={history} onChange={e=>setHistory(e.target.checked)}/>Показать все версии и удалённые файлы</label>}
   <div className="p1-engineering-files">{visibleFiles.map(f=><article className="p1-panel p1-engineering-pad" key={f.id}><div className="p1-engineering-record-head"><h3><FileText size={18}/>{documents&&(f.kind==='object_attachment'?'Фото и файлы · ':f.kind==='cutting'?'Раскрой · ':'Чертёж и спецификация · ')}{f.title} · v{f.version}</h3><span>{f.status==='released'?'Передан в цех':f.status==='withdrawn'?'Удалён':'Черновик'}</span></div><p className="p1-engineering-muted">{objectName(f.orderId)}<br/>{f.name} · {(f.size/1024/1024).toFixed(2)} МБ</p><div className="p1-engineering-actions">{f.status!=='withdrawn'&&<FilePreview name={f.name} disabled={busy} load={()=>request<Blob>('engineering-file/'+f.id)}/>}<button className="p1-link" disabled={busy} onClick={async()=>{try{const blob=await request<Blob>('engineering-file/'+f.id),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}catch(e){setError((e as Error).message)}}}><Download size={16}/>Скачать</button>{canWrite&&f.status==='released'&&<button type="button" className="p1-secondary" disabled={busy} aria-expanded={mailFile===f.id} onClick={()=>prepareWorkshopMail(f.id)}>Письмо сотруднику цеха</button>}{canWrite&&f.canChange&&f.kind!=='object_attachment'&&f.kind!=='contract_appendix'&&f.status==='draft'&&orders.some(o=>o.id===f.orderId&&o.inExecution)&&<button className="p1-primary" disabled={busy} onClick={()=>mutate('engineering-file-status',{id:f.id,revision:f.revision,status:'released'},'Документ передан в цех')}>Передать в цех</button>}{canWrite&&f.canChange&&f.kind!=='contract_appendix'&&f.status!=='withdrawn'&&<button className="p1-link" disabled={busy} onClick={()=>mutate('engineering-file-status',{id:f.id,revision:f.revision,status:'withdrawn'},'Файл перемещён в удалённые')}>Удалить</button>}
   {canWrite&&f.canChange&&f.status==='withdrawn'&&['drawing','specification','cutting','object_attachment'].includes(f.kind)&&<button className="p1-secondary" disabled={busy} onClick={()=>mutate('engineering-file-status',{id:f.id,revision:f.revision,status:'draft'},'Файл восстановлен в карточке')}>Восстановить</button>}</div>{mailFile===f.id&&<div className="p1-form">
   {workshopContacts.length?<label>Получатель<select value={mailRecipient} onChange={e=>setMailRecipient(e.target.value)}><option value="">Выберите сотрудника</option>{workshopContacts.map(c=><option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}</select></label>:<p>Добавьте рабочую почту получателя в разделе «Сотрудники цеха».</p>}
   {workshopContacts.filter(c=>c.id===mailRecipient).map(c=><div key={c.id}><p>Скачайте файл кнопкой «Скачать» и прикрепите его в почтовом приложении.</p><a className="p1-secondary" href={'mailto:'+c.email+'?subject='+encodeURIComponent(objectName(f.orderId)+' · '+f.title+' · v'+f.version)+'&body='+encodeURIComponent('Добрый день!\nДокумент по объекту «'+objectName(f.orderId)+'»: '+f.name+' (версия '+f.version+').')}>Открыть черновик письма</a></div>)}
  </div>}</article>)}</div>{!visibleFiles.length&&<p className="p1-engineering-muted">Документов по выбранным условиям пока нет.</p>}
  </>}
  {section!=='knowledge'&&!orders.length&&<p className="p1-file-status">{role==='engineer'?'Для загрузки файлов откройте карточку объекта.':'Руководителю нужно назначить цех на объект в карточке объекта → «Работа».'}</p>}
 </section>;
}
function Input({label,onChange,...props}:{label:string;onChange:(v:string)=>void}&Omit<InputHTMLAttributes<HTMLInputElement>,'onChange'>){return <label>{label}<input {...props} onChange={e=>onChange(e.target.value)}/></label>}
