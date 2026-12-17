'use client';
import {useState} from 'react';
import type {Workbook} from '../lib/excel-export';

export default function ExcelDownload({name,build,label='Выгрузить Excel'}:{name:string;build:()=>Workbook;label?:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 async function save(){
  if(busy)return;
  setBusy(true);setError(false);
  try{
   const {excelFile}=await import('../lib/excel-export');
   const blob=excelFile(build());
   const link=document.createElement('a');
   link.href=URL.createObjectURL(blob);link.download=name+'.xlsx';
   document.body.appendChild(link);
   try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)}
  }catch{setError(true)}finally{setBusy(false)}
 }
 return <><button type="button" className="p1-secondary" onClick={save} disabled={busy}>{busy?'Готовим Excel…':label}</button>
 {error&&<small role="alert">Не удалось создать Excel. Повторите попытку или скачайте CSV.</small>}</>;
}
