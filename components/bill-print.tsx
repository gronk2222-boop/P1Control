'use client';
import {useState} from 'react';
import {billHtml,type GeneratedBill} from '../lib/billing-shared';

export default function BillPrint({bill}:{bill:GeneratedBill}){
 const [failed,setFailed]=useState(false);
 function open(download:boolean){
  setFailed(false);
  const url=URL.createObjectURL(new Blob([billHtml(bill)],{type:'text/html;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  if(download)link.download=bill.number+'.html';
  else{link.target='_blank';link.rel='noopener noreferrer'}
  document.body.appendChild(link);
  try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 }
 function print(){
  setFailed(false);
  const frame=document.createElement('iframe');
  frame.title='Печать счёта';
  frame.style.cssText='position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0';
  const remove=()=>frame.remove();
  frame.onload=()=>{
   const target=frame.contentWindow;
   try{
    if(!target)throw Error();
    target.addEventListener('afterprint',remove,{once:true});
    target.focus();target.print();
   }catch{remove();setFailed(true)}
  };
  frame.srcdoc=billHtml(bill);
  document.body.appendChild(frame);
  setTimeout(remove,120000);
 }
 return <><div className="p1-action-row">
  <button type="button" className="p1-primary" onClick={print}>Печать / PDF</button>
  <button type="button" className="p1-secondary" onClick={()=>open(false)}>Предпросмотр</button>
  <button type="button" className="p1-secondary" onClick={()=>open(true)}>Скачать счёт HTML</button>
 </div>{failed&&<p role="alert">Не удалось открыть печать. Скачайте счёт и распечатайте его из браузера.</p>}</>;
}
