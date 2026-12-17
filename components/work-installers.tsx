'use client';
import {useEffectEvent,useLayoutEffect,useEffect,useRef,useState} from 'react';

import WorkProfileDialog from './work-profile-dialog';
import {CalendarDays,Car,Check,FileUp,Phone,Plus,RefreshCw,Search,ShieldCheck,Users} from 'lucide-react';
import {contractorKinds,fileKinds,visitDeliveryLabels,type InstallerRow,type InstallationVisit,type InstallerInvoice,type InstallersData} from '../lib/installers-shared';
import {moscowDay} from '../lib/workflow-shared';
type Order={id:string;title:string;address?:string};
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
const profileBlank={email:'',address:'',companyName:'',kpp:'',name:'',phone:'',car:'',legalStatus:'Физлицо',telegramActorId:'',notes:'',taxId:'',ogrnip:'',bankName:'',bik:'',account:'',correspondent:''};
const local=(s:string)=>new Date(Date.parse(s)+3*3600000).toISOString().slice(0,16);
const when=(s:string)=>new Date(s).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
const money=(n:number)=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'}).format(n);
const statusLabels:Record<string,string>={planned:'Ожидает подтверждения',confirmed:'Выезд подтверждён',completed:'Монтаж завершён',cancelled:'Отменён',submitted:'На согласовании',approved:'Согласован',paid:'Оплачен',rejected:'Отклонён'};
export default function WorkInstallers({request,orders:inputOrders,role,onChange,measurementOnly=false,readOnly=false,invoiceRegister=false,initialOrderId='',initialNewProfile=false}:{request:Request;orders:Order[];role:string;onChange:()=>Promise<void>;measurementOnly?:boolean;readOnly?:boolean;invoiceRegister?:boolean;initialOrderId?:string;initialNewProfile?:boolean}){
 const requestRef=useRef(request);useLayoutEffect(()=>{requestRef.current=request;},[request]);
 const [focusedVisit,setFocusedVisit]=useState(()=>typeof window==='undefined'?'':new URLSearchParams(window.location.search).get('visit')||'');
 const [data,setData]=useState<InstallersData|null>(null),[selected,setSelected]=useState(''),[query,setQuery]=useState(''),[section,setSection]=useState('Выезды'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [edit,setEdit]=useState(false),[draft,setDraft]=useState(profileBlank),[profileId,setProfileId]=useState(''),[profileRevision,setProfileRevision]=useState(0);
 const [resultDraft,setResultDraft]=useState<{id:string;revision:number;result:string}|null>(null);
 const [visitForm,setVisitForm]=useState<{kind?:InstallationVisit['kind'];id:string;revision:number;profileId:string;orderId:string;start:string;end:string;address:string;instructions:string;status:string}|null>(null);
 const [invoiceForm,setInvoiceForm]=useState<{id:string;revision:number;profileId:string;orderId:string;number:string;date:string;due:string;amount:string;description:string}|null>(null);
 const [file,setFile]=useState<File|null>(null),[kind,setKind]=useState('passport'),[invoiceId,setInvoiceId]=useState(''),[uploadKey,setUploadKey]=useState(0),[paymentRefs,setPaymentRefs]=useState<Record<string,string>>({});
 async function load(){const value=await requestRef.current<InstallersData>(['director','accountant','deputy'].includes(role)?'installers':'installation-work');setData(value);setSelected(old=>value.profiles.some(p=>p.id===old)?old:value.visits.find(v=>v.id===new URLSearchParams(window.location.search).get('visit'))?.profileId||value.profiles[0]?.id||'');return value}
 const loadCurrent=useEffectEvent(()=>load());
 useEffect(()=>{

  loadCurrent().catch(e=>setError(e.message));
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void loadCurrent().catch(()=>{})},20000);
  return ()=>window.clearInterval(timer);
 },[role]);
 const orders=role==='engineer'?(data?.objects??inputOrders):inputOrders;
 const createProfile=useEffectEvent(()=>editProfile());
 useEffect(()=>{if(initialNewProfile&&!readOnly)createProfile()},[initialNewProfile,readOnly]);
 const contactOnly=!['director','accountant','installer'].includes(role);
 const p=data?.profiles.find(p=>p.id===selected),finance=!readOnly&&!!data?.canFinance,manage=!readOnly&&!!(measurementOnly?data?.canMeasure:data?.canManage),ownInstaller=role==='installer',profiles=(data?.profiles||[]).filter(p=>[p.name,p.phone,p.car,p.legalStatus].join(' ').toLowerCase().includes(query.toLowerCase()));
 const visits=(data?.visits||[]).filter(v=>v.profileId===selected&&(measurementOnly?v.kind==='measurement':true)).sort((a,b)=>Number(b.id===focusedVisit)-Number(a.id===focusedVisit)||Number(['completed','cancelled'].includes(a.status))-Number(['completed','cancelled'].includes(b.status))||a.start.localeCompare(b.start)),invoices=(data?.invoices||[]).filter(i=>i.profileId===selected),files=(data?.files||[]).filter(f=>f.profileId===selected);
 const invoiceOrders=[...orders,...visits.filter(v=>v.status!=='cancelled'&&!orders.some(o=>o.id===v.orderId)).filter((v,i,all)=>all.findIndex(x=>x.orderId===v.orderId)===i).map(v=>({id:v.orderId,title:v.orderId}))];
 function resetMessages(){setError('');setNotice('')}
 function select(id:string){setFocusedVisit('');setResultDraft(null);setSelected(id);setEdit(false);setVisitForm(null);setInvoiceForm(null);setFile(null);setInvoiceId('');resetMessages()}
 const [documents,setDocuments]=useState<Partial<Record<'passport'|'contract',File>>>({});
 function editProfile(profile?:InstallerRow){setDocuments({});setEdit(true);setProfileId(profile?.id||crypto.randomUUID());setProfileRevision(profile?.revision||0);setDraft({...profileBlank,...Object.fromEntries((Object.keys(profileBlank) as (keyof typeof profileBlank)[]).map(key=>[key,String(profile?.[key]??(key==='telegramActorId'&&ownInstaller?data?.actorId:undefined)??profileBlank[key])]))});resetMessages()}
 async function mutate(action:string,body:unknown,message:string){setBusy(true);resetMessages();try{const r=await request<{delivery?:keyof typeof visitDeliveryLabels}>(action,body);await load();await onChange();
   setNotice(action==='visit-save'&&r.delivery?'Выезд сохранён. '+(visitDeliveryLabels[r.delivery]||'')+'.':message);
   return r}catch(e){setError((e as Error).message);try{await load()}catch{}return null}finally{setBusy(false)}}
 async function saveProfile(event:React.FormEvent){
  event.preventDefault();
  if(busy)return;
  setBusy(true);resetMessages();
  let saved=false;
  try{
   const fields=contactOnly?Object.fromEntries(['name','phone','email','car','legalStatus','companyName','notes'].map(k=>[k,draft[k as keyof typeof draft]])):draft;
   await request(contactOnly?'installer-contact-save':'installer-save',{id:profileId,revision:profileRevision,...fields});
   saved=true;setProfileRevision(profileRevision+1);
   for(const kind of ['passport','contract'] as const){
    const file=documents[kind];
    if(!file)continue;
    const body=new FormData();
    body.set('profileId',profileId);body.set('kind',kind);body.set('file',file);
    await request('installer-file-upload',body);
    setDocuments(previous=>({...previous,[kind]:undefined}));
   }
   await load();await onChange();setSelected(profileId);
   if(Object.values(documents).some(Boolean))setSection('Документы');
   setEdit(false);setNotice('Карточка сохранена');
  }catch(e){setError((saved?'Карточка сохранена. ':'')+(e as Error).message)}
  finally{setBusy(false)}
 }
 function newVisit(v?:InstallationVisit){
  if(!p)return;
  const date=moscowDay(new Date(Date.now()+7*86400000)),o=orders.find(o=>o.id===initialOrderId)||orders[0];
  setVisitForm(v?{id:v.id,revision:v.revision,kind:v.kind,profileId:v.profileId,orderId:v.orderId,start:local(v.start),end:local(v.end),address:v.address,instructions:v.instructions,status:v.status==='confirmed'?'planned':v.status}:
   {id:crypto.randomUUID(),revision:0,kind:measurementOnly?'measurement':'installation',profileId:p.id,orderId:o?.id||'',start:date+'T09:00',end:date+'T18:00',address:o?.address||'',instructions:'',status:'planned'});
  resetMessages();
 }
 function newInvoice(i?:InstallerInvoice){if(!p)return;setInvoiceForm(i?{...i,amount:String(i.amount)}:{id:crypto.randomUUID(),revision:0,profileId:p.id,orderId:invoiceOrders[0]?.id||'',number:'',date:moscowDay(),due:moscowDay(new Date(Date.now()+7*86400000)),amount:'',description:''});resetMessages()}
 async function changeVisit(v:InstallationVisit,status:string){return mutate('visit-save',{id:v.id,revision:v.revision,profileId:v.profileId,orderId:v.orderId,start:local(v.start)+':00+03:00',end:local(v.end)+':00+03:00',address:v.address,instructions:v.instructions,kind:v.kind,status},status==='cancelled'?'Выезд отменён. Уведомление подготовлено.':'Статус выезда сохранён')}
 async function download(id:string,name:string,route='installer-file'){setBusy(true);resetMessages();try{const blob=await request<Blob>(route+'/'+id);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 if(invoiceRegister)return <section className="p1-panel p1-installer-pad">
  <h2>Счета монтажных бригад</h2>
  {error&&<p className="p1-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {!data&&!error&&<p>Загружаем счета…</p>}
  {data&&!data.invoices.length&&<p>Счета пока не добавлены.</p>}
  {data?.invoices.map(i=><article className="p1-invoice" key={i.id}>
   <div><b>№ {i.number} · {money(i.amount)}</b><span>{statusLabels[i.status]}</span></div>
   <p>{data.profiles.find(p=>p.id===i.profileId)?.name} · {orders.find(o=>o.id===i.orderId)?.title||i.orderId}</p>
   <p>{i.description} · Оплатить до {i.due}</p>
   {data.files.filter(f=>f.invoiceId===i.id).map(f=><button type="button" className="p1-link" disabled={busy} key={f.id} onClick={()=>download(f.id,f.name)}>{f.name}</button>)}
   {finance&&i.status==='submitted'&&<div className="p1-installer-actions">
    <button className="p1-primary" disabled={busy} onClick={()=>mutate('invoice-status',{id:i.id,revision:i.revision,status:'approved',paymentReference:''},'Счёт согласован')}>Согласовать</button>
    <button className="p1-link" disabled={busy} onClick={()=>mutate('invoice-status',{id:i.id,revision:i.revision,status:'rejected',paymentReference:''},'Счёт отклонён')}>Отклонить</button>
   </div>}
   {finance&&i.status==='approved'&&<form className="p1-form" onSubmit={e=>{e.preventDefault();void mutate('invoice-status',{id:i.id,revision:i.revision,status:'paid',paymentReference:paymentRefs[i.id]},'Оплата записана')}}>
    <label>Номер или основание платежа<input required maxLength={160} value={paymentRefs[i.id]??''} onChange={e=>setPaymentRefs({...paymentRefs,[i.id]:e.target.value})}/></label><button className="p1-secondary" disabled={busy}>Отметить оплату</button>
   </form>}
   {i.paidAt&&<p>Оплата: {when(i.paidAt)} МСК · {i.paymentReference}</p>}
  </article>)}
 </section>;
 return <section className="p1-installers">
 <div className="p1-section-head p1-installer-heading"><div><h2><Users size={22}/>{measurementOnly?'Замерщики и выезды':'Монтажники и бригады'}</h2><p>{measurementOnly?'Назначения, замерные листы и результаты по объектам.':role==='engineer'?'Рабочие контакты бригад и выезды по вашим объектам.':'Карточки исполнителей, выезды, документы и счета.'}</p></div><div className="p1-installer-actions"><button className="p1-secondary" disabled={busy} onClick={()=>load().catch(e=>setError(e.message))} aria-label="Обновить монтажников"><RefreshCw size={17}/></button>{(finance||data?.canEditContacts)&&!readOnly&&<button className="p1-primary" disabled={busy} onClick={()=>editProfile()}><Plus size={17}/>{ownInstaller?'Заполнить мои данные':measurementOnly?'Добавить замерщика':'Добавить исполнителя'}</button>}</div></div>
 {error&&<div className="p1-error" role="alert">{error}</div>}{notice&&<div className="p1-success" role="status"><Check size={17}/>{notice}</div>}
 {!data?<p>Загружаем карточки…</p>:<>
 <div className="p1-installer-layout"><aside className="p1-installer-list"><label className="p1-search"><Search size={17}/><input placeholder="Найти исполнителя" aria-label="Поиск монтажника" value={query} onChange={e=>setQuery(e.target.value)}/></label>{profiles.map(x=><button className={x.id===selected?'active':''} key={x.id} onClick={()=>select(x.id)}><b>{x.name}</b><span>{x.legalStatus}</span><small>{x.car||x.phone}</small></button>)}{!profiles.length&&<p className="p1-installer-muted">{query?'Никого не нашли.':ownInstaller?'Руководитель ещё не связал вашу карточку с Telegram.':finance?'Карточек пока нет. Добавьте первого монтажника.':'Руководитель пока не добавил карточки монтажников.'}</p>}</aside>
 <div className="p1-installer-detail">
 {edit?<WorkProfileDialog title={measurementOnly?"Карточка замерщика":"Карточка исполнителя"} busy={busy} error={error} onClose={()=>setEdit(false)}><h3>{profileRevision?'Изменить карточку':measurementOnly?'Новый замерщик':'Новый исполнитель'}</h3><form className="p1-form" onSubmit={saveProfile}> 
 <fieldset className="p1-profile-block"><legend>Форма работы</legend><label>Исполнитель<select disabled={contactOnly&&profileRevision>0} value={draft.legalStatus} onChange={e=>setDraft({...draft,legalStatus:e.target.value})}>{contractorKinds.map(k=><option key={k}>{k}</option>)}</select></label></fieldset>
 <fieldset className="p1-profile-block"><legend>Личные данные и контакты</legend>
  <Input label="Фамилия, имя, отчество / бригада" value={draft.name} onChange={v=>setDraft({...draft,name:v})} required maxLength={160}/>
  <Input label="Телефон" type="tel" value={draft.phone} onChange={v=>setDraft({...draft,phone:v})} required maxLength={50}/>
  <Input label="Электронная почта" type="email" value={draft.email} onChange={v=>setDraft({...draft,email:v})} maxLength={160}/>
 </fieldset>
 {contactOnly&&<Input label="Название компании или бригады" value={draft.companyName} onChange={v=>setDraft({...draft,companyName:v})} maxLength={180}/>}
 {!contactOnly&&<><fieldset className="p1-profile-block"><legend>Реквизиты исполнителя</legend>
  {['ИП','ООО'].includes(draft.legalStatus)&&<Input label="Наименование ИП / организации" value={draft.companyName} onChange={v=>setDraft({...draft,companyName:v})} maxLength={180}/>}
  <Input label="Адрес" value={draft.address} onChange={v=>setDraft({...draft,address:v})} maxLength={400}/>
  <Input label={draft.legalStatus==='ООО'?'ИНН, 10 цифр':'ИНН, 12 цифр'} value={draft.taxId} onChange={v=>setDraft({...draft,taxId:v})} inputMode="numeric" maxLength={draft.legalStatus==='ООО'?10:12}/>
  {['ИП','ООО'].includes(draft.legalStatus)&&<Input label={draft.legalStatus==='ООО'?'ОГРН, 13 цифр':'ОГРНИП, 15 цифр'} value={draft.ogrnip} onChange={v=>setDraft({...draft,ogrnip:v})} inputMode="numeric" maxLength={draft.legalStatus==='ООО'?13:15}/>}
  {draft.legalStatus==='ООО'&&<Input label="КПП" value={draft.kpp} onChange={v=>setDraft({...draft,kpp:v})} inputMode="numeric" maxLength={9}/>}
 </fieldset>
 <fieldset className="p1-profile-block"><legend>Банковские реквизиты</legend>
  <Input label="Банк" value={draft.bankName} onChange={v=>setDraft({...draft,bankName:v})} maxLength={160}/>
  <Input label="БИК" value={draft.bik} onChange={v=>setDraft({...draft,bik:v})} inputMode="numeric" maxLength={9}/>
  <Input label="Расчётный счёт" value={draft.account} onChange={v=>setDraft({...draft,account:v})} inputMode="numeric" maxLength={20}/>
  <Input label="Корреспондентский счёт" value={draft.correspondent} onChange={v=>setDraft({...draft,correspondent:v})} inputMode="numeric" maxLength={20}/>
 </fieldset></>}
 <fieldset className="p1-profile-block"><legend>Транспорт и рабочие данные</legend>
  <Input label="Автомобиль / госномер" value={draft.car} onChange={v=>setDraft({...draft,car:v})} maxLength={120}/>
  <Input label="Рабочие примечания" value={draft.notes} onChange={v=>setDraft({...draft,notes:v})} maxLength={600}/>
  {!ownInstaller&&!contactOnly&&<label>Сотрудник Telegram<select value={draft.telegramActorId} onChange={e=>setDraft({...draft,telegramActorId:e.target.value})}><option value="">Пока не подключён</option>{data.staff.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
 </fieldset>
 {(finance||ownInstaller)&&!readOnly&&<fieldset className="p1-profile-block"><legend>Документы исполнителя</legend>
 {(['passport','contract'] as const).map(kind=><label key={kind}>{fileKinds[kind]}
 <input key={documents[kind]?'selected':'empty'} type="file" disabled={busy||!data.fileStorage} onChange={e=>{
  const file=e.target.files?.[0];
  if(file&&(file.size===0||file.size>10*1024*1024)){e.target.value='';setError('Выберите непустой файл до 10 МБ');setDocuments(old=>({...old,[kind]:undefined}));return}
  setError('');setDocuments(old=>({...old,[kind]:file}));
 }}/>{documents[kind]?.name}</label>)}
 <small>{data.fileStorage?'До 10 МБ на файл. Документы загрузятся при сохранении карточки.':'Защищённое хранилище ещё не подключено.'}</small>
 </fieldset>}<button className="p1-primary" disabled={busy}>Сохранить карточку</button><button className="p1-link" type="button" disabled={busy} onClick={()=>setEdit(false)}>Отмена</button></form></WorkProfileDialog>:p?<>
 <section className="p1-panel p1-installer-pad"><div className="p1-section-head p1-installer-heading"><div><h2>{p.name}</h2><p>{p.legalStatus}</p></div>{(finance||data?.canEditContacts)&&!readOnly&&<button className="p1-link" disabled={busy} onClick={()=>editProfile(p)}>Изменить</button>}</div><div className="p1-installer-basics"><a href={'tel:'+p.phone.replace(/[^+\d]/g,'')}><Phone size={16}/>{p.phone}</a><span><Car size={17}/>{p.car||'Автомобиль не указан'}</span></div>{p.notes&&<p className="p1-assignment-note">{p.notes}</p>}<p className="p1-installer-muted">{p.telegramConnected?'Связан с подтверждённым сотрудником Telegram.':'Telegram не привязан — автоматические сообщения этому монтажнику недоступны.'}</p>{!data.notificationsEnabled&&<p className="p1-assignment-conflict">Бот ещё не включён для отправки. Руководитель подключает его в разделе «Команда» → «Уведомления в Telegram».</p>}
 {finance&&<details className="p1-installer-requisites"><summary><ShieldCheck size={16}/>Налоговые и банковские реквизиты</summary>{[['ИНН',p.taxId],['ОГРНИП',p.ogrnip],['Банк',p.bankName],['БИК',p.bik],['Расчётный счёт',p.account],['Корр. счёт',p.correspondent]].map(([label,value])=><p key={label}><span>{label}</span><b>{value||'Не указано'}</b></p>)}</details>}
 </section>
 {section!=='Выезды'&&<button type="button" className="p1-secondary" data-p1-local-back disabled={busy} onClick={()=>{setSection('Выезды');setVisitForm(null);setInvoiceForm(null)}}>Назад к выездам</button>}
 <div className="p1-card-tabs">{['Выезды',...((finance||ownInstaller)?['Документы','Счета']:[])].map(t=><button key={t} className={section===t?'active':''} onClick={()=>{setSection(t);setVisitForm(null);setInvoiceForm(null);resetMessages()}}>{t}</button>)}</div>
 {section==='Выезды'&&<section className="p1-panel p1-installer-pad"><div className="p1-section-head p1-installer-heading"><h3><CalendarDays size={19}/>{measurementOnly?'График замеров':'График выездов'}</h3>{manage&&<button className="p1-primary" disabled={busy||!orders.length} onClick={()=>newVisit()}><Plus size={16}/>{measurementOnly?'Назначить замер':'Выезд'}</button>}</div>{!orders.length&&manage&&<p className="p1-installer-muted">Сначала создайте объект в разделе «Сделки».</p>}
 {visitForm&&<form className="p1-form p1-installer-composer" onSubmit={async e=>{e.preventDefault();const r=await mutate('visit-save',{...visitForm,start:visitForm.start+':00+03:00',end:visitForm.end+':00+03:00'},'Выезд сохранён. Назначение и напоминания подготовлены.');if(r)setVisitForm(null)}}><label>Объект<select required value={visitForm.orderId} disabled={visitForm.revision>0} onChange={e=>{const o=orders.find(o=>o.id===e.target.value);setVisitForm({...visitForm,orderId:e.target.value,address:o?.address||''})}}>{orders.map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label><div className="p1-form-pair"><Input label="Начало, МСК" type="datetime-local" value={visitForm.start} onChange={v=>setVisitForm({...visitForm,start:v})} required/><Input label="Окончание, МСК" type="datetime-local" value={visitForm.end} onChange={v=>setVisitForm({...visitForm,end:v})} required/></div><Input label="Адрес монтажа" value={visitForm.address} onChange={v=>setVisitForm({...visitForm,address:v})} required maxLength={400}/><label>Задание и информация для выезда<textarea value={visitForm.instructions} onChange={e=>setVisitForm({...visitForm,instructions:e.target.value})} maxLength={1000} required rows={4}/></label><p className="p1-assignment-note">Дата, время, адрес и задание будут переданы назначенному монтажнику в Telegram. При изменении времени нужно новое подтверждение выезда.</p><button className="p1-primary" disabled={busy}>Сохранить выезд</button><button type="button" className="p1-link" disabled={busy} data-p1-local-back onClick={()=>setVisitForm(null)}>Отмена</button></form>}
 {visits.map(v=><article className={'p1-visit'+(v.id===focusedVisit?' p1-visit-focused':'')} key={v.id}><div><b>{when(v.start)} — {when(v.end)} МСК</b><span>{v.kind==='measurement'?'Замер':'Монтаж'} · {v.status==='completed'?'Завершён':statusLabels[v.status]}</span></div><h4>{orders.find(o=>o.id===v.orderId)?.title||v.orderId}</h4>
 {v.id===focusedVisit&&<p className="p1-assignment-note">Выезд из сообщения Telegram</p>}
 {v.delivery&&<p>{visitDeliveryLabels[v.delivery]}</p>}<p>{v.address}</p><p className="p1-visit-instructions">{v.instructions}</p> {v.kind!=='measurement'&&<div className="p1-form">
  {data.measurementFiles?.filter(f=>f.record_id===v.id).map(f=><button type="button" className="p1-link" key={f.id} onClick={()=>download(f.id,f.name,'measurement-file')}>{f.name}</button>)}
  {!readOnly&&v.status!=='cancelled'&&(ownInstaller||manage||role==='engineer')&&data.measurementStorage&&(['installation_before','installation_after','installation_act'] as const).map(kind=><label key={kind}>{{installation_before:'Фото до работ',installation_after:'Фото после работ',installation_act:'Подписанный акт заказчика'}[kind]}<input type="file" multiple disabled={busy} onChange={async e=>{
   const files=Array.from(e.target.files??[]);e.target.value='';
   for(const file of files){const body=new FormData();body.set('kind',kind);body.set('recordId',v.id);body.set('file',file);if(!await mutate('installation-report-upload?category='+kind,body,'Отчёт сохранён'))break;}
  }}/></label>)}
 </div>}
 {v.kind==='measurement'&&<>
  {v.result&&<p className="p1-visit-instructions"><b>Результат замера</b><br/>{v.result}</p>}
  {data.measurementFiles?.filter(f=>f.record_id===v.id).map(f=><button type="button" className="p1-link" key={f.id} onClick={()=>download(f.id,f.name,'measurement-file')}>{f.name}</button>)}
  {!readOnly&&v.status!=='cancelled'&&(ownInstaller||data.canMeasure)&&<>
   <button type="button" className="p1-link" onClick={()=>setResultDraft({id:v.id,revision:v.resultRevision??0,result:v.result??''})}>{v.result?'Изменить результат':'Записать результат'}</button>
   {data.measurementStorage?<label>Замерный лист или фото<input type="file" disabled={busy} onChange={async e=>{
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    const body=new FormData();body.set('kind','measurement_document');body.set('recordId',v.id);body.set('file',file);
    await mutate('measurement-file-upload',body,'Файл замера сохранён');
   }}/></label>:<p>Хранилище замерных листов пока не подключено.</p>}
  </>}
  {resultDraft?.id===v.id&&<form className="p1-form" onSubmit={async e=>{e.preventDefault();if(await mutate('visit-result',resultDraft,'Результат замера сохранён'))setResultDraft(null)}}>
   <label>Размеры, замечания и условия монтажа<textarea required maxLength={4000} value={resultDraft.result} onChange={e=>setResultDraft({...resultDraft,result:e.target.value})}/></label>
   <button className="p1-primary" disabled={busy}>Сохранить результат</button><button type="button" className="p1-link" data-p1-local-back onClick={()=>setResultDraft(null)}>Закрыть</button>
  </form>}
 </>}{v.confirmedAt&&<small>Подтвердил: {v.confirmedBy?.name||'имя не записано'} · {when(v.confirmedAt)} МСК</small>}<div className="p1-installer-actions">{!readOnly&&ownInstaller&&v.status==='planned'&&<button className="p1-primary" disabled={busy} onClick={()=>mutate('visit-confirm',{id:v.id,revision:v.revision},'Выезд подтверждён')}>Подтвердить выезд</button>}{(manage||!readOnly&&v.kind==='measurement'&&data.canMeasure)&&!['completed','cancelled'].includes(v.status)&&<><button className="p1-secondary" disabled={busy} onClick={()=>newVisit(v)}>Изменить</button><button className="p1-link" disabled={busy} onClick={()=>changeVisit(v,'completed')}>Завершить</button><button className="p1-link" disabled={busy} onClick={()=>changeVisit(v,'cancelled')}>Отменить выезд</button></>}</div></article>)}{!visits.length&&!visitForm&&<p className="p1-installer-muted">Назначенных выездов пока нет.</p>}<p className="p1-file-status">Назначение и изменения отправляются после сохранения. Напоминания за сутки и за 2 часа обрабатываются ежечасно. Для получения сообщений монтажник должен нажать «Старт» у @example_invalid_bot.</p></section>}
 {section==='Документы'&&(finance||ownInstaller)&&<section className="p1-panel p1-installer-pad"><h3><ShieldCheck size={19}/>Защищённые файлы</h3><p className="p1-installer-muted">Вложения до 10 МБ. Для списка бригады с документами выберите «Допуск бригады на объект». Паспорт, реквизиты и подтверждение статуса доступны руководителю и бухгалтеру. Исполнитель видит и загружает свои документы.</p><form className="p1-form" onSubmit={async e=>{e.preventDefault();if(!file)return;const body=new FormData();body.set('profileId',p.id);body.set('kind',kind);body.set('invoiceId',['invoice','receipt','act'].includes(kind)?invoiceId:'');body.set('file',file);const r=await mutate('installer-file-upload',body,'Документ загружен в защищённое хранилище');if(r){setFile(null);setUploadKey(v=>v+1)}}}>
 <label>Вид документа<select value={kind} onChange={e=>setKind(e.target.value)}>{Object.entries(fileKinds).filter(([key])=>finance||!['receipt','crew_admission'].includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>{(['invoice','receipt','act'].includes(kind))&&<label>Счёт исполнителя<select value={invoiceId} required onChange={e=>setInvoiceId(e.target.value)}><option value="">Выберите счёт</option>{invoices.map(i=><option key={i.id} value={i.id}>№ {i.number} · {money(i.amount)}</option>)}</select></label>}<label>Файл<input key={uploadKey} type="file" required onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="p1-primary" disabled={busy||!data.fileStorage||!file}><FileUp size={17}/>Загрузить документ</button>{!data.fileStorage&&<p className="p1-error">Защищённое хранилище ещё не подключено.</p>}</form>
 <div className="p1-installer-file-list">{files.map(f=><div key={f.id}><div><b>{fileKinds[f.kind as keyof typeof fileKinds]}</b><span>{f.name} · {(f.size/1024/1024).toFixed(2)} МБ</span></div><button className="p1-link" disabled={busy} onClick={()=>download(f.id,f.name)}>Скачать</button></div>)}</div></section>}
 {section==='Счета'&&(finance||ownInstaller)&&<section className="p1-panel p1-installer-pad"><div className="p1-section-head p1-installer-heading"><h3>Счета монтажника</h3><button className="p1-primary" disabled={busy||!invoiceOrders.length} onClick={()=>newInvoice()}><Plus size={16}/>Счёт</button></div>{invoiceForm&&<form className="p1-form p1-installer-composer" onSubmit={async e=>{e.preventDefault();const r=await mutate('invoice-save',{...invoiceForm,amount:Number(invoiceForm.amount)},'Счёт сохранён. Его файл можно добавить в разделе «Документы».');if(r)setInvoiceForm(null)}}><label>Объект<select value={invoiceForm.orderId} required onChange={e=>setInvoiceForm({...invoiceForm,orderId:e.target.value})}>{invoiceOrders.map(o=><option value={o.id} key={o.id}>{o.title}</option>)}</select></label><div className="p1-form-pair"><Input label="Номер счёта" value={invoiceForm.number} onChange={v=>setInvoiceForm({...invoiceForm,number:v})} required maxLength={80}/><Input label="Дата счёта" type="date" value={invoiceForm.date} onChange={v=>setInvoiceForm({...invoiceForm,date:v})} required/></div><div className="p1-form-pair"><Input label="Сумма, ₽" type="number" value={invoiceForm.amount} onChange={v=>setInvoiceForm({...invoiceForm,amount:v})} min={0.01} max={100000000} step="0.01" required/><Input label="Оплатить до" type="date" value={invoiceForm.due} onChange={v=>setInvoiceForm({...invoiceForm,due:v})} required/></div><Input label="За какие работы" value={invoiceForm.description} onChange={v=>setInvoiceForm({...invoiceForm,description:v})} maxLength={600} required/><button className="p1-primary" disabled={busy}>Сохранить счёт</button><button type="button" className="p1-link" data-p1-local-back onClick={()=>setInvoiceForm(null)}>Отмена</button></form>}
 {invoices.map(i=><article className="p1-invoice" key={i.id}><div><b>№ {i.number} · {money(i.amount)}</b><span>{statusLabels[i.status]}</span></div><p>{i.description}</p><small>{i.orderId} · Оплатить до {i.due}</small>{i.paidAt&&<p>Оплата: {when(i.paidAt)} МСК · {i.paymentReference}</p>}{i.status==='submitted'&&<button className="p1-link" disabled={busy} onClick={()=>newInvoice(i)}>Изменить счёт</button>}{finance&&i.status==='submitted'&&<div className="p1-installer-actions"><button className="p1-secondary" disabled={busy} onClick={()=>mutate('invoice-status',{id:i.id,revision:i.revision,status:'approved',paymentReference:''},'Счёт согласован')}>Согласовать</button><button className="p1-link" disabled={busy} onClick={()=>mutate('invoice-status',{id:i.id,revision:i.revision,status:'rejected',paymentReference:''},'Счёт отклонён')}>Отклонить</button></div>}{finance&&i.status==='approved'&&<form className="p1-form p1-invoice-payment" onSubmit={e=>{e.preventDefault();mutate('invoice-status',{id:i.id,revision:i.revision,status:'paid',paymentReference:paymentRefs[i.id]||''},'Оплата отмечена')} }><Input label="Номер / основание платежа" value={paymentRefs[i.id]||''} onChange={v=>setPaymentRefs({...paymentRefs,[i.id]:v})} maxLength={160} required/><button className="p1-secondary" disabled={busy}>Отметить оплату</button></form>}</article>)}{!invoices.length&&!invoiceForm&&<p className="p1-installer-muted">Счетов пока нет.</p>}<p className="p1-file-status">CRM ведёт согласование и учёт оплаты. Перевод денег выполняется в банке.</p></section>}
 </>:<div className="p1-empty"><Users size={28}/><h3>Выберите монтажника</h3>{(finance||data?.canEditContacts)&&!readOnly&&<button className="p1-primary" onClick={()=>editProfile()}>Добавить карточку</button>}</div>}
 </div></div></>}
 </section>;
}
function Input({label,onChange,...props}:{label:string;onChange:(v:string)=>void}&Omit<React.InputHTMLAttributes<HTMLInputElement>,'onChange'>){return <label>{label}<input {...props} onChange={e=>onChange(e.target.value)}/></label>}
