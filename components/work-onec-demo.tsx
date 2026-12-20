'use client';
import {useRef,useState} from 'react';
import {fixtures,prepare,simulate} from '../lib/onec-demo.mjs';
type Direction='sales'|'accounting'|'stock';
const titles={sales:'Продажи',accounting:'Бухгалтерия',stock:'Склад'};
const details={sales:'Черновик продажи: клиент, сумма и валюта.',accounting:'Учётный документ: организация, сумма, НДС и итого. Деньги в копейках; НДС в примере задан явно.',stock:'Снимок остатков ERPNext: склад, номенклатура, остаток, резерв и доступное количество.'};
export default function WorkOnecDemo(){
 const [direction,setDirection]=useState<Direction>('sales');
 const [raw,setRaw]=useState(JSON.stringify(fixtures.sales,null,2));
 const [output,setOutput]=useState('');
 const [status,setStatus]=useState('');
 const journal=useRef(new Map<string,string>());
 function select(d:Direction){setDirection(d);setRaw(JSON.stringify(fixtures[d],null,2));setOutput('');setStatus('');}
 function check(send:boolean){
  try{
   if(raw.length>8192)throw new Error('Учебный документ слишком большой');
   const packet=prepare(direction,JSON.parse(raw));
   const result=send?simulate(packet,journal.current):null;
   setOutput(JSON.stringify(packet,null,2));
   setStatus(result==='accepted'?'Принято локальным имитатором. В 1С не отправлено.':result==='replay'?'Повтор распознан: второго документа нет.':'Учебный пакет проверен. Ничего не отправлено.');
  }catch(e){setOutput('');setStatus('Ошибка: '+(e instanceof Error?e.message:'неверный документ'));}
 }
 function download(){
  const url=URL.createObjectURL(new Blob([output],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='p1-onec-test-'+direction+'.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section className="p1-panel">
  <h2>Интеграция 1С</h2>
  <p><strong>Тестовый режим · 1С не подключена</strong></p>
  <p>Три учебных потока. Проверка, скачивание и локальный повтор не обращаются к реальной 1С.</p>
  <div className="p1-action-row" role="group" aria-label="Направления обмена">
   {(Object.keys(titles) as Direction[]).map(d=><button key={d} type="button" className={d===direction?'p1-primary':'p1-link'} aria-pressed={d===direction} onClick={()=>select(d)}>{titles[d]}</button>)}
  </div>
  <h3>{titles[direction]}</h3><p>{details[direction]}</p>
  <label>Учебный документ JSON<textarea value={raw} rows={8} maxLength={8192} spellCheck={false} style={{display:'block',width:'100%',fontFamily:'monospace'}} onChange={e=>{setRaw(e.target.value);setOutput('');setStatus('');}} /></label>
  <div className="p1-action-row">
   <button type="button" className="p1-primary" onClick={()=>check(false)}>Проверить пакет</button>
   <button type="button" className="p1-link" onClick={()=>check(true)}>Прогнать в имитаторе</button>
   <button type="button" className="p1-link" disabled={!output} onClick={download}>Скачать тестовый JSON</button>
  </div>
  <p className="p1-file-status" role="status">{status}</p>
  {output&&<pre aria-label="Готовый тестовый пакет" style={{overflow:'auto'}}>{output}</pre>}
  <details><summary>Что понадобится для подключения настоящей 1С</summary><p>Конфигурация и версия 1С, отдельная тестовая база, согласованный интерфейс обмена, карта контрагентов, организаций, складов, номенклатуры и правил НДС. Остатки остаются в ERPNext; учётные данные проводятся по правилам 1С. Этот JSON не является EnterpriseData. Журнал имитатора хранится только до ухода с экрана.</p></details>
 </section>;
}
