'use client';
import {useState} from 'react';
import {expenseKinds,packKinds} from '../lib/order-pack';
import type {AccountingObject,AccountDoc} from '../lib/accounting-object';

type Props={renderOrder?:(id:string)=>React.ReactNode;requests:import('../lib/accounting-shared').AccountingData['requests'];objects:AccountingObject[];readOnly:boolean;request:<T>(route:string,body?:unknown)=>Promise<T>;refresh:()=>Promise<void>;newRecord:(id:string,kind:'act'|'contract')=>void};
const money=(n:number)=>n.toLocaleString('ru-RU',{style:'currency',currency:'RUB'});
export default function AccountingObjects({requests,objects,readOnly,request,refresh,newRecord,renderOrder}:Props){
 const [selected,select]=useState(''),[attention,filter]=useState(false),[query,search]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[amounts,setAmounts]=useState<Record<string,string>>({});
 const card=objects.find(o=>o.id===selected);
 const rows=objects.filter(o=>(!attention||o.actions.length)&&[o.address,o.title,o.client,o.id,...o.registry.map(r=>r.number)].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 function doc(f:AccountDoc){return <button key={f.path} className="p1-link" disabled={busy} onClick={()=>run(async()=>{const blob=await request<Blob>(f.path);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)})}>{f.name}</button>}
 function recordTools(r:AccountingObject['registry'][number]){
  if(!card||readOnly)return null;
  return <>{!r.docs.length&&<label>Прикрепить оригинал<input type="file" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(!file)return;e.target.value='';void run(async()=>{const f=new FormData();f.set('recordId',r.id);f.set('kind',r.kind);f.set('file',file);await request('accounting-file-upload',f);await refresh()})}}/></label>}
  {r.status==='draft'&&r.docs.length>0&&<button disabled={busy} onClick={()=>run(async()=>{await request('accounting-record-status',{id:r.id,revision:r.revision,status:'signed'});await refresh()})}>Отметить подписанным</button>}</>
 }
 function switchCard(id:string){select(id);setError('');setAmounts({})}
 const partnerOrder=card&&renderOrder?.(card.id);
 const unchecked=card?.purchases.filter(p=>!p.estimate&&p.kopecks===null)||[];
 return <section className="p1-panel p1-accounting-pad"><h3>{card?card.address||card.title:'Бухгалтерия по объектам'}</h3>
 {error&&<p role="alert" className="p1-error">{error}</p>}
 {!card?<><div className="p1-filters"><button aria-pressed={!attention} onClick={()=>filter(false)}>Все объекты · {objects.length}</button><button aria-pressed={attention} onClick={()=>filter(true)}>Требует внимания · {objects.filter(o=>o.actions.length).length}</button></div>
 <label className="p1-search"><input placeholder="Адрес, клиент или номер договора" value={query} onChange={e=>search(e.target.value)}/></label>
 {rows.map(o=><button key={o.id} className="p1-order-card" onClick={()=>switchCard(o.id)}><b>{o.address||o.title}</b><small>{o.client} · {o.id} {o.registry.filter(r=>r.kind==='contract').map(r=>' · № '+r.number).join('')}</small><span>{o.status}{o.realization?' · '+o.realization:''}</span>{!!o.actions.length&&<small className="p1-error">{o.actions[0]}</small>}</button>)}{!rows.length&&<p>{attention?'Нет объектов, требующих внимания.':'Объектов по запросу нет.'}</p>}</>:
 <><button className="p1-link" disabled={busy} onClick={()=>switchCard('')}>← К списку объектов</button><p>{card.client} · {card.id} · {card.status}</p>
 {partnerOrder||<>
 <h4>Договор с клиентом</h4><p>Договор {money(card.contract)} · Оплачено {money(card.paid)} · Остаток {money(card.contract-card.paid)}</p>
 {card.registry.filter(r=>r.kind==='contract').map(r=><div key={r.number+r.date}>Договор № {r.number} от {r.date} {r.docs.map(doc)}{recordTools(r)}</div>)}
 {card.commercial.filter(f=>f.kind!=='client_act').map(f=><div key={f.id}>{f.kind==='contract_draft'?'Проект договора':packKinds[f.kind as keyof typeof packKinds]||'КП'} · {doc(f)}</div>)}
 {!readOnly&&!card.registry.some(r=>r.kind==='contract')&&!card.commercial.some(f=>f.kind==='contract')&&<button onClick={()=>newRecord(card.id,'contract')}>Добавить договор</button>}
 {!!requests.some(r=>r.order_id===card.id)&&<details><summary>Запросы поставщикам</summary>{requests.filter(r=>r.order_id===card.id).map((r,i)=><p key={i}>{({paint:'Покраска',glass:'Стекло',material:'Алюминий'} as Record<string,string>)[r.category]} · {r.recipient} · {new Date(r.created_at).toLocaleDateString('ru-RU')} · {r.status==='sent'?'Отправлен':r.status==='failed'?'Ошибка отправки':'Ожидает подтверждения'}</p>)}</details>}
 <h4>Расходы по договору</h4>{Object.entries(expenseKinds).map(([kind,label])=>{
 const group=card.purchases.filter(p=>p.kind===kind);if(!group.length&&kind==='expense_production')return null;
 return <section key={kind}><b>{label}</b>{!group.length&&<p>Документов пока нет</p>}{group.map(p=><div key={p.id}><p>{p.title} · {doc(p.file)} · {p.estimate?'Только для расчёта':p.kopecks!==null?money(p.kopecks/100):'Сумма не подтверждена'}</p>{p.receipts.map(doc)}
 {!readOnly&&!p.estimate&&p.kopecks===null&&<>{!p.receipts.length?<label>Прикрепить накладную, УПД или акт<input type="file" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(!file)return;e.target.value='';void run(async()=>{const f=new FormData();for(const [key,v] of Object.entries({id:crypto.randomUUID(),orderId:card.id,kind:'supplier_receipt',title:p.id}))f.set(key,v);f.set('file',file);await request('engineering-file-upload',f);await refresh()})}}/></label>:<label>Сумма по документу, ₽<input type="number" step="0.01" min="0.01" value={amounts[p.id]||''} onChange={e=>setAmounts({...amounts,[p.id]:e.target.value})}/></label>}
 <button className="p1-link" disabled={busy} onClick={()=>run(async()=>{await request('expense-estimate',{orderId:card.id,revision:card.revision,fileId:p.id,estimate:true});await refresh()})}>Только для расчёта</button></>}
 {!readOnly&&p.estimate&&<button disabled={busy} onClick={()=>run(async()=>{await request('expense-estimate',{orderId:card.id,revision:card.revision,fileId:p.id,estimate:false});await refresh()})}>Вернуть к закупкам</button>}</div>)}</section>
 })}
 {card.registry.filter(r=>r.kind==='payable').map(r=><div key={r.number+r.date}>Счёт поставщика № {r.number} · {r.date} {r.docs.map(doc)}{recordTools(r)}</div>)}
 {!!card.incoming.length&&<details><summary>Вложения поставщика из почты</summary>{card.incoming.map(f=><div key={f.id}>{doc(f)}{f.estimate?' · Только для расчёта':null}{!readOnly&&f.invoice&&<><select aria-label={'Статья расхода '+f.name} value="" disabled={busy} onChange={e=>{const kind=e.target.value;void run(async()=>{await request('accounting-import-expense',{orderId:card.id,revision:card.revision,fileId:f.id,kind});await refresh()})}}><option value="">Привязать к статье расходов</option>{Object.entries(expenseKinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>{!f.estimate&&<button onClick={()=>run(async()=>{await request('expense-estimate',{orderId:card.id,revision:card.revision,fileId:f.id,estimate:true});await refresh()})}>Только для расчёта</button>}</>}</div>)}</details>}
 <p>Подтверждено по документам: {money(card.total/100)}</p>
 {card.written?<b>Списание подтверждено в CRM</b>:!readOnly&&(card.canWrite||unchecked.length>0&&card.ready)&&<button disabled={busy||unchecked.some(p=>!p.receipts.length||!(Number(amounts[p.id])>0))} onClick={()=>run(async()=>{await request('accounting-writeoff',{orderId:card.id,revision:card.revision,fingerprint:card.fingerprint,amounts:unchecked.map(p=>({id:p.id,receiptId:p.receipts[0].id,kopecks:Math.round(Number(amounts[p.id])*100)}))});await refresh()})}>Подтвердить списание по заказу</button>}
 <h4>Реализация и закрытие</h4><p>Отпуск из цеха · {card.shipment?new Date(card.shipment).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}):'Ожидается'}</p><p>Дата реализации · {card.realization||'Ожидает подтверждённого документа'}</p>
 {card.diadok&&<p>Диадок · создано внутреннее задание на УПД</p>}{card.registry.filter(r=>r.kind==='act').map(r=><div key={r.number+r.date}>Акт № {r.number} от {r.date} · {r.status==='signed'?'Подписан':'Черновик'} {r.docs.map(doc)}{recordTools(r)} {!readOnly&&!card.realization&&r.status==='signed'&&!!r.docs.length&&<button onClick={()=>run(async()=>{await request('accounting-final-act',{orderId:card.id,revision:card.revision,recordId:r.id});await refresh()})}>Выбрать итоговым</button>}</div>)}{card.commercial.filter(f=>f.kind==='client_act').map(doc)}
 {!readOnly&&card.shipment&&!card.registry.some(r=>r.kind==='act')&&<button onClick={()=>newRecord(card.id,'act')}>Оформить документ реализации</button>}
 {card.withMount&&<p>Акт монтажа · {card.mount.length?card.mount.map(doc):'Ожидается'}</p>}
 {card.actions.map(a=><p key={a} className="p1-error">{a}</p>)}</>}</>}</section>;
}
