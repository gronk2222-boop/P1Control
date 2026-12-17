'use client';
import {useState} from 'react';
import {zipSync,unzipSync,strFromU8,strToU8} from 'fflate';
import {clientId} from '../lib/client-id';

type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type Template={document:string;client:string;address:string};
const token=/\[([^\[\]]+)\]/g;
const autoFields=['Аванс %','Остаток %','Аванс','Доплата'];
export default function ContractEditor({orderId,request,afterSave}:{orderId:string;request:Request;afterSave:()=>Promise<void>}){
 const [kind,setKind]=useState('supply'),[source,setSource]=useState(''),[fields,setFields]=useState<Record<string,string>>({});
 const [scheme,setScheme]=useState(80),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [fileId,setFileId]=useState(clientId);
 async function open(){
  setBusy(true);setMessage('');
  try{
   const result=await request<Template>('object-documents/'+orderId+'/contract-template?kind='+kind);
   const archive=unzipSync(Uint8Array.from(atob(result.document),char=>char.charCodeAt(0)));
   const xml=strFromU8(archive['word/document.xml']);
   const values:Record<string,string>={};
   for(const match of xml.matchAll(token))values[match[1]]='';
   for(const name of ['Заказчик','Заказчик и основание полномочий'])if(name in values)values[name]=result.client;
   values['Адрес объекта']=result.address;values['Дата договора']=new Date().toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'});
   setSource(result.document);setFields(values);setFileId(clientId());
  }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
 }
 async function save(){
  setBusy(true);setMessage('');
  try{
   const price=Number(fields['Цена договора'].replace(/\s/g,'').replace(',','.'));
   if(!Number.isFinite(price)||price<=0)throw new Error('Укажите цену договора в рублях');
   const kopecks=Math.round(price*100),advance=Math.round(kopecks*scheme/100);
   const money=(n:number)=>(n/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
   const values={...fields,'Цена договора':money(kopecks),'Аванс %':scheme+'%','Остаток %':(100-scheme)+'%','Аванс':money(advance),'Доплата':money(kopecks-advance)} as Record<string,string>;
   const archive=unzipSync(Uint8Array.from(atob(source),c=>c.charCodeAt(0)));
   const xml=new DOMParser().parseFromString(strFromU8(archive['word/document.xml']),'application/xml');
   for(const node of Array.from(xml.getElementsByTagNameNS('*','t'))){
    let line=node.textContent||'';
    if(scheme===100){
     if(line.startsWith('4.2.2.')||line.startsWith('• 2-й платеж')||line.startsWith('[Остаток %] —'))line='Доплата до отгрузки не предусмотрена.';
     if(line.startsWith('5. График оплаты:'))line='5. График оплаты: 100% предоплата, [Аванс] руб.';
    }
    node.textContent=line.replace(token,(_,name:string)=>values[name]?.trim()||'________________');
   }
   archive['word/document.xml']=strToU8(new XMLSerializer().serializeToString(xml));
   const file=new File([Uint8Array.from(zipSync(archive))],(kind==='supply'?'Поставка':'Поставка с монтажом')+' № '+fields['Номер договора'].replace(/[/\\]/g,'-')+'.docx',{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
   const form=new FormData();form.set('orderId',orderId);form.set('id',fileId);form.set('kind','contract_draft');form.set('title',kind==='supply'?'Проект договора поставки':'Проект договора поставки с монтажом');form.set('file',file);
   await request('engineering-file-upload',form);setSource('');await afterSave();setMessage('Проект сохранён в документах объекта и доступен бухгалтеру.');
  }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
 }
 return <section className="p1-form"><h3>Договор клиента</h3><label>Вид договора<select disabled={busy||!!source} value={kind} onChange={e=>setKind(e.target.value)}><option value="supply">Поставка</option><option value="install">Поставка с монтажом</option></select></label>
 {!source?<button className="p1-secondary" disabled={busy} onClick={open}>Заполнить договор</button>:<form className="p1-form" onSubmit={e=>{e.preventDefault();void save()}}>
 {Object.entries(fields).filter(([name])=>!autoFields.includes(name)).map(([name,value])=><label key={name}>{name}<input maxLength={1200} required={['Адрес объекта','Номер договора','Заказчик','Цена договора','Дата договора'].includes(name)} value={value} onChange={e=>{setFields({...fields,[name]:e.target.value});setFileId(clientId())}}/></label>)}
 <label>Оплата<select value={scheme} onChange={e=>{setScheme(Number(e.target.value));setFileId(clientId())}}><option value={80}>80% + 20% до отгрузки</option><option value={100}>100% предоплата</option></select></label>
 <button type="button" disabled={busy} onClick={()=>{
  const bytes=Uint8Array.from(atob(source),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}));
  const link=document.createElement('a');link.href=url;link.download=(kind==='install'?'Поставка с монтажом':'Поставка')+' — шаблон.docx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }}>Скачать чистый шаблон</button>
 <button className="p1-primary" disabled={busy}>Сохранить проект в карточке</button><button type="button" disabled={busy} onClick={()=>setSource('')}>Отмена</button></form>}{message&&<p role="status">{message}</p>}</section>;
}
