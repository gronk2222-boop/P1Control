'use client';
import {useEffect,useEffectEvent,useState} from 'react';
import {indicators,type SpeedReport} from '../lib/speed-shared';
import styles from './director-center.module.css';

function seconds(ms:number|null){
 return ms===null?'—':(ms/1000).toLocaleString('ru-RU',{maximumFractionDigits:2})+' с';
}
function stamp(ms:number){
 return new Date(ms).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
}
export default function DirectorSpeed({request,revision}:{request:<T>(path:string)=>Promise<T>;revision:number}){
 const [data,set]=useState<SpeedReport>(),[error,fail]=useState(false);
 const read=useEffectEvent(()=>request<SpeedReport>('speed'));
 useEffect(()=>{
  let active=true;
  if(revision&&!document.hidden)void read().then(value=>{if(active){set(value);fail(false)}}).catch(()=>{if(active)fail(true)});
  return ()=>{active=false};
 },[revision]);
 if(error)return <p role="alert">Не удалось получить замеры скорости. Обновите сводку.</p>;
 if(!data)return null;
 const rows=[...data.rows].sort((a,b)=>b.errors-a.errors||b.slow-a.slow||(b.change??0)-(a.change??0));
 const docs=rows.filter(r=>r.key==='file'||r.key==='upload').reduce((n,r)=>n+r.errors,0);
 const launch=rows.find(r=>r.key==='launch');
 const slow=rows.reduce((n,r)=>n+r.slow,0);
 const errors=rows.reduce((n,r)=>n+r.errors,0);
 const warnings=rows.filter(r=>r.change!==null&&r.change>=20).map(r=>indicators[r.key][0]);
 return <>{warnings.length>0&&<p role="status">Замедление от 20% · {warnings.join(', ')}</p>}
 {docs>0&&<p role="status">Ошибки передачи документов · {docs}</p>}
 <details className={styles.speed}>
 <summary>Скорость CRM · {rows.length?'Запуск '+seconds(launch?.average??null)+' · Медленных операций '+slow+' · Ошибок '+errors:'Собираем первые замеры'}</summary>
 <small>Сборка от {stamp(data.build)} МСК · до 30 дней наблюдений. Среднее время успешных операций. Запуск — до появления кабинета, без ожидания ручного входа.</small>
 {rows.length>0&&<>
 <small>Ошибки передачи документов · {docs}</small>
 <div className={styles.measurements}>
 {rows.map(r=><div key={r.key}><b>{indicators[r.key][0]}</b><strong>{seconds(r.average)}</strong>
 <small>Замеров {r.count} · Дольше {seconds(indicators[r.key][1])} — {r.slow} · Ошибок {r.errors}</small>
 {r.change!==null&&<small className={r.change>=20?styles.risk:''}>Было {seconds(r.previous)} · {r.change>0?'+':''}{r.change.toFixed(1)}%</small>}</div>)}
 </div></>}
 <small>{data.previous?'Сравнение со сборкой от '+stamp(data.previous)+' МСК':'Предыдущих замеров пока нет'}. Для сравнения нужны 10 успешных замеров каждой сборки по операции. Рост времени на 20% и больше отмечается в сводке.</small>
 </details></>;
}
