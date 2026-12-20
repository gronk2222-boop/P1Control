'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Check,ClipboardList,Factory,FileText,Package,Plus,Truck} from 'lucide-react';
import {demoDocumentKinds,demoItems,demoStages,demoStock,type DemoDocument,type DemoDocumentKind,type DemoOrder,type DemoState} from '../lib/partner-demo-model';
import styles from './work-partner-demo.module.css';

type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type Source={id:string;client:string;subject:string};
type Result={state:DemoState;selected?:string;replay?:boolean};
const money=(minor:number)=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'}).format(minor/100);
const date=(value:string)=>new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(value));
const tabs=['Заказы','Склад','Закупки','Производство','Логистика','Документы'] as const;
type Tab=(typeof tabs)[number];
const categories:Partial<Record<Tab,DemoDocumentKind[]>>={
 Закупки:['purchase','receipt','reserve'],Производство:['work'],Логистика:['inbound','delivery'],
 Документы:['order','invoice','contract','invoiceTax'],
};
const milestoneKeys=[
 {start:'lead',end:'qualified',label:'Заявка'},
 {start:'ordered',end:'paid',label:'Сделка и документы'},
 {start:'inbound',end:'reserved',label:'Склад и закупки'},
 {start:'production',end:'ready',label:'Производство'},
 {start:'shipping',end:'shipped',label:'Логистика и СФ'},
] as const;
const orderOfStages=Object.keys(demoStages);
const emptyLead={customer:'',project:'',quantity:'2'};
const contractTerms=[
 'П1 Демо изготавливает и передаёт оконные блоки по спецификации ниже.',
 'В сценарии менеджер отмечает учебную оплату перед резервированием сырья.',
 'Учебная поставка считается выполненной после подтверждения отгрузки в P1 ERP.',
];

