'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,FileText} from 'lucide-react';
import {caseAreas,type CaseArea,type CaseDocument,type PartnerCase} from '../lib/partner-case';
import {demoItems} from '../lib/partner-demo-model';

type Props={
 dossier:PartnerCase;area:CaseArea;expanded?:boolean;
 onObject?:()=>void;onNavigate?:(area:CaseArea)=>void;canNavigate?:(area:CaseArea)=>boolean;
};
const dateFormat=new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Moscow'});
const currency=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'});
const date=(value:string)=>dateFormat.format(new Date(value))+' МСК';
const money=(value:number)=>currency.format(value/100);
const caution='Учебный образец без юридической силы. Оплате не подлежит.';

export function WorkPartnerCase({dossier,area,expanded=false,onObject,onNavigate,canNavigate}:Props){
 const [open,setOpen]=useState(expanded),[all,setAll]=useState(area==='accounting'),[active,setActive]=useState('');
 const doc=dossier.documents.find(item=>item.id===active);
 const documents=all?dossier.documents:dossier.documents.filter(item=>item.area===area);
 const balances=new Map<string,{name:string;unit:string;quantity:number;orderId:string}>();
 if(area==='stock'){
  for(const move of dossier.movements){
   const item=balances.get(move.sku)??{name:move.item,unit:move.unit,quantity:0,orderId:move.orderId};
   item.quantity+=move.quantity;balances.set(move.sku,item);
  }
 }
 return <section className="p1-panel p1-case" aria-label={'Документы заказа '+dossier.id}>
  <header className="p1-case-header">
   <div><span className="p1-case-badge">ДЕМО</span> <strong>{dossier.id}</strong>
    <h3>{dossier.object}</h3><p>{dossier.client}</p><p>{dossier.status}</p>
   </div>
   {expanded?onObject&&<button type="button" className="p1-secondary" onClick={onObject}>Карточка объекта</button>:
    <button type="button" className="p1-secondary" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Свернуть документы':'Открыть заказ '+dossier.id}<ArrowRight size={16}/></button>}
  </header>
  {open&&<>
   <p>{dossier.address} · {dossier.quantity} оконных блоков</p>
   {area==='stock'&&<div className="p1-case-stock">
    <h4>Остатки и движения по заказу</h4>
    <ul className="p1-case-balances" aria-label="Остатки учебных партий">{Array.from(balances,([sku,row])=><li key={sku}>
     <span>{row.name} <small>{sku} · {row.orderId||'Свободный остаток'}</small></span><strong>{row.quantity} {row.unit}</strong>
    </li>)}</ul>
    <ul className="p1-case-balances" aria-label="Движения материалов">{dossier.movements.filter(item=>item.orderId).map(row=><li key={row.id}>
     <span>{row.description} · {row.item} <small>{row.sku} · {row.document}</small></span><strong>{row.quantity>0?'+':''}{row.quantity} {row.unit}</strong>
    </li>)}</ul>
   </div>}
   <div className="p1-case-actions">
    <h4>{all?'Все документы заказа':caseAreas[area]+' · документы'}</h4>
    {area!=='accounting'&&<button type="button" className="p1-link" aria-pressed={all} onClick={()=>setAll(!all)}>{all?'Документы раздела':'Все документы заказа'}</button>}
   </div>
   <div className="p1-case-docs">{documents.map(item=><button type="button" key={item.id} onClick={()=>setActive(item.id)}>
    <FileText size={17}/><span><strong>{item.title}</strong><small>{item.id} · {item.status}</small></span><ArrowRight size={15}/>
   </button>)}</div>
   <details className="p1-case-history"><summary>Хронология заказа · {dossier.events.length} событий</summary>
    <ol>{dossier.events.map(event=><li key={event.at+event.description}>
     <time dateTime={event.at}>{date(event.at)} · {caseAreas[event.area]}</time><strong>{event.description}</strong><small>{event.actor}</small>
    </li>)}</ol>
   </details>
  </>}
  {doc&&<DocumentView key={doc.id} doc={doc} dossier={dossier} close={()=>setActive('')} related={setActive}
   onObject={onObject} onArea={onNavigate&&canNavigate?.(doc.area)&&doc.area!==area?()=>{setActive('');onNavigate(doc.area)}:undefined}/>}
 </section>;
}

function escapeHtml(value:string){
 return value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
}
function documentHtml(doc:CaseDocument,dossier:PartnerCase){
 const e=escapeHtml;
 const lines=doc.lines.map(line=>'<tr><td>'+e(demoItems[line.item].name)+'</td><td>'+line.quantity+' '+demoItems[line.item].unit+'</td><td>'+(line.unitMinor===undefined?'—':e(money(line.unitMinor)))+'</td></tr>').join('');
 return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>'+e(doc.id)+'</title>'+
  '<style>body{width:min(92%,850px);margin:32px auto;font:16px/1.5 system-ui;color:#172c35;overflow-wrap:anywhere}aside{background:#fff1cf;padding:12px;border:1px solid #c79936}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px;border-bottom:1px solid #ccc}dt{font-weight:bold}dd{margin:0 0 8px}</style></head>'+
  '<body><aside><strong>ДЕМО</strong> · '+caution+'</aside><h1>'+e(doc.title)+' '+e(doc.id)+'</h1>'+
  '<p>'+e(date(doc.at))+' · '+e(doc.status)+'</p><p>Заказ '+e(dossier.id)+' · '+e(dossier.object)+'<br>'+e(dossier.address)+'</p>'+
  '<dl>'+doc.parties.map(p=>'<dt>'+e(p.role)+'</dt><dd>'+e(p.name)+'</dd>').join('')+'</dl><p>'+e(doc.description)+'</p>'+
  '<table><thead><tr><th>Позиция</th><th>Количество</th><th>Цена без НДС</th></tr></thead><tbody>'+lines+'</tbody></table>'+
  (doc.totalMinor!==undefined?'<p>Учебный НДС '+money(doc.taxMinor??0)+'</p><h2>Итого '+money(doc.totalMinor)+'</h2>':'')+
  '<p>Связанные документы '+(doc.related.map(e).join(', ')||'—')+'</p></body></html>';
}
function DocumentView({doc,dossier,close,related,onObject,onArea}:{doc:CaseDocument;dossier:PartnerCase;close:()=>void;
 related:(id:string)=>void;onObject?:()=>void;onArea?:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [printError,setPrintError]=useState(false);
 useEffect(()=>{ref.current?.showModal()},[]);
 function print(){
  const view=window.open('','_blank');
  if(!view){setPrintError(true);return;}
  setPrintError(false);view.opener=null;view.document.write(documentHtml(doc,dossier));view.document.close();view.focus();view.print();
 }
 function download(){
  const url=URL.createObjectURL(new Blob([documentHtml(doc,dossier)],{type:'text/html;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=doc.id+'.html';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <dialog ref={ref} className="p1-case-document" aria-label={doc.title} onCancel={close}>
  <header className="p1-case-header"><div><span className="p1-case-badge">ДЕМО</span><h3>{doc.title}</h3>
   <p>{doc.id} · <time dateTime={doc.at}>{date(doc.at)}</time></p>
  </div><button type="button" className="p1-secondary" onClick={close}>Закрыть документ</button></header>
  <p>{caution}</p><p><strong>{doc.status}</strong> · {dossier.id} · {dossier.object}</p>
  <dl>{doc.parties.map(p=><div key={p.role}><dt>{p.role}</dt><dd>{p.name}</dd></div>)}</dl>
  <p>{doc.description}</p>
  <ul>{doc.lines.map(line=><li key={line.item}>{demoItems[line.item].name} · {line.quantity} {demoItems[line.item].unit}{line.unitMinor!==undefined?' · '+money(line.unitMinor)+' без НДС':''}</li>)}</ul>
  {doc.totalMinor!==undefined&&<p><strong>Итого {money(doc.totalMinor)}</strong> · Учебный НДС {money(doc.taxMinor??0)}</p>}
  {doc.related.length>0&&<div><h4>Связанные документы</h4><div className="p1-action-row">{doc.related.map(id=><button type="button" className="p1-secondary" key={id} onClick={()=>related(id)}>{id}</button>)}</div></div>}
  {printError&&<p className="p1-error" role="alert">Разрешите открытие окна для печати.</p>}
  <div className="p1-action-row">
   <button type="button" className="p1-primary" onClick={download}>Скачать документ</button>
   <button type="button" className="p1-secondary" onClick={print}>Печать</button>
   {onArea&&<button type="button" className="p1-secondary" onClick={onArea}>К разделу «{caseAreas[doc.area]}»</button>}
   {onObject&&<button type="button" className="p1-secondary" onClick={()=>{close();onObject()}}>К заказу</button>}
  </div>
 </dialog>;
}
