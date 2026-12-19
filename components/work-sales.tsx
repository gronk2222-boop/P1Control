'use client';
import {useRef,useState,type CSSProperties} from 'react';
import {useWorkClock} from './use-work-clock';
import {ChevronLeft,ChevronRight,ArrowRight,Clock3,GripVertical,LayoutGrid,List,MessageCircle,Phone,Plus,Search,UserRound,X} from 'lucide-react';
import WorkProfileDialog from './work-profile-dialog';
import {inquirySalesStages,canHandleInquiryStage,salesStages,type SalesStage,type WorkTask} from '../lib/workflow-shared';
import {filterSales,salesCards,type SalesCard,type SalesOrder} from '../lib/sales-board';
import type {InquiryRow} from '../lib/inquiries-shared';
type SalesView='board'|'list';
type Props={readOnly:boolean;rememberView:boolean;showManagerFilter:boolean;orders:SalesOrder[];inquiries:InquiryRow[];tasks:WorkTask[];staff:{id:string;name:string;role:string}[];actorId:string;busy:boolean;onNewInquiry:()=>void;onNewDeal:()=>void;onOpenInquiry:(id:string)=>void;onOpenOrder:(id:string)=>void;onTask:(id:string)=>void;onMove:(order:SalesOrder,stage:SalesStage)=>Promise<unknown>;onMoveInquiry:(inquiry:InquiryRow,stage:SalesStage,assigneeId?:string)=>Promise<unknown>};
const money=(n:number)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(n)+' ₽';
const when=(s:string)=>new Date(s).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
export default function WorkSales(p:Props){
 const now=useWorkClock();
 const viewKey=p.rememberView?'p1-sales-view:'+p.actorId:'';
 function storedView():SalesView{
  try{if(viewKey&&localStorage.getItem(viewKey)==='list')return 'list'}catch{}
  return 'board';
 }
 const [query,setQuery]=useState(''),[manager,setManager]=useState('Все'),[attention,setAttention]=useState('Все'),[view,setView]=useState<SalesView>(storedView),[drag,setDrag]=useState(''),[over,setOver]=useState(''),[moving,setMoving]=useState(false);
 const dragged=useRef<SalesCard|null>(null),boardRef=useRef<HTMLDivElement>(null);
 const [handoff,setHandoff]=useState<{card:SalesCard;stage:SalesStage}|null>(null);
 const [assignee,setAssignee]=useState('');
 const candidates=(stage:SalesStage)=>p.staff.filter(member=>canHandleInquiryStage(stage,member.role));

 const [currentKey,setCurrentKey]=useState(viewKey);
 if(currentKey!==viewKey){setCurrentKey(viewKey);setView(storedView())};
 function chooseView(next:SalesView){
  setView(next);
  if(viewKey)try{localStorage.setItem(viewKey,next)}catch{}
 }
 const all=salesCards(p.orders,p.inquiries,p.tasks),cards=filterSales(all,{query,manager,attention,actorId:p.actorId}),active=cards.filter(c=>!c.closed),locked=p.busy||moving, editLocked=locked||p.readOnly;
 const inbox=cards.filter(c=>c.inbox),overdue=active.filter(c=>c.due&&Date.parse(c.due)<now).length;
 const moveBoard=(direction:number)=>{const board=boardRef.current;if(board)board.scrollBy({left:direction*Math.max(260,board.clientWidth*.8),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
 const open=(c:SalesCard)=>c.kind==='inquiry'?p.onOpenInquiry(c.id):p.onOpenOrder(c.id);
 function clearDrag(){dragged.current=null;setDrag('');setOver('')}
 function canMove(card:SalesCard,stage:SalesStage){return (card.stage!==stage||card.inbox)&&(card.kind==='order'||stage!=='Выиграна')}
 async function move(card:SalesCard,stage:SalesStage,assigneeId?:string){
  if(editLocked||!canMove(card,stage))return;
  clearDrag();
  if(card.kind==='inquiry'&&candidates(stage).length>1&&!assigneeId){
   setAssignee('');setHandoff({card,stage});return;
  }
  setMoving(true);
  try{
   if(card.kind==='inquiry'){
    const inquiry=p.inquiries.find(i=>i.id===card.id);
    if(inquiry)await p.onMoveInquiry(inquiry,stage,assigneeId);
   }else{
    const order=p.orders.find(o=>o.id===card.id);
    if(order)await p.onMove(order,stage);
   }
  }finally{setHandoff(null);setMoving(false)}
 }
 function card(c:SalesCard){
  const late=!!c.due&&Date.parse(c.due)<now&&!c.closed;
  const draggable=view==='board'&&!editLocked;
  return <article key={c.key} className={'p1-sale-card'+(c.inbox?' is-inbox':'')+(c.key===drag?' is-dragging':'')} draggable={draggable}
   onDragStart={e=>{
    if(!draggable){e.preventDefault();return}
    dragged.current=c;setDrag(c.key);e.dataTransfer.setData('text/plain',c.id);e.dataTransfer.effectAllowed='move';
   }} onDragEnd={clearDrag}>
  <button className="p1-sale-open" disabled={locked} onClick={()=>open(c)} aria-label={'Открыть: '+c.client+' · '+c.title}><div className="p1-sale-meta"><span>{c.inbox?"Входящий лид":c.kind==='inquiry'?c.stage:c.id}</span>{c.inbox&&c.createdAt&&Number.isFinite(Date.parse(c.createdAt))&&<time dateTime={c.createdAt}>{when(c.createdAt)}</time>}{draggable&&<GripVertical size={13} aria-hidden="true"/>}</div><h3>{c.client}</h3><p>{c.title}</p>{c.lastMessage&&<p className="p1-inbox-preview">{c.lastMessage}</p>}<div className="p1-sale-value">{c.kind==='inquiry'?<span className="p1-source-pill">{c.source||'Источник не указан'}{c.status!==c.stage&&c.status!=='Новое'?' · '+c.status:''}</span>:<strong>{c.amount?money(c.amount):'Сумма не указана'}</strong>}{c.priority&&<b>Приоритет</b>}</div></button>
  {c.phone&&<a className="p1-sale-phone" href={'tel:'+c.phone.replace(/[^+\d]/g,'')}><Phone size={13}/>{c.phone}</a>}
  <div className="p1-sale-owner"><UserRound size={13}/>{c.managerName}</div>
  {c.stageAssignee&&<div className="p1-sale-owner"><UserRound size={13}/>Ответственный за этап · {c.stageAssignee}</div>}
  {!c.closed&&<button className={'p1-sale-next '+(late?'is-late':!c.due?'is-missing':'')} disabled={locked||p.readOnly&&c.kind==='order'&&!c.due} onClick={()=>c.kind==='inquiry'?p.onOpenInquiry(c.id):c.due?open(c):p.onTask(c.id)}><Clock3 size={14}/><span><b>{c.next}</b>{c.due&&<small>{when(c.due)}{late?' · просрочено':''}</small>}</span><ChevronRight size={13}/></button>}
  {!p.readOnly&&<button type="button" className="p1-sale-chat" disabled={locked} onClick={()=>open(c)} aria-label={'Чат с клиентом · '+c.client}><MessageCircle size={16}/>Чат с клиентом<ChevronRight size={14}/></button>}
  {c.inbox&&!p.readOnly&&<button type="button" className="p1-sale-accept" disabled={editLocked} onClick={()=>void move(c,'Новая заявка')}>Взять в работу <ArrowRight size={14} aria-hidden="true"/></button>}
  {!p.readOnly&&<label className="p1-sale-stage"><span>Этап</span>
   <select aria-label={'Этап '+(c.kind==='inquiry'?'заявки ':'сделки ')+c.title} disabled={editLocked} value={c.inbox?"":c.stage} onChange={e=>void move(c,e.target.value as SalesStage)}>
    {c.inbox&&<option value="" disabled>Неразобранное</option>}{(c.kind==='inquiry'?inquirySalesStages:salesStages).map(s=><option key={s}>{s}</option>)}
   </select>
  </label>}
 </article>}
 return <section className="p1-sales" aria-label="Воронка продаж">
  <div className="p1-sales-toolbar"><label className="p1-search"><Search size={17}/><input aria-label="Поиск в продажах" placeholder="Клиент, телефон, объект или источник" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Очистить поиск в продажах" onClick={()=>setQuery('')}><X size={15}/></button>}</label>{p.showManagerFilter&&<select aria-label="Менеджер продаж" value={manager} onChange={e=>setManager(e.target.value)}><option value="Все">Все менеджеры</option><option>Мои</option>{p.staff.filter(s=>['director','manager'].includes(s.role)).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}<select aria-label="Следующее действие в продажах" value={attention} onChange={e=>setAttention(e.target.value)}><option value="Все">Все действия</option><option>Сегодня</option><option>Просроченные</option><option>Без следующего действия</option></select><div className="p1-view"><button aria-label="Воронка колонками" aria-pressed={view==='board'} className={view==='board'?'active':''} onClick={()=>chooseView('board')}><LayoutGrid size={17}/><span>Канбан</span></button><button aria-label="Список продаж" aria-pressed={view==='list'} className={view==='list'?'active':''} onClick={()=>chooseView('list')}><List size={18}/><span>Список</span></button></div>{!p.readOnly&&<div className="p1-sales-actions"><button className="p1-primary" disabled={locked} onClick={p.onNewInquiry}><Plus size={17}/>Новый клиент</button><button className="p1-secondary" disabled={locked} onClick={p.onNewDeal}>Новая сделка</button></div>}</div>
  <div className="p1-sales-summary" aria-label="Сводка по текущему фильтру">
   <div className="p1-sales-stat is-inbox"><span>Новые лиды</span><strong>{inbox.length}</strong></div>
   <div className="p1-sales-stat"><span>В работе</span><strong>{active.length-inbox.length}</strong></div>
   <div className="p1-sales-stat"><span>Сумма открытых сделок</span><strong>{money(active.reduce((n,c)=>n+c.amount,0))}</strong></div>
   <div className={'p1-sales-stat'+(overdue?' is-alert':'')}><span>Просроченные действия</span><strong>{overdue}</strong></div>
  </div>
  {view==='board'&&<div className="p1-sales-board-controls"><span>Этапы продаж · {cards.length} карточек</span><div><button type="button" className="p1-icon" aria-label="Прокрутить доску влево" onClick={()=>moveBoard(-1)}><ChevronLeft size={17}/></button><button type="button" className="p1-icon" aria-label="Прокрутить доску вправо" onClick={()=>moveBoard(1)}><ChevronRight size={17}/></button></div></div>}
  {view==='board'?<div ref={boardRef} tabIndex={0} className="p1-sales-board" role="region" aria-label="Этапы воронки продаж">{<section className="p1-sales-column is-inbox" style={{"--stage-color":"#337b70"} as CSSProperties}><header><h2>Неразобранное<span>{inbox.length}</span></h2><p>Входящие заявки</p></header><div className="p1-sales-stack">{inbox.sort((a,b)=>(b.createdAt||"").localeCompare(a.createdAt||"")).map(card)}{!inbox.length&&<p className="p1-sales-column-empty">Нет новых обращений</p>}</div></section>}{salesStages.map((stage,index)=>{const rows=cards.filter(c=>c.stage===stage&&!c.inbox);return <section key={stage} className={'p1-sales-column '+(over===stage?'is-over':'')} style={{'--stage-color':['#71a7c8','#56b8c4','#a1a2d4','#d5ba73','#d7a57a','#83b5ae','#69a28b','#bd8b8b'][index]} as CSSProperties} onDragOver={e=>{if(dragged.current&&!editLocked&&canMove(dragged.current,stage)){e.preventDefault();e.dataTransfer.dropEffect='move';setOver(stage)}}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOver('')}} onDrop={e=>{const card=dragged.current;if(!card||!canMove(card,stage))return;e.preventDefault();void move(card,stage)}}><header><h2>{stage}<span>{rows.length}</span></h2><p>{money(rows.reduce((n,c)=>n+c.amount,0))}</p></header>{index===0&&!p.readOnly&&<button className="p1-sales-quick" disabled={locked} onClick={p.onNewInquiry}><Plus size={15}/>Быстро добавить клиента</button>}<div className="p1-sales-stack">{rows.map(card)}{!rows.length&&<p className="p1-sales-column-empty">{query||manager!=='Все'||attention!=='Все'?'Нет карточек по фильтру':'Карточек пока нет'}</p>}</div></section>})}</div>:<div className="p1-sales-list">{cards.map(c=><div key={c.key}><span className="p1-sale-list-stage">{c.inbox?"Неразобранное":c.stage}</span>{card(c)}</div>)}</div>}
  {!cards.length&&<div className="p1-sales-empty"><p>{all.length?'По этим условиям карточек нет. Сбросьте фильтры.':p.readOnly?'Карточки появятся после назначения обращений и сделок.':'Добавьте первого клиента: имя, телефон и запрос. Он появится в «Неразобранном».'}</p>{all.length>0&&<button className="p1-link" onClick={()=>{setQuery('');setManager('Все');setAttention('Все')}}>Сбросить фильтры<ArrowRight size={14}/></button>}</div>}
  {!p.readOnly&&<p className="p1-sales-hint">Перетащите карточку в нужную колонку или выберите этап в карточке. Для этапа «Выиграна» сначала оформите сделку и укажите сумму договора.</p>}
  {handoff&&<WorkProfileDialog title={'Ответственный за этап «'+handoff.stage+'»'} busy={locked} onClose={()=>setHandoff(null)}>
   <form className="p1-form" onSubmit={e=>{e.preventDefault();if(assignee)void move(handoff.card,handoff.stage,assignee)}}>
    <label>Ответственный<select required value={assignee} disabled={locked} onChange={e=>setAssignee(e.target.value)}>
     <option value="">Выберите сотрудника</option>
     {candidates(handoff.stage).map(member=><option key={member.id} value={member.id}>{member.name} · {member.role==='engineer'?'инженер':'монтаж / замер'}</option>)}
    </select></label>
    <button className="p1-primary" disabled={locked||!assignee}>Перенести и назначить</button>
   </form>
  </WorkProfileDialog>}

 </section>;
}