function printDocument(order:DemoOrder,doc:DemoDocument){
 const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
 const table=doc.lines.map(line=>'<tr><td>'+escape(demoItems[line.item].name)+'</td><td>'+line.quantity+' '+demoItems[line.item].unit+'</td></tr>').join('');
 return '<!doctype html><html lang="ru"><meta charset="utf-8"><title>'+escape(doc.id)+'</title><style>body{font:16px system-ui;margin:45px;color:#192e36}aside{background:#fff1cf;padding:12px;border:1px solid #c79936}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px;border-bottom:1px solid #ccc}</style>'+
  '<aside><strong>ДЕМО</strong> · Учебный образец без юридической силы. Оплате не подлежит.</aside>'+
  '<h1>'+demoDocumentKinds[doc.kind].title+' '+escape(doc.id)+'</h1><p>'+date(doc.at)+' · '+escape(doc.status)+'</p>'+
  '<p>Учебная организация «П1 Демо»</p><p>Клиент: '+escape(order.customer)+'</p><p>Объект: '+escape(order.project)+'</p>'+
  '<p>Сценарий: '+escape(order.id)+'</p><table><thead><tr><th>Позиция</th><th>Кол-во</th></tr></thead><tbody>'+table+'</tbody></table>'+
  (doc.totalMinor!==undefined?'<p>Без НДС: '+money(doc.subtotalMinor!)+' · Учебный НДС 22%: '+money(doc.taxMinor!)+'</p><h2>Итого '+money(doc.totalMinor)+'</h2>':'')+
  (doc.kind==='contract'?'<h2>Условия учебной поставки</h2><ol>'+contractTerms.map(term=>'<li>'+escape(term)+'</li>').join('')+'</ol>':'')+
  '<p>Связанные документы: '+(doc.related.map(escape).join(', ')||'—')+'</p></html>';
}
function download(order:DemoOrder,doc:DemoDocument){
 const url=URL.createObjectURL(new Blob([printDocument(order,doc)],{type:'text/html;charset=utf-8'}));
 const link=document.createElement('a');
 link.href=url;link.download=doc.id+'.html';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function print(order:DemoOrder,doc:DemoDocument){
 const view=window.open('','_blank');
 if(!view)return false;
 view.opener=null;
 view.document.write(printDocument(order,doc));
 view.document.close();
 view.focus();
 view.print();
 return true;
}

export default function WorkPartnerDemo({request,source,onSales}:{request:Request;source:Source|null;onSales:()=>void}){
 const requestRef=useRef(request);
 useEffect(()=>{requestRef.current=request},[request]);
 const [data,setData]=useState<DemoState|null>(null);
 const [selected,setSelected]=useState('');
 const [tab,setTab]=useState<Tab>('Заказы');
 const [activeSource,setActiveSource]=useState(source);
 const [editing,setEditing]=useState(!!source);
 const [form,setForm]=useState({customer:source?.client??'',project:source?.subject??'',quantity:'2'});
 const [docId,setDocId]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 async function reload(){
  try{
   const result=await requestRef.current<Result>('partner-demo');
   setData(result.state);
   setSelected(id=>id||result.state.orders.find(o=>o.stage==='shipped')?.id||result.state.orders[0]?.id||'');
  }catch(e){setError((e as Error).message);}
 }
 useEffect(()=>{void reload()},[]);
 async function act(payload:unknown){
  setBusy(true);setError('');setNotice('');
  try{
   const result=await requestRef.current<Result>('partner-demo',payload);
   setData(result.state);
   if(result.selected)setSelected(result.selected);
   if(result.replay)setNotice('Повтор распознан. Счёт-фактура уже существует.');
   return true;
  }catch(e){setError((e as Error).message);await reload();return false;}
  finally{setBusy(false);}
 }
 const readDocuments=(order:DemoOrder)=>Object.values(order.documents);
 const order=data?.orders.find(item=>item.id===selected);
 const docs=data?.orders.flatMap(item=>readDocuments(item).map(doc=>({order:item,doc})))??[];
 const opened=docs.find(item=>item.doc.id===docId);
 const counts={shipped:data?.orders.filter(o=>o.stage==='shipped').length??0,
  incoming:docs.filter(({doc})=>doc.kind==='inbound'&&doc.status==='В пути').length,
  production:docs.filter(({doc})=>doc.kind==='work'&&['В очереди','В работе'].includes(doc.status)).length};
 const stock=data?demoStock(data):[];
 const status=order?orderOfStages.indexOf(order.stage):-1;
 function reveal(id:string){setSelected(id);setTab('Заказы');}
 function newLead(){setActiveSource(null);setForm(emptyLead);setEditing(true);setTab('Заказы');}
 return <div className={styles.demo}>
  <section className={styles.hero} aria-label="Демонстрация ERP">
   <div><span className={styles.badge}>ДЕМО</span><h2>Путь заказа</h2>
    <p>Продажи, склад, производство и отгрузка на одном учебном заказе.</p>
    <small>Данные вымышлены. Оплаты имитируются. Документы без юридической силы.</small></div>
   <div className="p1-action-row"><button type="button" className="p1-secondary" onClick={onSales}>Воронка CRM</button><button type="button" className="p1-primary" onClick={newLead}><Plus size={16}/>Новая демозаявка</button></div>
  </section>
  {error&&<p className="p1-error" role="alert">{error}</p>}
  {notice&&<p className={styles.notice} role="status">{notice}</p>}
  {editing&&<form className={'p1-panel '+styles.newLead} onSubmit={async e=>{
   e.preventDefault();
   const ok=await act({action:'create',...form,quantity:Number(form.quantity),...(activeSource?{sourceInquiry:activeSource.id}:{})});
   if(ok){setEditing(false);setTab('Заказы');}
  }}>
   <h3>{activeSource?'Учебный заказ из карточки CRM':'Новая учебная заявка'}</h3>
   <div className={styles.fields}>
    <label>Учебный клиент<input required value={form.customer} readOnly={!!activeSource} maxLength={160} onChange={e=>setForm({...form,customer:e.target.value})}/></label>
    <label>Название объекта<input required value={form.project} readOnly={!!activeSource} maxLength={500} onChange={e=>setForm({...form,project:e.target.value})}/></label>
    <label>Количество окон<input required type="number" min={1} max={50} value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></label>
   </div>
   <div className="p1-action-row"><button className="p1-primary" disabled={busy}>Создать демозаявку</button><button type="button" className="p1-secondary" onClick={()=>setEditing(false)}>Отмена</button></div>
  </form>}
  {data?<><div className={styles.metrics}>
   <div><ClipboardList size={18}/><span>Учебные заявки</span><strong>{data.orders.length}</strong></div>
   <div><Truck size={18}/><span>Поставки в пути</span><strong>{counts.incoming}</strong></div>
   <div><Factory size={18}/><span>Производственные задания</span><strong>{counts.production}</strong></div>
   <div><Package size={18}/><span>Отгруженные заказы</span><strong>{counts.shipped}</strong></div>
  </div>
  <div className={styles.tabs} role="group" aria-label="Разделы демонстрации">{tabs.map(name=><button type="button" key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>{name}</button>)}</div>
  {tab==='Заказы'&&<div className={styles.workspace}>
   <section className={'p1-panel '+styles.orders} aria-label="Учебные заказы"><h3>Учебные заказы</h3>
    {data.orders.map(item=><button type="button" key={item.id} aria-pressed={selected===item.id} onClick={()=>setSelected(item.id)}>
     <small>{item.id}</small><strong>{item.project}</strong><span>{demoStages[item.stage].title}</span>
    </button>)}
   </section>
   {order&&<section className={'p1-panel '+styles.details} aria-label="Карточка учебного заказа">
    <div className={styles.heading}>
     <div><small>{order.id} · {order.customer}</small><h3>{order.project}</h3><span>{order.quantity} окон · {demoStages[order.stage].title}</span></div>
     <button type="button" className={order.stage==='shipped'?'p1-secondary':'p1-primary'} disabled={busy} onClick={()=>void act({action:'advance',id:order.id,expected:order.stage})}>{demoStages[order.stage].action}<ArrowRight size={16}/></button>
    </div>
    <ol className={styles.milestones} aria-label="Этапы заказа">{milestoneKeys.map(({start,end,label})=>{
     const done=status>=orderOfStages.indexOf(end);
     const current=!done&&status>=orderOfStages.indexOf(start);
     return <li key={start} data-done={done} data-current={current} aria-current={current?'step':undefined}>{done&&<Check size={14}/>} {label}</li>;
    })}</ol>
    <div className={styles.amount}><span>Учебная оплата</span><strong>{order.paidMinor?money(order.paidMinor):'Ожидается'}</strong></div>
    <h4>Документы заказа</h4>
    <div className={styles.docList}>{readDocuments(order).map(doc=><button type="button" key={doc.id} onClick={()=>setDocId(doc.id)}>
     <FileText size={17}/><span><strong>{demoDocumentKinds[doc.kind].title}</strong><small>{doc.id} · {doc.status}</small></span><ArrowRight size={15}/>
    </button>)}</div>
    <h4>Хронология</h4>
    <ol className={styles.timeline}>{[...order.events].reverse().map(event=><li key={event.at+event.label}><time dateTime={event.at}>{date(event.at)} МСК</time><strong>{event.label}</strong><small>{event.actor}</small></li>)}</ol>
   </section>}
  </div>}
  {tab==='Склад'&&<section className={'p1-panel '+styles.register}><h3>Учебный склад</h3>
   <div className={styles.scroll}><table><thead><tr><th>Номенклатура</th><th>Остаток</th><th>Резерв</th><th>Доступно</th></tr></thead>
    <tbody>{stock.map(row=><tr key={row.id}><td>{row.name}</td><td>{row.onHand} {row.unit}</td><td>{row.reserved} {row.unit}</td><td>{row.available} {row.unit}</td></tr>)}</tbody>
   </table></div>
   <h4>Последние движения</h4>
   <ul className={styles.movements}>{[...data.movements].reverse().slice(0,20).map((move,index)=><li key={index}>{move.order?<button type="button" className="p1-link" onClick={()=>reveal(move.order)}>{move.order}</button>:<small>Склад ДЕМО</small>}<span>{move.reason} · {demoItems[move.item].name}</span><strong>{move.stock?((move.stock>0?'+':'')+move.stock):'—'} / резерв {move.reserve>0?'+':''}{move.reserve}</strong></li>)}</ul>
  </section>}
  {categories[tab]&&<section className={'p1-panel '+styles.register}><h3>{tab} · ДЕМО</h3>
   <div className={styles.docList}>{docs.filter(({doc})=>categories[tab]!.includes(doc.kind)).map(({order:item,doc})=><button type="button" key={doc.id} onClick={()=>{setSelected(item.id);setDocId(doc.id)}}>
    <FileText size={17}/><span><strong>{demoDocumentKinds[doc.kind].title} · {doc.status}</strong><small>{doc.id} · {item.project}</small></span><ArrowRight size={15}/>
   </button>)}</div>
  </section>}
  </>:!error&&<p role="status">Загружаем учебные заказы…</p>}
  {opened&&<DocumentPreview key={opened.doc.id} order={opened.order} doc={opened.doc} close={()=>setDocId('')} onOpenOrder={()=>{setDocId('');reveal(opened.order.id)}} onRelated={setDocId}/>}
 </div>;
}

function DocumentPreview({order,doc,close,onOpenOrder,onRelated}:{order:DemoOrder;doc:DemoDocument;close:()=>void;onOpenOrder:()=>void;onRelated:(id:string)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [printError,setPrintError]=useState(false);
 useEffect(()=>{ref.current?.showModal()},[]);
 return <dialog ref={ref} className={styles.document} onCancel={close} aria-label={demoDocumentKinds[doc.kind].title}>
  <div className={styles.heading}><div><span className={styles.badge}>ДЕМО</span><h3>{demoDocumentKinds[doc.kind].title}</h3><p>{doc.id} · {doc.status}</p></div><button type="button" className="p1-secondary" onClick={close}>Закрыть документ</button></div>
  <p>Учебный образец без юридической силы. Оплате не подлежит.</p>
  <p><strong>{order.customer}</strong> · {order.project}</p>
  <ul>{doc.lines.map(line=><li key={line.item}>{demoItems[line.item].name} · {line.quantity} {demoItems[line.item].unit}</li>)}</ul>
  {doc.totalMinor!==undefined&&<p><strong>Итого {money(doc.totalMinor)}</strong> · учебный НДС {money(doc.taxMinor!)}</p>}
  {doc.kind==='contract'&&<><h4>Условия учебной поставки</h4><ol>{contractTerms.map(term=><li key={term}>{term}</li>)}</ol></>}
  {doc.related.length>0&&<div><p>Связанные документы</p><div className="p1-action-row">{doc.related.map(id=><button type="button" className="p1-secondary" key={id} onClick={()=>onRelated(id)}>{id}</button>)}</div></div>}
  {printError&&<p className="p1-error" role="alert">Разрешите открытие окна для печати.</p>}
  <div className="p1-action-row"><button type="button" className="p1-primary" onClick={()=>download(order,doc)}>Скачать документ</button><button type="button" className="p1-secondary" onClick={()=>setPrintError(!print(order,doc))}>Печать</button><button type="button" className="p1-secondary" onClick={onOpenOrder}>К заказу</button></div>
 </dialog>;
}
