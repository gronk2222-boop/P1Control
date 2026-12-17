'use client';
import {useState} from 'react';
import type {CashCalendar} from '../lib/cash-calendar';
import styles from './director-center.module.css';

const rub=(n:number)=> (n/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
const date=(s:string)=>s.split('-').reverse().join('.');
function cents(s:string){
 const normalized=s.trim().replace(/\s/g,'').replace(',','.');
 if(!/^\d+(\.\d{1,2})?$/.test(normalized))throw Error('Проверьте сумму в рублях');
 return Math.round(Number(normalized)*100);
}
type Draft={day:string;sum:string};
export default function DirectorCash({data,save,open,accounting}:{data:CashCalendar;save:(body:unknown)=>Promise<void>;open:(id:string)=>void;accounting:()=>void}){
 const [count,period]=useState(30),[error,fail]=useState(''),[busy,wait]=useState(false);
 const [edit,set]=useState<{snapshot:CashCalendar;id:string;parts:Draft[];amount:string}>();
 const summary=data.horizons.find(h=>h.count===count)!;
 const gap=data.horizons[2];
 const [selected,choose]=useState('');
 const deal=data.deals.find(x=>x.id===selected)??data.deals[0];
 const editing=edit?.snapshot.deals.find(x=>x.id===edit.id);
 const days=data.days.slice(0,count);
 const events=data.events.filter(e=>e.day<=days[count-1].day);
 async function submit(){
  if(!edit||busy)return;
  wait(true);fail('');
  try{
   const {revision,today:day,facts}=edit.snapshot;
   await save(editing?{kind:'plan',revision,day,id:editing.id,contract:editing.contract,paid:editing.paid,parts:edit.parts.map(p=>({day:p.day,sum:cents(p.sum)}))}:{kind:'opening',revision,day,facts,sum:cents(edit.amount)});
   set(undefined);
  }catch(e){fail(e instanceof Error?e.message:'Не удалось сохранить календарь')}
  finally{wait(false)}
 }
 return <div className={styles.cash}>
 <h3>Платёжный календарь</h3>
 {gap.gap&&<p role="alert">Первый дефицит {date(gap.gap)} · максимум за 30 дней {rub(gap.shortage)}</p>}
 {data.opening===null&&<p>{data.at?'Сверьте остаток повторно после смены дня или оплаты.':'Для прогноза остатка укажите доступные деньги на сегодня.'}</p>}
 <div className={styles.filters}>
 {data.horizons.map(h=><button key={h.count} type="button" aria-pressed={count===h.count} onClick={()=>period(h.count)}>{h.count} дней</button>)}
 <button type="button" disabled={!!edit} onClick={()=>{fail('');set({snapshot:data,id:'',amount:data.opening===null?'':String(data.opening/100),parts:[]})}}>Остаток · {data.opening===null?'Указать':rub(data.opening)}</button>
 </div>
 <div className={styles.figures}>
 <div>Поступления<b>{rub(summary.income)}</b></div><div>Расходы<b>{rub(summary.expense)}</b></div>
 <div>На {date(days[count-1].day)}<b>{summary.balance===null?'Нет данных':rub(summary.balance)}</b></div>
 </div>
 <small>С сегодняшнего дня по Москве. Расчёт на конец дня по графикам клиентов и утверждённым счетам. Просроченные счета включены в расход сегодня. Просроченные поступления исключены до переноса срока или оплаты.</small>
 <small>Просрочено от клиентов · {rub(data.lateIn)}. К оплате с просрочкой · {rub(data.lateOut)}.</small>
 <small>Вне прогноза без дат · от клиентов {rub(data.unplanned)}, к оплате {rub(data.undated)}.</small>
 <details><summary>Календарь по дням и просрочки</summary>
 {events.filter(e=>e.day<data.today).map((e,i)=><button className={styles.line} type="button" key={i} onClick={()=>e.id?open(e.id):accounting()}><span>Просрочено · {date(e.day)} · {e.name}</span><b>{rub(e.sum)} ↗</b></button>)}
 {days.filter(d=>d.income||d.expense).map(d=><div key={d.day}>
 <strong>{date(d.day)} {d.balance!==null&&' · остаток '+rub(d.balance)}</strong>
 {d.day===data.today&&data.lateOut>0&&<small>Включены просроченные счета на {rub(data.lateOut)}</small>}
 {events.filter(e=>e.day===d.day).map((e,i)=><button className={styles.line} type="button" key={i} onClick={()=>e.id?open(e.id):accounting()}><span>{e.name}</span><b>{e.sum>0?'+':''}{rub(e.sum)} ↗</b></button>)}
 </div>)}
 {!events.length&&<small>На выбранный период нет платежей</small>}
 </details>
 {!edit&&deal&&<div className={styles.form}>
 <label>График поступлений по договору<select value={deal.id} onChange={e=>choose(e.target.value)}>{data.deals.map(d=><option key={d.id} value={d.id}>{d.title} · {rub(d.contract-d.paid)}</option>)}</select></label>
 <button type="button" onClick={()=>{fail('');set({snapshot:data,id:deal.id,amount:'',parts:deal.parts.length?deal.parts.map(p=>({day:p.day,sum:String(p.sum/100)})):[{day:data.today,sum:String((deal.contract-deal.paid)/100)}]})}}>Изменить график · {deal.parts.length} платежей</button>
 </div>}
 {edit&&<div className={styles.form}>
 {editing?<><strong>{editing.title} · к получению {rub(editing.contract-editing.paid)}</strong>
 <small>Укажите ещё не полученные суммы. Новые оплаты уменьшают самые ранние платежи. До 24 дат.</small>
 {edit.parts.map((p,i)=><div key={i} className={styles.part}>
 <input type="date" aria-label={'Дата платежа '+(i+1)} value={p.day} onChange={e=>set({...edit,parts:edit.parts.map((v,j)=>j===i?{...v,day:e.target.value}:v)})}/>
 <input inputMode="decimal" placeholder="Сумма ₽" aria-label={'Сумма платежа '+(i+1)} value={p.sum} onChange={e=>set({...edit,parts:edit.parts.map((v,j)=>j===i?{...v,sum:e.target.value}:v)})}/>
 <button type="button" aria-label={'Удалить дату '+(i+1)} onClick={()=>set({...edit,parts:edit.parts.filter((_,j)=>j!==i)})}>×</button></div>)}
 {!edit.parts.length&&<p>После сохранения график будет очищен. Фактические оплаты сохранятся.</p>}
 {edit.parts.length<24&&<button type="button" onClick={()=>set({...edit,parts:[...edit.parts,{day:data.today,sum:''}]})}>+ Добавить платёж</button>}</>:<label>Доступные деньги сейчас, ₽<input inputMode="decimal" value={edit.amount} onChange={e=>set({...edit,amount:e.target.value})}/></label>}
 {error&&<p role="alert">{error}</p>}
 <button type="button" disabled={busy} onClick={submit}>{busy?'Сохранение…':'Сохранить'}</button>
 <button type="button" disabled={busy} onClick={()=>set(undefined)}>Отмена</button>
 </div>}
 </div>
}
