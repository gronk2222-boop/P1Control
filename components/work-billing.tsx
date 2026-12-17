'use client';
import {saveOnce} from '../lib/work-resilience';
import BillPrint from './bill-print';
import {useState} from 'react';
import {useWorkResource} from './use-work-resource';

import WorkProfileDialog from './work-profile-dialog';
import {billInbox,billMoney,billText,billPartyFields,emptyBillParty,type BillParty,type GeneratedBill,type BillMail} from '../lib/billing-shared';
import {clientId} from '../lib/client-id';
import {moscowDay} from '../lib/workflow-shared';
type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type Overview={canIssue:boolean;companyRevision:number;canEditCompany:boolean;actorId:string;mailEnabled:boolean;files:{id:string;record_id:string;name:string}[];fileStorage:boolean;buyer:BillParty;ownParty:BillParty|null;sources:{id:string;name:string;party:BillParty}[];bills:GeneratedBill[];mail:Pick<BillMail,'id'|'billId'|'to'|'state'|'createdAt'>[]};
const blankLine=()=>({name:'',unit:'шт.',quantity:'1',price:''});
const labels:Record<string,string>={queued:'В очереди отправки',sending:'Отправляется',sent:'Почта подтвердила отправку',failed:'Отправка отклонена',unknown:'Результат отправки не подтверждён'};
export default function WorkBilling({request,readOnly}:{request:Request;readOnly:boolean}){
 const [data,setData]=useState<Overview|null>(null),[party,setParty]=useState<BillParty>(emptyBillParty);
 const [companyEditing,setCompanyEditing]=useState(false);
 const [direction,setDirection]=useState<'incoming'|'outgoing'>('incoming');
 const [editing,setEditing]=useState(false),[ownEditing,setOwnEditing]=useState(false),[legalForm,setLegalForm]=useState('');
 const [id,setId]=useState(clientId),[date,setDate]=useState(moscowDay),[due,setDue]=useState(moscowDay),[orderId,setOrderId]=useState(''),[note,setNote]=useState('');
 const [lines,setLines]=useState([blankLine()]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[view,setView]=useState(''),[recipient,setRecipient]=useState(billInbox);
 async function downloadPartyFile(id:string,name:string){
  setError('');try{const blob=await request<Blob>('party-file/'+id),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError((e as Error).message);}
 }
 const load=useWorkResource<Overview>('billing',request,setData,setError);
 const [guard]=useState(()=>saveOnce());
 async function act(path:string,body:unknown,message:string){
  if(busy)return false;
  return guard(async()=>{setBusy(true);setError('');setNotice('');
  try{
   await request(path,body);
   try{await load();setNotice(message)}catch{setError(message+' Обновите список без повторной отправки.')}
   return true;
  }
  catch(e){setError((e as Error).message);return false;}finally{setBusy(false);}
  });
 }
 function begin(){setId(clientId());setParty(data?.ownParty??emptyBillParty());setDate(moscowDay());setDue(moscowDay());setLines([blankLine()]);setNote('');setOrderId('');setLegalForm(data?.ownParty?.legalForm??'');setEditing(true);setCompanyEditing(false);setOwnEditing(false);setView('');setError('');}
 function partyInput(key:keyof BillParty,label:string,required=false){
  return <label key={key}>{label}<input value={party[key]} required={required} maxLength={key==='address'?400:180} type={key==='email'?'email':key==='phone'?'tel':'text'} onChange={e=>setParty({...party,[key]:e.target.value})}/></label>;
 }
 const partyForm=<>
  <fieldset className="p1-profile-block"><legend>Форма работы</legend>{editing&&data?.canIssue&&<label>Направление счёта<select value={direction} onChange={e=>setDirection(e.target.value as typeof direction)}><option value="incoming">Исполнитель → ТД Президент</option><option value="outgoing">ТД Президент → контрагент</option></select></label>}<label>Исполнитель<select required value={legalForm} onChange={e=>{setLegalForm(e.target.value);setParty({...party,legalForm:e.target.value})}}><option value="">Выберите форму</option>{['Физлицо','Самозанятый','ИП','ООО'].map(k=><option key={k}>{k}</option>)}</select></label></fieldset>
  <fieldset className="p1-profile-block"><legend>Исполнитель и реквизиты</legend>
   {partyInput('name',legalForm==='ООО'?'Название организации':'ФИО / наименование исполнителя',true)}
   {partyInput('taxId','ИНН',editing)}
   {legalForm==='ООО'&&partyInput('kpp','КПП')}
   {partyInput('address','Адрес',editing)}
  </fieldset>
  <fieldset className="p1-profile-block"><legend>Контакты</legend>{partyInput('email','Электронная почта')}{partyInput('phone','Телефон')}</fieldset>
  <fieldset className="p1-profile-block"><legend>Банковские реквизиты</legend>
   {partyInput('bank','Банк',editing)}{partyInput('bik','БИК',editing)}{partyInput('account','Расчётный счёт',editing)}{partyInput('correspondent','Корреспондентский счёт',editing)}
  </fieldset>
 </>;
 const current=data?.bills.find(b=>b.id===view);
 return <section className="p1-panel p1-ops-panel">
  <h2>Счета и мои реквизиты</h2>
  <p>Покупатель — ООО «ТОРГОВЫЙ ДОМ ПРЕЗИДЕНТ». Цена включает НДС 22%.</p>
  {error&&<p role="alert" className="p1-error">{error}</p>}{notice&&<p role="status" className="p1-success">{notice}</p>}
  {!readOnly&&<div className="p1-ops-toolbar"><button className="p1-primary" disabled={busy} onClick={begin}>Выставить счёт</button><button className="p1-secondary" disabled={busy} onClick={()=>{setParty(data?.ownParty??emptyBillParty());setLegalForm(data?.ownParty?.legalForm??'');setOwnEditing(true);setCompanyEditing(false);setEditing(false);setError('')}}>Мои реквизиты</button></div>}
  {data&&<details className="p1-ops-card"><summary>Реквизиты покупателя</summary>{data.canEditCompany&&!readOnly&&<button className="p1-link" onClick={()=>{setParty({...data.buyer});setLegalForm('ООО');setCompanyEditing(true);setOwnEditing(false);setEditing(false)}}>Изменить карточку ТД ПРЕЗИДЕНТ</button>}{billPartyFields.map(([k,label])=><p key={k}>{label}: {data.buyer[k]}</p>)}</details>}
  {companyEditing&&!readOnly&&<WorkProfileDialog title="Карточка ТД ПРЕЗИДЕНТ" busy={busy} error={error} onClose={()=>setCompanyEditing(false)}><form className="p1-form" onSubmit={async e=>{e.preventDefault();if(await act('company-party-save',{party,revision:data?.companyRevision},'Реквизиты торгового дома сохранены'))setCompanyEditing(false)}}>{partyForm}<button className="p1-primary" disabled={busy}>Сохранить реквизиты торгового дома</button></form></WorkProfileDialog>}
  {ownEditing&&!readOnly&&<WorkProfileDialog title="Мои реквизиты" busy={busy} error={error} onClose={()=>setOwnEditing(false)}><form className="p1-form" onSubmit={async e=>{e.preventDefault();if(await act('bill-party-save',{party},'Мои реквизиты сохранены'))setOwnEditing(false)}}>{partyForm}<button className="p1-primary" disabled={busy}>Сохранить мои реквизиты</button><button type="button" className="p1-link" onClick={()=>setOwnEditing(false)}>Закрыть</button></form></WorkProfileDialog>}
  {editing&&!readOnly&&<form className="p1-form" onSubmit={async e=>{e.preventDefault();if(await act('bill-create',{direction,id,date,due,orderId,seller:party,vatRate:'22',note,lines:lines.map(l=>({...l,quantity:Number(l.quantity),price:Number(l.price)}))},'Счёт сохранён')){setEditing(false);setView(id)}}}>
   {!!data?.sources.length&&<label>Подставить из карточки<select defaultValue="" onChange={e=>{const source=data.sources.find(s=>s.id===e.target.value);if(source){setParty({...source.party});setLegalForm(source.party.legalForm??'')}}}><option value="">Выберите поставщика или исполнителя</option>{data.sources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
   {partyForm}
   <fieldset className="p1-profile-block"><legend>Счёт</legend><label>Дата<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>Оплатить до<input type="date" required min={date} value={due} onChange={e=>setDue(e.target.value)}/></label><label>Номер объекта, если есть<input value={orderId} maxLength={80} onChange={e=>setOrderId(e.target.value)}/></label></fieldset>
   {lines.map((l,i)=><fieldset key={i} className="p1-profile-block"><legend>Позиция {i+1}</legend>{([['name','Товар или услуга'],['unit','Единица'],['quantity','Количество'],['price','Цена с НДС 22%, руб.']] as const).map(([k,label])=><label key={k}>{label}<input required type={['quantity','price'].includes(k)?'number':'text'} min={k==='quantity'?'0.001':'0'} step={k==='quantity'?'0.001':'0.01'} maxLength={300} value={l[k]} onChange={e=>setLines(rows=>rows.map((r,j)=>j===i?{...r,[k]:e.target.value}:r))}/></label>)}{lines.length>1&&<button type="button" className="p1-link" onClick={()=>setLines(rows=>rows.filter((_,j)=>i!==j))}>Удалить позицию</button>}</fieldset>)}
   {lines.length<30&&<button type="button" className="p1-secondary" onClick={()=>setLines(rows=>[...rows,blankLine()])}>Добавить позицию</button>}
   <label>Основание, договор или комментарий<textarea value={note} maxLength={1000} onChange={e=>setNote(e.target.value)}/></label>
   <button className="p1-primary" disabled={busy}>Сформировать и сохранить счёт</button><button type="button" className="p1-link" disabled={busy} data-p1-local-back onClick={()=>setEditing(false)}>Закрыть</button>
  </form>}
  {data&&<details className="p1-ops-card"><summary>Документы профиля</summary>
   {data.files.map(f=><button type="button" className="p1-link" key={f.id} onClick={()=>downloadPartyFile(f.id,f.name)}>{f.name}</button>)}
   {!readOnly&&data.fileStorage&&<label>Загрузить мои документы до 10 МБ каждый<input type="file" multiple disabled={busy} onChange={async e=>{
    const files=Array.from(e.target.files??[]);e.target.value='';
    for(const file of files){const body=new FormData();body.set('kind','party_document');body.set('recordId',data.actorId);body.set('file',file);if(!await act('party-file-upload',body,'Документ профиля сохранён'))break;}
   }}/></label>}
  </details>}
  {current&&<section className="p1-ops-card">
   <h3>Счёт {current.number}</h3><p>{current.seller.name} → {current.buyer.name}</p>
   {current.lines.map((l,i)=><p key={i}>{l.name} · {l.quantity} {l.unit} · {billMoney(l.sum)}</p>)}
   <p><strong>Итого {billMoney(current.total)}</strong> · В том числе НДС 22% {billMoney(current.vat)}</p>
   <BillPrint bill={current}/>
   {!readOnly&&<form className="p1-form" onSubmit={e=>{e.preventDefault();void act('bill-mail-queue',{id:current.id,to:recipient},'Счёт поставлен в очередь отправки')}}>
    <label>Отправить на почту<input type="email" required value={recipient} maxLength={180} onChange={e=>setRecipient(e.target.value)}/></label>
    {data?.mailEnabled?<><p>После отправки счёт останется в истории. Очередь обрабатывается раз в час.</p><button className="p1-primary" disabled={busy}>Отправить счёт на почту</button></>:<><p>Автоматическая почтовая доставка ещё не подключена.</p><a className="p1-secondary" href={'mailto:'+encodeURIComponent(recipient)+'?subject='+encodeURIComponent('Счёт '+current.number)+'&body='+encodeURIComponent(billText(current))}>Открыть письмо со счётом</a></>}
   </form>}
   {data?.mail.filter(m=>m.billId===current.id).map(m=><p key={m.id}>{m.to} · {labels[m.state]}</p>)}
   <button type="button" className="p1-link" data-p1-local-back onClick={()=>setView('')}>Назад к счетам</button>
  </section>}
  <div className="p1-ops-grid">{data?.bills.map(b=><button className="p1-ops-card" key={b.id} onClick={()=>{setView(b.id);setEditing(false);setOwnEditing(false)}}><h3>{b.number} · {billMoney(b.total)}</h3><p>{b.seller.name}</p><small>{b.date} · {b.authorName}</small></button>)}</div>
  {data&&!data.bills.length&&<p>Счета пока не созданы.</p>}
 </section>;
}
