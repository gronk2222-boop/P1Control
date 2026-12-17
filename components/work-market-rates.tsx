'use client';

import {useEffect,useState} from 'react';

const currencySources=[
 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/rub.min.json',
 'https://latest.currency-api.pages.dev/v1/currencies/rub.min.json'
];
const common=['USD','EUR','CNY','GBP','CHF','AED'];
const names=new Intl.DisplayNames(['ru'],{type:'currency',fallback:'none'});
const format=new Intl.NumberFormat('ru-RU',{maximumSignificantDigits:6});
type Rates={date:string;rows:{code:string;name:string;rub:number}[]};

async function loadRates(signal:AbortSignal):Promise<Rates>{
 for(const url of currencySources){
  try{
   const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(7000)])});
   if(!response.ok)continue;
   const data=await response.json() as {date?:string;rub?:Record<string,unknown>};
   if(!data.date||!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||!data.rub)continue;
   const rows=Object.entries(data.rub).flatMap(([key,value])=>{
    const code=key.toUpperCase();
    const name=/^[A-Z]{3}$/.test(code)?names.of(code):undefined;
    if(!name||code==='RUB'||typeof value!=='number'||!Number.isFinite(value)||value<=0)return [];
    return [{code,name,rub:1/value}];
   }).sort((a,b)=>a.code.localeCompare(b.code));
   if(common.slice(0,2).every(code=>rows.some(row=>row.code===code)))return {date:data.date,rows};
  }catch{
   if(signal.aborted)throw new Error('Загрузка отменена');
  }
 }
 throw new Error('Курсы сейчас недоступны. Попробуйте обновить.');
}

export default function WorkMarketRates(){
 const [rates,setRates]=useState<Rates|null>(null);
 const [query,setQuery]=useState('');
 const [attempt,setAttempt]=useState(0);
 const [status,setStatus]=useState('Загружаем курсы…');
 useEffect(()=>{
  const controller=new AbortController();
  loadRates(controller.signal).then(result=>{
   if(!controller.signal.aborted){setRates(result);setStatus('');}
  }).catch(error=>{
   if(!controller.signal.aborted)setStatus(error.message);
  });
  return ()=>controller.abort();
 },[attempt]);
 const matching=rates?.rows.filter(row=>[row.code,row.name].some(text=>text.toLowerCase().includes(query.trim().toLowerCase())))??[];
 return <div className="p1-market-rates">
  <section className="p1-panel">
   <h2>Металлы LME</h2>
   <p>Алюминий, медь, цинк, никель, свинец, олово и другие металлы. Цены в долларах за тонну.</p>
   <div className="p1-market-links">
    <a className="p1-primary" href="https://www.lme.com/en/market-data/reports-and-data/lme-official-prices" target="_blank" rel="noreferrer">Официальные цены LME</a>
    <a className="p1-secondary" href="https://www.lme.com/en/market-data/reports-and-data/lme-closing-prices" target="_blank" rel="noreferrer">Цены закрытия</a>
    <a className="p1-secondary" href="https://www.lme.com/en/Market-data/Reports-and-data" target="_blank" rel="noreferrer">Ход торгов и отчёты</a>
   </div>
   <small>Котировки открываются на сайте биржи. Дата и задержка указаны в отчёте LME.</small>
  </section>
  <section className="p1-panel">
   <div className="p1-section-head">
    <h2>Курсы валют к рублю</h2>
    <button className="p1-secondary" type="button" onClick={()=>{setStatus('Загружаем курсы…');setAttempt(value=>value+1)}}>Обновить</button>
   </div>
   {!!status&&<p role="status">{status}</p>}
   {rates&&<>
    <p>Данные за {new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'UTC'}).format(new Date(rates.date+'T00:00:00Z'))}. Рубли за одну единицу валюты.</p>
    <div className="p1-market-highlights">{common.flatMap(code=>{
     const row=rates.rows.find(rate=>rate.code===code);
     return row?[<article key={code}><span>{code}</span><b>{format.format(row.rub)} ₽</b></article>]:[];
    })}</div>
    <label className="p1-market-search">Валюты в источнике ({rates.rows.length})<input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Код или название валюты"/></label>
    {matching.length?<div className="p1-market-table"><table><thead><tr><th scope="col">Код</th><th scope="col">Валюта</th><th scope="col">Курс, ₽</th></tr></thead><tbody>
     {matching.map(row=><tr key={row.code}><th scope="row">{row.code}</th><td>{row.name}</td><td>{format.format(row.rub)}</td></tr>)}
    </tbody></table></div>:<p>Валюты с таким названием не найдены.</p>}
   </>}
   <small>Источник <a href="https://github.com/fawazahmed0/exchange-api" target="_blank" rel="noreferrer">Currency API</a>. Справочные курсы обновляются ежедневно.</small>
  </section>
 </div>;
}
