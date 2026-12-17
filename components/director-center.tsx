'use client';
import {useEffect,useEffectEvent,useState} from 'react';
import type {directorFigures,directorActions} from '../lib/director-center';
import {ArrowUpRight,RefreshCw} from 'lucide-react';
import DirectorCosts from './director-costs';
import type {CostRow} from '../lib/object-costs';
import DirectorCash from './director-cash';
import type {CashCalendar} from '../lib/cash-calendar';
import DirectorSpeed from './director-speed';
import styles from './director-center.module.css';

type Metrics=ReturnType<typeof directorFigures>&{breakdown?:CostRow[];cash?:CashCalendar;actions?:ReturnType<typeof directorActions>;at:number;risks:string[];conflicts:number;deliveries:number;installations:number;leads:number;overdueTasks:number;bills:number;billTotal:number};
type Destination='Обращения'|'Бухгалтерия'|'Табель сотрудников'|'Монтажники'|'Логистика'|'Системный контроль'|'production'|'tasks'|'late'|'sales';
const money=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
type Group='all'|'shop'|'task'|'bill'|'balance'|'loss'|'late';
const dateLabel=(value:string)=>value.split('-').reverse().join('.');
const taskTime=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
function Priorities({data,go,open}:{data:Metrics;go:(key:Destination)=>void;open:(id:string)=>void}){
 const [filter,select]=useState<Group>('all');
 const [expanded,expand]=useState(false);
 const {delayed,outstanding,overdue,payable}=data.actions!;
 const rows:{group:Group;label:string;name:string;detail:string;act:()=>void}[]=[];
 const add=(group:Group,label:string,name:string,detail:string,act:()=>void)=>rows.push({group,label,name,detail,act});
 for(const p of delayed){
  const shop=p.stage==='Производство';
  add(shop?'shop':'late',shop?'Цех':'Срок объекта',p.title,'Срок объекта '+dateLabel(p.due)+' · просрочка '+p.days+' дн. · '+(shop?'готовность '+p.readiness+'%':p.stage),()=>open(p.id));
 }
 for(const b of payable)add('bill','К оплате','Счёт № '+b.number+(b.title?' · '+b.title:''),money(b.amount)+' · срок оплаты '+dateLabel(b.due),()=>go('Бухгалтерия'));
 for(const t of overdue)add('task','Задача',t.task,(t.title?t.title+' · ':'')+t.person+' · до '+taskTime.format(new Date(t.due))+' МСК',()=>open(t.id));
 for(const p of data.projects)if(p.profit!==null&&p.profit<0)add('loss','Убыток',p.title,'Расчётный результат '+money(p.profit),()=>open(p.id));
 for(const p of outstanding)add('balance','К получению',p.title,'Остаток по договору '+money(p.amount),()=>open(p.id));
 const groups:[Group,string][]=[['all','Срочные'],['shop','Цех'],['late','Другие сроки'],['task','Задачи'],['bill','К оплате'],['loss','Убытки'],['balance','К получению']];
 const matches=(key:Group)=>rows.filter(r=>key==='all'?r.group!=='balance':r.group===key);
 const visible=matches(filter);
 return <div className={styles.focus}>
 <h3>Контроль по объектам</h3>
 <div role="group" aria-label="Отбор по типу отклонения" className={styles.filters}>
 {groups.map(([key,label])=><button type="button" key={key} aria-pressed={key===filter} onClick={()=>{select(key);expand(false)}}>{label} · {matches(key).length}</button>)}
 </div>
 <small>{filter==='balance'?'Остаток без оценки просрочки. Срок платежа клиента не задан.':filter==='bill'?'Утверждённые счета компании с истёкшим сроком оплаты.':filter==='shop'?'Объекты на этапе производства с истёкшим общим сроком.':'Один объект может иметь несколько отклонений.'}</small>
 {!visible.length&&<p>По этому фильтру записей нет</p>}
 {visible.slice(0,expanded?visible.length:4).map((r,i)=><button type="button" className={styles.entry} key={r.group+i} onClick={r.act}>
 <span>{r.label}</span><div><b>{r.name}</b><small>{r.detail}</small></div><ArrowUpRight size={16}/></button>)}
 {visible.length>4&&<button type="button" aria-expanded={expanded} className={styles.more} onClick={()=>expand(!expanded)}>{expanded?'Свернуть':'Показать все · '+visible.length}</button>}
 </div>
}
export default function DirectorCenter({request,go,open}:{request:<T>(path:string,body?:unknown)=>Promise<T>;go:(key:Destination)=>void;open:(id:string)=>void}){
 const [data,set]=useState<Metrics>(),[error,fail]=useState(false),[refresh,update]=useState(0),[pending,busy]=useState(true);
 const read=useEffectEvent(()=>request<Metrics>('director-center'));
 useEffect(()=>{
  let alive=true,running=false;
  async function load(){
   if(running||document.hidden)return;
   running=true;busy(true);
   try{const value=await read();if(alive){set(value);fail(false)}}
   catch{if(alive)fail(true)}
   finally{running=false;if(alive)busy(false)}
  }
  void load();const timer=setInterval(load,60000);
  document.addEventListener('visibilitychange',load);
  return ()=>{alive=false;clearInterval(timer);document.removeEventListener('visibilitychange',load)};
 },[refresh]);
 const d=data;
 const measured=d?.projects.filter(p=>p.profit!==null)??[];
 const losses=measured.filter(p=>p.profit!<0);
 const issues:[string,Destination][]=[];
 if(d){
  if(d.overdueTasks)issues.push(['Просроченные задачи · '+d.overdueTasks,'tasks']);
  if(d.late)issues.push(['Нарушен срок объектов · '+d.late,'late']);
  if(d.bills)issues.push(['Просрочено счетов · '+d.bills+' на '+money(d.billTotal),'Бухгалтерия']);
  if(!d.actions&&d.conflicts)issues.push(['Пересечения выездов · '+d.conflicts,'Монтажники']);
  if(losses.length)issues.push(['Убыточные объекты · '+losses.length,'Бухгалтерия']);
  if(!d.actions)for(const risk of d.risks)issues.push([risk,'Системный контроль']);
 }
 function tile(name:string,value:string|number,hint:string,to:Destination,alert=false){
  return <button type="button" onClick={()=>go(to)} className={alert?styles.alert:''}><span>{name}<ArrowUpRight size={15}/></span><strong>{value}</strong><small>{hint}</small></button>
 }
 return <section className={styles.center} aria-label="Центр генерального директора">
 <header><h2>Центр управления</h2><button disabled={pending} onClick={()=>update(v=>v+1)}><RefreshCw size={14}/>{pending?'Обновление…':d?new Date(d.at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})+' МСК':'Повторить'}</button></header>
 {error&&<p role="alert">Сводка не обновилась. {d?'Показаны предыдущие данные.':''}</p>}
 {d&&<>
 {d.actions&&<div className={styles.warnings}>
 {d.risks.map((risk,i)=><button type="button" key={i} onClick={()=>go('Системный контроль')}>{risk} ↗</button>)}
 {d.conflicts>0&&<button type="button" onClick={()=>go('Монтажники')}>Выезды с пересечениями · {d.conflicts} ↗</button>}
 </div>}
 {d.breakdown&&<DirectorCosts rows={d.breakdown} open={open} save={async body=>{await request('object-cost-save',body);update(v=>v+1)}}/>}
 {d.cash&&<DirectorCash data={d.cash} open={open} accounting={()=>go('Бухгалтерия')} save={async body=>{await request('cash-calendar-save',body);update(v=>v+1)}}/>}
 {d.actions&&<Priorities data={d} go={go} open={open}/>}
 <div className={styles.grid}>
 {tile('Новые заявки',d.leads,'Открыть обращения','Обращения')}
 {tile('Продажи',money(d.revenue),'Договоры с суммой · '+d.contracts,'sales')}
 {tile('Получено',money(d.paid),'По договорам за всё время','Бухгалтерия')}
 {tile('К получению',money(d.balance),'Остаток по договорам','Бухгалтерия')}
 {tile('В производстве',d.production+' об.',d.area.toLocaleString('ru-RU',{maximumFractionDigits:2})+' м² в работе','production')}
 {tile('На смене',d.present,'По отметкам табеля','Табель сотрудников')}
 {tile('Доставки',d.deliveries,'Активные рейсы','Логистика')}
 {tile('Монтажи',d.installations,'Активные выезды без замеров','Монтажники')}
 {tile('Просроченные задачи',d.overdueTasks,'Открыть список','tasks',d.overdueTasks>0)}
 </div>
 <div className={styles.lower}>
 <div><h3>Сроки и финансы</h3>{issues.length?issues.map(([name,to],i)=><button className={styles.risk} key={i} onClick={()=>go(to)}>{name} ↗</button>):<small>Просрочек и расчётных убытков нет</small>}</div>
 <div><h3>Прибыльность объектов</h3>
 <small>После сверки показана чистая прибыль. Оценка до сверки учитывает только себестоимость из карточки или подтверждённые расходы.</small>
 {measured.slice(0,3).map(p=><button key={p.id} onClick={()=>open(p.id)} className={p.profit!<0?styles.risk:''}>{p.title} · {p.verified?'Чистая прибыль':'Оценка'} · {money(p.profit!)} · {p.margin!.toFixed(1)}%</button>)}
 {!d.contracts&&<small>Нет договоров с суммой</small>}
 {d.contracts>0&&<details><summary>Все объекты · {d.contracts} · без данных о затратах {d.contracts-measured.length}</summary>{d.projects.map(p=><button key={p.id} onClick={()=>open(p.id)}>{p.title} · {p.profit===null?'Нет себестоимости':(p.verified?'Чистая прибыль ':'Оценка ')+money(p.profit)+' · '+p.margin!.toFixed(1)+'%'}</button>)}</details>}
 </div></div></>}
 <DirectorSpeed request={request} revision={d?.at??0}/>
 </section>
}
