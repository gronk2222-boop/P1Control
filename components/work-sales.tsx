'use client';
import {useRef,useState,type CSSProperties} from 'react';
import {useWorkClock} from './use-work-clock';
import {ChevronRight,Clock3,GripVertical,LayoutGrid,List,Phone,Plus,Search,UserRound,X} from 'lucide-react';
import s from './work-sales.module.css';
import WorkProfileDialog from './work-profile-dialog';
import {inquirySalesStages,canHandleInquiryStage,salesStages,type SalesStage,type WorkTask} from '../lib/workflow-shared';
import {filterSales,salesCards,type SalesCard,type SalesOrder} from '../lib/sales-board';
import type {InquiryRow} from '../lib/inquiries-shared';
type SalesView='board'|'list';
type Props={readOnly:boolean;rememberView:boolean;showManagerFilter:boolean;orders:SalesOrder[];inquiries:InquiryRow[];tasks:WorkTask[];staff:{id:string;name:string;role:string}[];actorId:string;busy:boolean;onNewInquiry:()=>void;onNewDeal:()=>void;onOpenInquiry:(id:string)=>void;onOpenOrder:(id:string)=>void;onTask:(id:string)=>void;onMove:(order:SalesOrder,stage:SalesStage)=>Promise<unknown>;onMoveInquiry:(inquiry:InquiryRow,stage:SalesStage,assigneeId?:string)=>Promise<unknown>};
const money=(n:number)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(n)+' ₽';
const when=(s:string)=>new Date(s).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});

