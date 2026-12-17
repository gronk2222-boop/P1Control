'use client';
import {useState} from 'react';
import {calculate,items,labels,type CostRow,type Amounts,type Item} from '../lib/object-costs';
import styles from './director-center.module.css';

const rub=(n:number|null)=>n===null?'—':(n/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
function read(s:string,k:Item){
 const v=s.trim().replace(/\s/g,'').replace(',','.');
 return /^-?\d+(\.\d{1,2})?$/.test(v)&&(k==='vat'||!v.startsWith('-'))&&Math.abs(Number(v))<=1e11?Math.round(Number(v)*100):NaN;
}
export default function DirectorCosts({rows,save,open}:{rows:CostRow[];save:(b:unknown)=>Promise<void>;open:(id:string)=>void}){
 const [selected,select]=useState(''),[edit,set]=useState<CostRow>(),[values,change]=useState<Record<string,string>>({});
 const [busy,wait]=useState(false),[error,fail]=useState('');
 const row=edit??rows.find(r=>r.id===selected)??rows[0];
 if(!row)return null;
 const checked=rows.filter(r=>r.status==='Сверено');
 const amounts=Object.fromEntries(items.map(k=>[k,read(values[k]??'',k)])) as Amounts;
 const valid=items.every(k=>Number.isFinite(amounts[k]));
 const result=edit?valid?calculate(row.contract,amounts):null:row.result;
 const docs=Object.values(row.docs).reduce((s,v)=>s+v,0);
 function start(){
  fail('');set(row);select(row.id);
  change(Object.fromEntries(items.map(k=>[k,String((row.sheet?.amounts[k]??row.docs[k]??0)/100)])));
 }
 async function submit(final:boolean){
  if(!valid||busy)return;
  wait(true);fail('');
  try{await save({id:row.id,revision:row.sheet?.revision??0,basis:row.basis,amounts,final});set(undefined)}
  catch(e){fail(e instanceof Error?e.message:'Не удалось сохранить расчёт')}
  finally{wait(false)}
 }
 return <div className={styles.cash}>
 <h3>Себестоимость и чистая прибыль</h3>
 <small>Сверено {checked.length} из {rows.length} · чистая прибыль по сверенным объектам {checked.length?rub(checked.reduce((s,r)=>s+(r.result?.net??0),0)):'—'}</small>
 <div className={styles.form}>
 <select aria-label="Выберите объект" value={row.id} disabled={!!edit} onChange={e=>select(e.target.value)}>
 {rows.map(r=><option key={r.id} value={r.id}>{r.title} · {r.status}{r.status==='Сверено'?' · '+rub(r.result!.net):''}</option>)}
 </select>
 <small>{row.status}{row.sheet?' · '+new Date(row.sheet.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК':''} · Договор {rub(row.contract)} · По документам {rub(docs)} · В карточке {rub(row.legacy)}</small>
 {row.status==='Нужна сверка'&&<p role="alert">Изменились исходные суммы. Проверьте статьи заново.</p>}
 {result&&<div className={styles.figures}>
 <div>Прямые затраты<b>{rub(result.direct)}</b></div><div>Себестоимость<b>{rub(result.cost)}</b></div>
 <div>{edit||row.status!=='Сверено'?'Предварительный результат':'Чистая прибыль'}<b style={{color:(result.net??0)<0?'#ffaaa0':'#f6d894'}}>{rub(result.net)}</b></div>
 <div>От суммы договора<b>{result.margin===null?'—':result.margin.toFixed(2)+'%'}</b></div></div>}
 {edit?<><small>В рублях с НДС, как в договоре. Укажите полные затраты по каждой статье. Суммы документов уже подставлены при первом заполнении. Разделите материалы и фурнитуру без повторов. Сумма из карточки показана для сравнения.</small>
 {items.map(k=><label key={k}>{labels[k]}{row.docs[k]?' · по документам '+rub(row.docs[k]!):''}
 <input disabled={busy} inputMode={k==='vat'?'text':'decimal'} value={values[k]} aria-invalid={!Number.isFinite(amounts[k])} onChange={e=>change({...values,[k]:e.target.value})}/></label>)}
 <small>Распределите накладные расходы и налоги на этот объект вручную. НДС к возмещению укажите со знаком минус. Ноль означает отсутствие затрат. Сверяйте после учёта всех расходов. Черновик снимает прежнюю отметку о сверке.</small>
 {!valid&&<p role="alert">Проверьте суммы. Допустимо до двух знаков после запятой.</p>}
 {!row.contract&&<p>До оформления договора доступен черновик.</p>}
 {result&&result.cost<docs&&<p>Себестоимость ниже подтверждённых затрат.</p>}
 {error&&<p role="alert">{error}</p>}
 <button disabled={busy||!valid||!row.contract||!result?.cost||result.cost<docs} onClick={()=>submit(true)}>Подтвердить все расходы и налоги</button>
 <button disabled={!valid||busy} onClick={()=>submit(false)}>Сохранить черновик</button>
 <button disabled={busy} onClick={()=>set(undefined)}>Отмена</button></>:<>
 {row.sheet&&<details><summary>Расходы по статьям</summary>{items.map(k=><div className={styles.line} key={k}>{labels[k]}<b>{rub(row.sheet!.amounts[k])}</b></div>)}</details>}
 <button onClick={start}>{row.sheet?'Изменить расчёт':'Рассчитать себестоимость'}</button>
 <button onClick={()=>open(row.id)}>Открыть карточку объекта</button></>}
 </div></div>
}
