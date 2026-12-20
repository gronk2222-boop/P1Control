'use client';
import {useEffectEvent,useLayoutEffect,useEffect,useRef,useState,type ReactNode} from 'react';

import WorkClientConversation from './work-client-conversation';
import CardDraft from './card-draft';
import {draftStore} from '../lib/work-resilience';
import Assist from './p1-assist';
import MailDrawings from './mail-drawings';
import {clientId} from '../lib/client-id';
import {createPortal} from 'react-dom';
import {Phone,Plus,Search,X,ArrowRight,Clock3,History} from 'lucide-react';
import {inquirySalesStage,inquiryStatuses,inquiryMatches,phoneKey,needsCallback,matchesCallbackPeriod,type CallbackPeriod,type InquiryRow} from '../lib/inquiries-shared';
import {moscowDay} from '../lib/workflow-shared';
const when=(s:string)=>new Date(s).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
const localTime=(s:string)=>s?new Date(Date.parse(s)+3*3600000).toISOString().slice(0,16):'';
const initial={client:'',phone:'',source:'Телефон',subject:'',status:'Новое',callback:'',note:''};
type Props={onPartnerDemo?:(row:InquiryRow)=>void;hideConversation?:boolean;draftScope:string;slot:HTMLElement|null;manager:string;request:<T=unknown>(path:string,body?:unknown)=>Promise<T>;callbackSignal?:{period:CallbackPeriod;request:number};openSignal?:{id:string;nonce:number}|null;rows:InquiryRow[];orders:{id:string;phone?:string}[];visible:boolean;createSignal:number;busy:boolean;error:string;act:(action:string,body:unknown,message:string)=>Promise<unknown>;onOpenOrder:(id:string)=>void;onClear:()=>void;onModalChange:(value:boolean)=>void};
export default function WorkInquiries({onPartnerDemo,hideConversation,draftScope,slot,manager,request,callbackSignal,openSignal,rows,orders,visible,createSignal,busy,error,act,onOpenOrder,onModalChange,onClear}:Props){
 async function downloadMail(id:string,n:string,name:string){
  try{const file=await request<Blob>('sales-mail-file/'+id+'/'+n);const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
  catch{alert('Не удалось загрузить файл. Проверьте доступ к заявке.')}
 }
 const [query,setQuery]=useState(''),[status,setStatus]=useState('Все'),[period,setPeriod]=useState<CallbackPeriod>('Все'),[editing,setEditing]=useState<InquiryRow|'new'|null>(null),[form,setForm]=useState(initial),[id,setId]=useState(''),[converting,setConverting]=useState(false),[deal,setDeal]=useState({title:'',address:'',system:'',quantity:'1',area:'0',due:''});
 const [lastSignal,setLastSignal]=useState<typeof callbackSignal>();
 if(callbackSignal!==lastSignal){setLastSignal(callbackSignal);if(callbackSignal){setPeriod(callbackSignal.period);setStatus('Все');setQuery('')}};
 const active=!!editing;
 useEffect(()=>{onModalChange(active);return()=>onModalChange(false)},[active,onModalChange]);
 const startInquiry=useEffectEvent(()=>newInquiry());
 useEffect(()=>{if(createSignal)startInquiry()},[createSignal]);
 const openFromSignal=useEffectEvent(()=>{if(openSignal){const row=rows.find(i=>i.id===openSignal.id);if(row)open(row)}});
 useEffect(()=>{openFromSignal()},[openSignal]);
 function newInquiry(){
  const saved=draftStore(draftScope,'inquiry',initial).read();
  onClear();setEditing('new');setId(saved?.id??clientId());setForm(saved?.form??initial);setConverting(false)
 }
 function open(i:InquiryRow){onClear();setEditing(i);setForm({client:i.client,phone:i.phone,source:i.source,subject:i.subject,status:i.status,callback:localTime(i.callback),note:''});setConverting(false)}
 const now=new Date();
 const today=rows.filter(i=>matchesCallbackPeriod(i,'На сегодня',now));
 const overdue=rows.filter(i=>matchesCallbackPeriod(i,'Просроченные',now));
 const unscheduled=rows.filter(i=>matchesCallbackPeriod(i,'Без срока',now));
 const list=rows.filter(i=>inquiryMatches(i,query)&&(status==='Все'||i.status===status)&&matchesCallbackPeriod(i,period,now)).sort((a,b)=>{
  const ad=a.callback&&!a.orderId?a.callback:'9999',bd=b.callback&&!b.orderId?b.callback:'9999';
  return ad.localeCompare(bd)||b.updatedAt.localeCompare(a.updatedAt);
 });
 const selected=editing&&editing!=='new'?editing:null,latest=selected?rows.find(i=>i.id===selected.id):undefined,conflict=!!selected&&latest?.revision!==selected.revision;
 const samePhone=form.phone.replace(/\D/g,'').length>=7?rows.filter(i=>i.id!==selected?.id&&phoneKey(i.phone)===phoneKey(form.phone)):[];
 const sameOrders=form.phone.replace(/\D/g,'').length>=7?orders.filter(o=>o.phone&&phoneKey(o.phone)===phoneKey(form.phone)):[];
 const dirty=!!selected&&(form.note.trim()!==''||form.client!==selected.client||form.phone!==selected.phone||form.source!==selected.source||form.subject!==selected.subject||form.status!==selected.status||form.callback!==localTime(selected.callback));
 function convert(){if(!selected)return;setConverting(true);setDeal({title:selected.subject.slice(0,160),address:'',system:'',quantity:'1',area:'0',due:moscowDay(new Date(Date.now()+14*86400000))})}
 const close=()=>{if(!busy)setEditing(null)};
 return <>
 {visible&&slot&&createPortal(<section className="p1-inquiries">
 <Assist rows={rows}/>
 <div className="p1-inquiry-summary"><button className={period==='На сегодня'?'active':''} onClick={()=>{setPeriod('На сегодня');setStatus('Все')}}><Clock3 size={20}/><span>Перезвонить сегодня<b>{today.length}</b></span></button><button className={period==='Просроченные'?'active':''} onClick={()=>{setPeriod('Просроченные');setStatus('Все')}}><Phone size={20}/><span>Срок перезвона прошёл<b className={overdue.length?'late':''}>{overdue.length}</b></span></button><button className={period==='Без срока'?'active':''} onClick={()=>{setPeriod('Без срока');setStatus('Все')}}><Phone size={20}/><span>Без следующего контакта<b>{unscheduled.length}</b></span></button></div>
 <div className="p1-section-head p1-inquiry-head"><div><h2>Реестр обращений <span>{rows.length}</span></h2><p>Первый звонок, договорённости и следующий контакт.</p></div><button className="p1-primary" disabled={busy} onClick={newInquiry}><Plus size={17}/>Записать звонок</button></div>
 <div className="p1-filters"><label className="p1-search"><Search size={18}/><input aria-label="Поиск обращений" placeholder="Телефон, клиент, запрос или реклама" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Статус обращения" value={status} onChange={e=>setStatus(e.target.value)}><option>Все</option>{inquiryStatuses.map(s=><option key={s}>{s}</option>)}</select><select aria-label="Срок перезвона" value={period} onChange={e=>setPeriod(e.target.value as CallbackPeriod)}><option>Все</option><option>На сегодня</option><option>Просроченные</option><option>Без срока</option></select></div>
 {list.length?<div className="p1-inquiry-grid">{list.map(i=><article className="p1-inquiry-card" key={i.id}><button className="p1-inquiry-open" onClick={()=>open(i)}><div className="p1-order-top"><span>{i.orderId?i.status:inquirySalesStage(i)}</span><span>{i.managerName}</span></div><h3>{i.client}</h3><p>{i.subject}</p><small>{i.source}</small>{i.callback&&!i.orderId&&i.status!=='Отказ'&&i.status!=='В сделке'&&<div className={'p1-next-task '+(Date.parse(i.callback)<Date.now()?'late':'')}><Clock3 size={15}/>Перезвонить: {when(i.callback)}</div>}</button><div className="p1-inquiry-foot"><a href={'tel:'+i.phone.replace(/[^+\d]/g,'')}><Phone size={15}/>{i.phone}</a><button className="p1-link" onClick={()=>i.orderId?onOpenOrder(i.orderId):open(i)}>{i.orderId?'Сделка':'Результат звонка'}<ArrowRight size={15}/></button></div></article>)}</div>:<div className="p1-empty"><Phone size={28}/><h3>{rows.length?'Обращений по этим условиям нет':'Запишите первое обращение'}</h3><p>{rows.length?'Измените поиск или фильтры.':'Достаточно телефона, имени и краткого запроса. Объект можно создать позже.'}</p></div>}
 <p className="p1-file-status">Время указано по Москве. Перезвоны отображаются в CRM; напоминания в Telegram подключаются руководителем в разделе «Команда». «Записать звонок» сохраняет заметку о разговоре.</p>
 </section>,slot)}
 {editing&&<InquiryModal title={converting?'Перевести в сделку':selected?'Обращение · '+selected.client:'Новый клиент · обращение'} busy={busy} onClose={close} chat={selected&&!converting&&!hideConversation?<WorkClientConversation key={selected.id} request={request} kind="inquiry" id={selected.id}/>:undefined}>
 {error&&<div className="p1-error" role="alert">{error}</div>}
 {editing==='new'&&<CardDraft scope={draftScope} kind="inquiry" id={id} form={form} disabled={busy} reset={newInquiry}/>}
 {conflict&&<div className="p1-assignment-conflict" role="alert">Обращение изменилось. Загрузите актуальную карточку перед сохранением.<button className="p1-link" disabled={busy} onClick={()=>latest&&open(latest)}>Загрузить актуальные данные</button></div>}
 {selected&&!converting&&<p className="p1-assignment-note">{selected.phone ? selected.phone+' · ' : ''}{selected.source} · Менеджер — {selected.managerName}<br/>{selected.subject}{!selected.orderId&&<><br/>Этап продаж · {inquirySalesStage(selected)}{selected.stageTask?.assigneeName?' · Ответственный: '+selected.stageTask.assigneeName:''}</>}</p>}
 {selected&&!converting&&!selected.orderId&&selected.status==='Новое'&&selected.managerId&&(
 selected.takenAt&&selected.takenBy===selected.managerId?<p className="p1-assignment-note">В работе · {selected.managerName} · {when(selected.takenAt)}</p>:
 manager===selected.managerId?<button type="button" className="p1-primary p1-wide" disabled={busy||conflict||dirty} onClick={async()=>{if(await act('inquiry-take',{id:selected.id,revision:selected.revision},'Заявка взята в работу'))setEditing(null)}}>Взять в работу</button>:<p className="p1-assignment-note">Ожидает подтверждения менеджера</p>)}
 {selected&&!converting&&onPartnerDemo&&<button type="button" className="p1-secondary" disabled={busy} onClick={()=>{setEditing(null);onPartnerDemo(selected)}}>Открыть в Демо ERP</button>}
 {selected&&!converting&&<MailDrawings key={selected.id} row={selected} request={request} download={downloadMail}/>}
 {converting&&selected?<form className="p1-form" onSubmit={async e=>{e.preventDefault();const r=await act('inquiry-convert',{id:selected.id,revision:selected.revision,...deal,quantity:Number(deal.quantity),area:Number(deal.area)},'Обращение переведено в сделку. Задача менеджеру создана.');if(r&&typeof r==="object"&&"id" in r&&typeof r.id==="string"){setEditing(null);onOpenOrder(r.id)}}}>
 <p className="p1-assignment-note">{selected.client} · {selected.phone}<br/>Источник: {selected.source}. Менеджер: {selected.managerName}. История разговоров останется в реестре.</p>
 <Input label="Название объекта" value={deal.title} onChange={v=>setDeal({...deal,title:v})} maxLength={160} required/><Input label="Адрес объекта" value={deal.address} onChange={v=>setDeal({...deal,address:v})} maxLength={400} required/><Input label="Система / конструкции" value={deal.system} onChange={v=>setDeal({...deal,system:v})} maxLength={160} required/>
 <div className="p1-form-pair"><Input label="Количество изделий" type="number" min={1} max={10000} value={deal.quantity} onChange={v=>setDeal({...deal,quantity:v})} required/><Input label="Площадь, м²" type="number" min={0} max={100000} step="0.01" value={deal.area} onChange={v=>setDeal({...deal,area:v})} required/></div><Input label="Плановый срок объекта" type="date" value={deal.due} onChange={v=>setDeal({...deal,due:v})} required/>
 <button className="p1-primary p1-wide" disabled={busy||conflict}>Создать сделку<ArrowRight size={17}/></button><button className="p1-link" type="button" disabled={busy} onClick={()=>setConverting(false)}>Вернуться к обращению</button>
 </form>:<>
 {selected?.orderId?<div className="p1-assignment-note">Обращение переведено в сделку.<button className="p1-link" onClick={()=>{setEditing(null);onOpenOrder(selected.orderId!)}}>Открыть {selected.orderId}<ArrowRight size={15}/></button></div>:<form className="p1-form" onSubmit={async e=>{e.preventDefault();const payload={...form,callback:form.callback?form.callback+':00+03:00':'',id:selected?.id||id,...(selected?{revision:selected.revision}:{})};const r=await act(selected?'inquiry-update':'inquiry-create',payload,selected?'Результат разговора сохранён':'Обращение сохранено');if(r){if(!selected)draftStore(draftScope,'inquiry',initial).remove();setEditing(null)}}}>
 <Input label="Телефон клиента" type="tel" value={form.phone} onChange={v=>setForm({...form,phone:v})} required={selected?.createdBy!=='telegram-secretary'&&selected?.createdBy!=='sales-mail'&&selected?.createdBy!=='social-inbox'} maxLength={50} placeholder="+7 (___) ___-__-__"/>
 {(samePhone.length>0||sameOrders.length>0)&&<p className="p1-assignment-note">Этот телефон уже встречается: обращений — {samePhone.length}, сделок — {sameOrders.length}. Проверьте историю, чтобы избежать дубля.</p>}
 <Input label="Клиент / компания" value={form.client} onChange={v=>setForm({...form,client:v})} required maxLength={160}/><Input label="Что интересует клиента" value={form.subject} onChange={v=>setForm({...form,subject:v})} required maxLength={500} placeholder="Например, тёплое остекление веранды"/>
 <Input label="Источник / реклама" value={form.source} onChange={v=>setForm({...form,source:v})} required maxLength={160} list="p1-inquiry-sources" placeholder="Например, Авито · кампания «Веранды»"/><datalist id="p1-inquiry-sources">{['Телефон','Telegram','Сайт','Авито','Яндекс','Рекомендация'].map(s=><option key={s} value={s}/>)}</datalist>
 <div className="p1-form-pair"><label>Статус обращения<select value={form.status} onChange={e=>setForm({...form,status:e.target.value,callback:e.target.value==='Отказ'?'':form.callback})}>{inquiryStatuses.filter(s=>s!=='В сделке').map(s=><option key={s}>{s}</option>)}</select></label><Input label="Перезвонить, время Москвы" type="datetime-local" value={form.callback} onChange={v=>setForm({...form,callback:v})} required={needsCallback(form.status)} disabled={form.status==='Отказ'}/></div>
 <label>{selected?'Результат нового разговора':'Результат первого разговора'}<textarea required rows={4} maxLength={1500} value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Что обсудили и о чём договорились"/></label>
 <button className="p1-primary p1-wide" disabled={busy||conflict}>{busy?'Сохраняем…':'Сохранить обращение'}</button>
 </form>}
 {selected&&!selected.orderId&&<button className="p1-secondary p1-wide p1-inquiry-convert" disabled={busy||conflict||dirty} onClick={convert}>{dirty?'Сначала сохраните результат разговора':'Перевести в сделку'}<ArrowRight size={17}/></button>}
 {selected&&<div className="p1-inquiry-history"><h3><History size={18}/>История разговоров</h3>{[...selected.history].reverse().map(h=><div className="p1-event" key={h.id}><div><p style={{whiteSpace:'pre-wrap'}}>{h.text}</p>{h.mail&&<div><button type="button" onClick={()=>downloadMail(h.id,'original','letter.eml')}>Скачать письмо целиком (.eml)</button>{h.mail.names.map((name,n)=><p key={n}><button type="button" onClick={()=>downloadMail(h.id,String(n),name)}>{name}</button></p>)}</div>}<small>{h.actorName} · {when(h.at)}</small></div></div>)}</div>}
 </>}
 </InquiryModal>}
 </>;
}
function Input({label,onChange,...props}:{label:string;onChange:(v:string)=>void}&Omit<React.InputHTMLAttributes<HTMLInputElement>,'onChange'>){return <label>{label}<input {...props} onChange={e=>onChange(e.target.value)}/></label>}
function InquiryModal({title,busy,onClose,children,chat}:{title:string;busy:boolean;onClose:()=>void;children:ReactNode;chat?:ReactNode}){
 const ref=useRef<HTMLElement>(null),close=useRef(onClose);useLayoutEffect(()=>{close.current=onClose;},[onClose]);
 useEffect(()=>{const previous=document.activeElement as HTMLElement,overflow=document.body.style.overflow;document.body.style.overflow='hidden';ref.current?.focus();return()=>{document.body.style.overflow=overflow;previous?.focus()}},[]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!busy){e.preventDefault();close.current()}if(e.key==='Tab'){const nodes=ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled])');if(!nodes?.length){e.preventDefault();return}const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===ref.current)){e.preventDefault();last.focus()}else if(!e.shiftKey&&(document.activeElement===last||document.activeElement===ref.current)){e.preventDefault();first.focus()}}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[busy]);
 return createPortal(<div className="p1-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose()}}><section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={"p1-dialog"+(chat?" p1-dialog-wide p1-chat-dialog":"")}><button className="p1-dialog-close" aria-label="Закрыть окно" disabled={busy} onClick={onClose}><X size={20}/></button><h2>{title}</h2>{chat?<div className="p1-conversation-layout"><div className="p1-conversation-info">{children}</div>{chat}</div>:children}</section></div>,document.querySelector('.p1-app')||document.body);
}
