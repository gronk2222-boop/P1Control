'use client';
import {useWorkClock} from './use-work-clock';
import {useState} from 'react';
import {sales,expert,engineer,marketing,supply,director,hunter} from '../lib/p1-assist';
import type {InquiryRow} from '../lib/inquiries-shared';
export default function Assist({rows}:{rows:InquiryRow[]}){
 const now=useWorkClock();
 const [t,set]=useState(''),[mode,choose]=useState('DIRECTOR');
 const actions:Record<string,()=>string>={
 DIRECTOR:()=>director(rows,now), HUNTER:()=>hunter(t).join('\n\n')||'Подходящих строк нет',
 SALES:()=>sales(t),EXPERT:()=>expert(t),ENGINEER:()=>engineer(t).brief,
 MARKETING:()=>marketing(t),SUPPLY:()=>supply(t)};
 const result=mode==='DIRECTOR'||t.trim()?actions[mode]():'Введите текст или выберите обращение';
 return <details style={{padding:14,border:'1px solid #99866066',borderRadius:12,marginBottom:14}} onToggle={e=>{if(e.currentTarget.open)choose('DIRECTOR')}}>
 <summary style={{cursor:'pointer',fontWeight:600}}>P1 · 7 помощников отдела продаж</summary>
 <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBlock:12}}>{Object.keys(actions).map(k=><button type="button" key={k} aria-pressed={mode===k} style={{padding:8,borderRadius:8,background:mode===k?'#30343a':'#eee',color:mode===k?'white':'#222'}} onClick={()=>choose(k)}>{k}</button>)}</div>
 {mode!=='DIRECTOR'&&<><select aria-label="Выбрать обращение" style={{width:'100%'}} value="" onChange={e=>set(rows.find(r=>r.id===e.target.value)?.subject||'')}><option value="">Выберите обращение или введите текст ниже</option>{rows.map(r=><option key={r.id} value={r.id}>{r.client} · {r.subject.slice(0,60)}</option>)}</select>
 <textarea aria-label="Текст для помощника" rows={4} style={{width:'100%',marginTop:10}} maxLength={10000} value={t} onChange={e=>set(e.target.value)} placeholder={mode==='HUNTER'?'По одной публикации на строку с городом и ссылкой':'Например, нужен портал 3600 × 2400 мм'}/></>}
 <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{result}</p>
 {mode!=='DIRECTOR'&&<small>{mode==='HUNTER'?'Отбор по тексту. Проверьте публикацию, дату и историю контакта.':'Черновик для проверки специалистом.'} Автоматической отправки нет.</small>}</details>
}