const colors=['#64748b','#0d9488','#4f46e5','#2563eb','#b7791f','#9333ea','#15803d','#be4453'];
const labels:Partial<Record<SalesStage,string>>={'Новая заявка':'Новые лиды','Согласование':'Переговоры','Договор':'Договор / оплата','Выиграна':'Успешные','Отказ':'Потерянные'};
type Scope='active'|'closed'|'all';
const sourceOf=(value:string)=>{
 const v=value.toLowerCase();
 if(/авито|avito/.test(v))return 'Авито';
 if(/telegram|телеграм/.test(v))return 'Telegram';
 if(/почта|email|e-mail|mail/.test(v))return 'Почта';
 if(/рекомендац/.test(v))return 'Рекомендации';
 if(/звонок|телефон/.test(v))return 'Звонок';
 return value.trim()?'Другие':'Не указан';
};
export default function WorkSales(p:Props){
 const now=useWorkClock(),viewKey=p.rememberView?'p1-sales-view:'+p.actorId:'';
 function storedView():SalesView{try{if(viewKey&&localStorage.getItem(viewKey)==='list')return 'list'}catch{}return 'board'}
 const [query,setQuery]=useState(''),[manager,setManager]=useState('Все'),[attention,setAttention]=useState('Все'),[source,setSource]=useState('Все'),[scope,setScope]=useState<Scope>('active'),[view,setView]=useState<SalesView>(storedView),[drag,setDrag]=useState(''),[over,setOver]=useState(''),[moving,setMoving]=useState(false);
 const dragged=useRef<SalesCard|null>(null);
 const [handoff,setHandoff]=useState<{card:SalesCard;stage:SalesStage}|null>(null),[assignee,setAssignee]=useState('');
 const candidates=(stage:SalesStage)=>p.staff.filter(member=>canHandleInquiryStage(stage,member.role));
 const [currentKey,setCurrentKey]=useState(viewKey);
 if(currentKey!==viewKey){setCurrentKey(viewKey);setView(storedView())}
 function chooseView(next:SalesView){setView(next);if(viewKey)try{localStorage.setItem(viewKey,next)}catch{}}
 const all=salesCards(p.orders,p.inquiries,p.tasks);
 const sources=Array.from(new Set(all.map(c=>sourceOf(c.source)))).sort((a,b)=>a.localeCompare(b,'ru'));
 const baseline=filterSales(all,{query,manager,attention:'Все',actorId:p.actorId},new Date(now)).filter(c=>source==='Все'||sourceOf(c.source)===source);
 const filtered=filterSales(baseline,{query:'',manager:'Все',attention,actorId:p.actorId},new Date(now));
 const active=baseline.filter(c=>!c.closed),closed=baseline.filter(c=>c.closed),cards=filtered.filter(c=>scope==='all'||(scope==='closed')===c.closed);
 const late=(c:SalesCard)=>!c.closed&&!!c.due&&Date.parse(c.due)<now;
 const missing=(c:SalesCard)=>!c.closed&&!c.due;
 const locked=p.busy||moving,editLocked=locked||p.readOnly;
 const stages=salesStages.filter(stage=>scope==='all'||(scope==='closed')===['Выиграна','Отказ'].includes(stage));
 const open=(c:SalesCard)=>c.kind==='inquiry'?p.onOpenInquiry(c.id):p.onOpenOrder(c.id);
 const reset=()=>{setQuery('');setManager('Все');setAttention('Все');setSource('Все')};
 const filteredOn=query||manager!=='Все'||attention!=='Все'||source!=='Все';
 function clearDrag(){dragged.current=null;setDrag('');setOver('')}
 function canMove(card:SalesCard,stage:SalesStage){return card.stage!==stage&&(card.kind==='order'||stage!=='Выиграна')}
 async function move(card:SalesCard,stage:SalesStage,assigneeId?:string){
  if(editLocked||!canMove(card,stage))return;
  clearDrag();
  if(card.kind==='inquiry'&&candidates(stage).length>1&&!assigneeId){setAssignee('');setHandoff({card,stage});return}
  setMoving(true);
  try{
   if(card.kind==='inquiry'){const inquiry=p.inquiries.find(i=>i.id===card.id);if(inquiry)await p.onMoveInquiry(inquiry,stage,assigneeId)}
   else{const order=p.orders.find(o=>o.id===card.id);if(order)await p.onMove(order,stage)}
  }finally{setHandoff(null);setMoving(false)}
 }
 const sum=(rows:SalesCard[])=>rows.reduce((n,c)=>n+c.amount,0);
 function stageSelect(c:SalesCard){
  return !p.readOnly&&<select className={s.stageSelect} aria-label={'Этап '+c.title} disabled={editLocked} value={c.stage} onChange={e=>void move(c,e.target.value as SalesStage)}>
   {(c.kind==='inquiry'?inquirySalesStages:salesStages).map(stage=><option key={stage} value={stage}>{labels[stage]||stage}</option>)}
  </select>
 }
 function nextAction(c:SalesCard){
  return !c.closed&&<button className={s.next+' '+(late(c)?s.late:missing(c)?s.missing:'')} disabled={locked||p.readOnly&&c.kind==='order'&&!c.due} onClick={()=>c.kind==='inquiry'?p.onOpenInquiry(c.id):c.due?open(c):p.onTask(c.id)}><Clock3 size={15}/><span><b>{c.next}</b>{c.due&&<small>{when(c.due)}{late(c)?' · просрочено':''}</small>}</span><ChevronRight size={14}/></button>
 }
 function card(c:SalesCard){
  const draggable=view==='board'&&!editLocked,channel=sourceOf(c.source);
  return <article key={c.key} className={s.card+' '+(c.key===drag?s.dragging:'')} draggable={draggable} onDragStart={e=>{
    if(!draggable){e.preventDefault();return}dragged.current=c;setDrag(c.key);e.dataTransfer.setData('text/plain',c.id);e.dataTransfer.effectAllowed='move'
   }} onDragEnd={clearDrag}>
   <div className={s.cardTop}><span className={s.channel} title={c.source||'Источник не указан'} data-channel={channel}>{channel}</span><span className={s.cardId}>{c.kind==='order'?c.id:'Обращение'}</span>{draggable&&<GripVertical size={15} aria-hidden="true"/>}</div>
   <button className={s.open} disabled={locked} onClick={()=>open(c)} aria-label={'Открыть: '+c.client+' · '+c.title}><h3>{c.client}</h3><p>{c.title}</p></button>
   <div className={s.value}><strong>{c.kind==='order'?(c.amount?money(c.amount):'Без суммы'):'Лид'}</strong>{c.priority&&<span className={s.priority}>Приоритет</span>}{c.kind==='inquiry'&&c.status!==c.stage&&c.status!=='Новое'&&<small>{c.status}</small>}</div>
   <div className={s.contact}>{c.phone&&<a href={'tel:'+c.phone.replace(/[^+\d]/g,'')}><Phone size={13}/>{c.phone}</a>}<span title={c.managerName}><UserRound size={14}/>{c.managerName||'Не назначен'}</span>{c.stageAssignee&&<span title={'Ответственный за этап: '+c.stageAssignee}><UserRound size={14}/>{c.stageAssignee}</span>}</div>
   {nextAction(c)}{stageSelect(c)}
  </article>
 }
 function rowsFor(stage:SalesStage){
  return cards.filter(c=>c.stage===stage).sort((a,b)=>Number(late(b))-Number(late(a))||Number(b.priority)-Number(a.priority)||(Date.parse(a.due)||Infinity)-(Date.parse(b.due)||Infinity))
 }
 return <section className={s.root} aria-label="Воронка продаж">
  <div className={s.metrics}>
   <button className={s.metric} onClick={()=>{setScope('active');setAttention('Все')}}><span>В работе</span><strong>{active.length}</strong><small>лидов и сделок</small></button>
   <div className={s.metric}><span>Сумма в воронке</span><strong>{money(sum(active))}</strong><small>КП и договоры</small></div>
   <button className={s.metric+' '+s.warn} onClick={()=>{setScope('active');setAttention('Просроченные')}}><span>Просроченные</span><strong>{active.filter(late).length}</strong><small>следующие действия</small></button>
   <button className={s.metric} onClick={()=>{setScope('active');setAttention('Без следующего действия')}}><span>Без задачи</span><strong>{active.filter(missing).length}</strong><small>требуют внимания</small></button>
  </div>
  <div className={s.toolbar}>
   <label className={s.search}><Search size={17}/><input aria-label="Поиск в продажах" placeholder="Клиент, телефон, объект" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Очистить поиск" onClick={()=>setQuery('')}><X size={15}/></button>}</label>
   <select aria-label="Источник лида" value={source} onChange={e=>setSource(e.target.value)}><option value="Все">Все источники</option>{sources.map(c=><option key={c}>{c}</option>)}</select>
   {p.showManagerFilter&&<select aria-label="Менеджер продаж" value={manager} onChange={e=>setManager(e.target.value)}><option value="Все">Все менеджеры</option><option>Мои</option>{p.staff.filter(m=>['director','manager'].includes(m.role)).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>}
   <select aria-label="Следующее действие в продажах" value={attention} onChange={e=>setAttention(e.target.value)}><option value="Все">Все действия</option><option>Сегодня</option><option>Просроченные</option><option>Без следующего действия</option></select>
   {filteredOn&&<button className={s.reset} onClick={reset}>Сбросить</button>}
   <div className={s.toolbarActions}><div className={s.toggle}><button aria-label="Воронка колонками" aria-pressed={view==='board'} onClick={()=>chooseView('board')}><LayoutGrid size={18}/></button><button aria-label="Список продаж" aria-pressed={view==='list'} onClick={()=>chooseView('list')}><List size={19}/></button></div>{!p.readOnly&&<><button className={s.secondary} disabled={locked} onClick={p.onNewDeal}>Новая сделка</button><button className={s.primary} disabled={locked} onClick={p.onNewInquiry}><Plus size={17}/>Новый лид</button></>}</div>
  </div>
  <div className={s.subbar}><div className={s.tabs}>{([['active','В работе',active.length],['closed','Завершённые',closed.length],['all','Все',baseline.length]] as const).map(([v,name,count])=><button key={v} aria-pressed={scope===v} onClick={()=>{setScope(v);if(v==='closed')setAttention('Все')}}>{name}<span>{count}</span></button>)}</div><span className={s.summary}>{cards.length} карточек · {money(sum(cards))}</span></div>
  {view==='board'?<div className={s.board} role="region" aria-label="Этапы воронки продаж" tabIndex={0}>{stages.map(stage=>{
   const rows=rowsFor(stage),color=colors[salesStages.indexOf(stage)];
   return <section key={stage} className={s.column+' '+(over===stage?s.over:'')} style={{'--stage-color':color} as CSSProperties} onDragOver={e=>{if(dragged.current&&!editLocked&&canMove(dragged.current,stage)){e.preventDefault();e.dataTransfer.dropEffect='move';setOver(stage)}}} onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))setOver('')}} onDrop={e=>{const c=dragged.current;if(!c||!canMove(c,stage))return;e.preventDefault();void move(c,stage)}}>
    <header className={s.columnHead}><div><h2>{labels[stage]||stage}</h2><span>{rows.length}</span></div><strong>{money(sum(rows))}</strong></header>
    {stage===salesStages[0]&&!p.readOnly&&<button className={s.quick} disabled={locked} onClick={p.onNewInquiry}><Plus size={15}/>Добавить лид</button>}
    <div className={s.stack}>{rows.map(card)}{!rows.length&&<p className={s.empty}>{filteredOn?'Нет по фильтру':'Нет карточек'}</p>}</div>
   </section>
  })}</div>:<div className={s.tableWrap}><table className={s.table}><thead><tr><th>Клиент / запрос</th><th>Источник</th><th>Сумма</th><th>Менеджер</th><th>Этап</th><th>Действие</th></tr></thead><tbody>{cards.map(c=><tr key={c.key}><td><button className={s.open} disabled={locked} onClick={()=>open(c)}><h3>{c.client}</h3><p>{c.title}</p></button>{c.phone&&<a href={'tel:'+c.phone.replace(/[^+\d]/g,'')}>{c.phone}</a>}</td><td><span className={s.channel} data-channel={sourceOf(c.source)} title={c.source}>{sourceOf(c.source)}</span></td><td>{c.amount?money(c.amount):'—'}</td><td>{c.managerName||'Не назначен'}</td><td>{p.readOnly?(labels[c.stage]||c.stage):stageSelect(c)}</td><td>{nextAction(c)||'—'}</td></tr>)}</tbody></table>{!cards.length&&<p className={s.empty}>Нет карточек в этом разделе</p>}</div>}
  {handoff&&<WorkProfileDialog title={'Ответственный за этап «'+handoff.stage+'»'} busy={locked} onClose={()=>setHandoff(null)}>
   <form className="p1-form" onSubmit={e=>{e.preventDefault();if(assignee)void move(handoff.card,handoff.stage,assignee)}}><label>Ответственный<select required value={assignee} disabled={locked} onChange={e=>setAssignee(e.target.value)}><option value="">Выберите сотрудника</option>{candidates(handoff.stage).map(member=><option key={member.id} value={member.id}>{member.name} · {member.role==='engineer'?'инженер':'монтаж / замер'}</option>)}</select></label><button className="p1-primary" disabled={locked||!assignee}>Перенести и назначить</button></form>
  </WorkProfileDialog>}
 </section>
}
