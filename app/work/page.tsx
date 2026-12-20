'use client';
import {classify,stopwatch,timedRequest,type Measurement} from "../../lib/speed-shared";
import {useEffectEvent,useLayoutEffect,useEffect,useRef,useState,type ReactNode} from 'react';

import {useWorkClock} from '../../components/use-work-clock';
import {roleHome,firstSection} from '../../lib/work-home';
import CardDraft from '../../components/card-draft';
import {clearDrafts,draftStore,saveOnce} from '../../lib/work-resilience';
import {startupFetch} from '../../lib/work-startup';
import {Alerts,Dispatch} from '../../components/control-day';
import {ObjectOverview,ObjectTabs,Field,Contact} from '../../components/object-overview';
import {type DirectoryRow} from '../../components/work-company-directory';
import WorkLogin from '../../components/work-login';
import WorkThemeToggle from '../../components/work-theme-toggle';
import type {CaseArea,PartnerCase} from '../../lib/partner-case';
import WorkUpdate from "../../components/work-update";
import WorkApp,{useP1App} from '../../components/work-app';
import useMobileViewport from '../../hooks/use-mobile-viewport';
import {fallbackTab} from '../../lib/work-back';
import useWorkHistory from '../../hooks/use-work-history';
import {validateWorkAttachments} from '../../lib/work-attachments';
import {clientId} from '../../lib/client-id';
import {hasBillingAccess,assignableWorkRoles,canRequestWorkRole,isRequestableWorkRole,requestableWorkRoles,workAccessRole,type RequestableWorkRole} from '../../lib/work-roles';
import {ArrowLeft,Home,ArrowRight,ArrowUpRight,Calculator,CalendarDays,Check,CheckCheck,ChevronRight,ClipboardList,Clock3,Factory,FileSpreadsheet,History,LayoutDashboard,LayoutGrid,List,LockKeyhole,Mail,MapPin,Menu,Monitor,MoreHorizontal,Phone,Plus,RefreshCw,Search,ShieldCheck,SlidersHorizontal,Users,X} from 'lucide-react';
import WorkDisplay from '../../components/work-display';
import WorkNavigation from '../../components/work-navigation';
import WorkRoleView,{type ViewRole} from '../../components/work-role-view';
import {phoneKey, matchesCallbackPeriod, type CallbackPeriod, type InquiryRow} from '../../lib/inquiries-shared';
import WorkAssignments,{draftAssignments,assignmentFields,assignmentPayload,assignmentDisplay,type AssignmentDraft,type AssignmentSource} from '../../components/work-assignments';
import {clientTypes,contactChannels,type ClientType,salesStages,executionStages,isOpenOrder,moscowDay,type WorkflowFields,type WorkTask} from '../../lib/workflow-shared';
import {deferredSection} from '../../components/deferred-section';
import './work.css';
import './work-theme.css';
import './work-partner-object.css';

const DirectorCenter=deferredSection(()=>import("../../components/director-center"));
const CompanyDirectory=deferredSection(async()=>({default:(await import('../../components/work-company-directory')).CompanyDirectory}));
const WorkMarketRates=deferredSection(()=>import('../../components/work-market-rates'));
const WorkPresentations=deferredSection(()=>import('../../components/work-presentations'));
const WorkTimesheet=deferredSection(()=>import('../../components/work-timesheet'));
const WorkWorkshop=deferredSection(()=>import('../../components/work-workshop'));
const ObjectSupplierRequest=deferredSection(()=>import('../../components/object-supplier-request'));
const WorkInstallationObjects=deferredSection(()=>import('../../components/work-installation-objects'));
const ClientRequisites=deferredSection(async()=>({default:(await import('../../components/secretary-file-mail')).ClientRequisites}));
const WorkObjectDocuments=deferredSection(()=>import('../../components/work-object-documents'));
const WorkEngineering=deferredSection(()=>import('../../components/work-engineering'));
const WorkCalendar=deferredSection(()=>import('../../components/work-calendar'));
const WorkPartnerPilot=deferredSection(()=>import('../../components/work-partner-pilot'));
const WorkPrivatePartners=deferredSection(()=>import('../../components/work-private-partners'));
const WorkProcessors=deferredSection(()=>import('../../components/work-processors'));
const WorkDepartments=deferredSection(()=>import('../../components/work-departments'));
const WorkSeo=deferredSection(()=>import('../../components/work-seo'));
const WorkLegal=deferredSection(()=>import('../../components/work-documents'));
const WorkTelegramChat=deferredSection(()=>import('../../components/work-telegram-chat'));
const WorkSecretary=deferredSection(()=>import('../../components/work-secretary'));
const WorkBilling=deferredSection(()=>import('../../components/work-billing'));
const WorkCorporateMail=deferredSection(()=>import('../../components/work-corporate-mail'));
const WorkAccounting=deferredSection(()=>import('../../components/work-accounting'));
const WorkInstallers=deferredSection(()=>import('../../components/work-installers'));
const WorkNotifications=deferredSection(()=>import('../../components/work-notifications'));
const WorkClientConversation=deferredSection(()=>import('../../components/work-client-conversation'));

const WorkOnecDemo=deferredSection(()=>import('../../components/work-onec-demo'));
const WorkPartnerCase=deferredSection(async()=>({default:(await import('../../components/work-partner-case')).WorkPartnerCase}));
const WorkPartnerObject=deferredSection(()=>import('../../components/work-partner-object'));
function CalculatorPlaceholder(){
 const [attempted,setAttempted]=useState(false);
 return <section className="p1-panel">
  <h2>Калькулятор СПК</h2>
  <button type="button" className="p1-primary" onClick={()=>setAttempted(true)}>Рассчитать</button>
  <p className="p1-file-status" role="status">{attempted?'Расчёт пока недоступен':''}</p>
 </section>;
}
const WorkInquiries=deferredSection(()=>import('../../components/work-inquiries'));
const WorkDirectory=deferredSection(async()=>({default:(await import('../../components/work-operations')).WorkDirectory}));
const WorkProcurementPilot=deferredSection(()=>import('../../components/work-procurement-pilot'));
const WorkStock=deferredSection(async()=>({default:(await import('../../components/work-operations')).WorkStock}));
const WorkEquipment=deferredSection(async()=>({default:(await import('../../components/work-operations')).WorkEquipment}));
const WorkCoating=deferredSection(async()=>({default:(await import('../../components/work-operations')).WorkCoating}));
const WorkLogistics=deferredSection(async()=>({default:(await import('../../components/work-operations')).WorkLogistics}));
const WorkProcurementSuppliers=deferredSection(async()=>({default:(await import('../../components/work-procurement-suppliers')).WorkProcurementSuppliers}));
const WorkSales=deferredSection(()=>import('../../components/work-sales'));
const SystemControl=deferredSection(()=>import('../../components/system-control'));
const WorkStorage=deferredSection(()=>import('../../components/work-storage'));
const Marketplace=deferredSection(()=>import('../../components/marketplace'));

type Member={telegramId:string;id:string;name:string;username:string;role:string;status:string;requestedRole:RequestableWorkRole|null};
type Me={member:Member;isOwner:boolean;teamReviewEnabled?:boolean};
type Staff={id:string;name:string;role:string};
type Row=WorkflowFields&Partial<Record<keyof typeof inputFields,string|number>>&AssignmentSource&{batches?:{id:string;quantity:number;at:string}[];missingPack?:string[];updRequest?:{status:string};paymentPlan?:"full"|"split";paidPercent?:number;shipment?:{at:string;by:string;name:string};id:string;title:string;stage:string;due:string;revision:number;client?:string;address?:string;managerName:string;source?:string;system?:string;quantity?:number;area?:number;contract?:number;quote?:number;paid?:number;balance?:number;readiness?:number;technicalTask?:string;assembly?:string;installation?:string;report?:string};
function ReleaseForm({order,disabled,submit}:{order:Row;disabled:boolean;submit:(body:object)=>void}){
 const shipped=(order.batches??[]).reduce((sum,batch)=>sum+batch.quantity,0);
 const remaining=(order.quantity??0)-shipped;
 const [batchId]=useState(()=>clientId());
 if(remaining<1)return null;
 return <form className="p1-form" onSubmit={event=>{
  event.preventDefault();
  const quantity=Number(new FormData(event.currentTarget).get('quantity'));
  if(!window.confirm(`Отпустить ${quantity} шт.? Остаток после отгрузки — ${remaining-quantity} шт.`))return;
  submit({orderId:order.id,revision:order.revision,batchId,quantity});
 }}>
  <label>Количество в партии · осталось {remaining} шт.
   <input type="number" name="quantity" inputMode="numeric" min={1} max={remaining} defaultValue={remaining} required disabled={disabled}/>
  </label>
  <button className="p1-primary" disabled={disabled}>Отпустить из цеха</button>
 </form>;
}
type Task=WorkTask&{assigneeName:string};
type Event={id:string;orderId:string|null;action:string;result:string;at:string;actorName?:string};
type Data={partnerCase?:PartnerCase;syncSales?:boolean;crmLive?:boolean;salesVersion?:number;taskObjects?:Pick<Row,"id"|"title"|"revision">[];pendingWorkshopReceipts?:number;inquiries:InquiryRow[];actor:Staff;orders:Row[];summary:Record<string,number>;staff:Staff[];audit:Event[];timeline:Event[];tasks:Task[];payments:{id:string;orderId:string;amount:number;at:string}[]};
type Tab='Интеграция 1С'|'Табель сотрудников'|'SEO / AI-продвижение'|'Кабинет Феникса'|'Файлы CRM'|'Системный контроль'|'Telegram-чаты'|'Производители алюминиевого профиля'|'Рынок'|'Покупатели'|'Реквизиты'|'Почта'|'Мои заметки'|'Презентации'|'Приложение и вход'|'Партнёры по России'|'Переработчики'|'Маркетинг'|'Юридический отдел'|'Договоры'|'Задачи команды'|'Секретарь'|'Калькулятор'|'Календарь'|'Счета и реквизиты'|'Логистика'|'Водители'|'Счета бригад'|'Замеры'|'Поставщики'|'Материалы'|'Регламент'|'Хранение данных'|'Оборудование'|'Покраска и логистика'|'Справочники'|'Склад'|'Сотрудники'|'Цех'|'Монтаж объектов'|'Инженеры'|'Бухгалтерия'|'Монтажники'|'Обращения'|'Сегодня'|'Сделки'|'Задачи'|'Ещё'|'Клиенты'|'Команда'|'История'|'Биржа СПК';
const labels:Record<string,string>={logistician:'Логист',marketing:'Маркетинг',lawyer:'Юрист',deputy:'Заместитель директора',director:'Руководитель',manager:'Менеджер',engineer:'Инженер',production:'Производство',installer:'Монтажник',accountant:'Бухгалтер',customer:'Заказчик биржи',partner:'Исполнитель биржи',pending:'Ожидает подключения'};
const entrySections:Partial<Record<Tab,{preload:()=>void}>>={
 'Логистика':WorkLogistics,'Сделки':WorkSales,'Юридический отдел':WorkLegal,'Маркетинг':WorkDepartments,
 'Бухгалтерия':WorkAccounting,'Инженеры':WorkEngineering,'Цех':WorkWorkshop,'Монтажники':WorkInstallers,
 'Биржа СПК':Marketplace,'Договоры':WorkLegal,'Календарь':WorkCalendar,'Счета и реквизиты':WorkBilling,
 'Покупатели':WorkProcurementSuppliers,'Поставщики':WorkProcurementSuppliers,'Кабинет Феникса':WorkPartnerPilot
};
function prepareSection(tab:Tab){
 entrySections[tab]?.preload();
}
const sessionKey='p1-work-session-v1';
const accountKey='p1-work-account-v1';
const openRoleKey='p1-work-open-role-v1';
type OpenActor={id:string;role:string;name:string;label:string};
const money=(n=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(n)+' ₽';
const shortDate=(s:string)=>new Date(s.length===10?s+'T12:00:00Z':s).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'Europe/Moscow'});
const timeDate=(s:string)=>new Date(s).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
const nextDeadline=()=>{const d=new Date(Date.now()+86400000);return moscowDay(d)+'T'+new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit',hour12:false}).format(d)};
const inputFields={deliveryMode:'',receiverName:'',receiverPhone:'',installationMode:'',installationFee:'',contactChannel:'unspecified',telegramContact:'',maxContact:'',clientType:'unspecified',title:'',client:'',phone:'',email:'',address:'',system:'',quantity:'1',area:'0',due:moscowDay(new Date(Date.now()+14*86400000)),source:'Telegram',priority:'normal'};
function TaskLink({t,o,fallback,open}:{t:Task;o?:Row;fallback?:string;open:(order:Row)=>void}){
 return <button className="p1-task-content" disabled={!o} onClick={()=>o&&open(o)}><strong>{t.title}</strong><span>{o?.title??fallback} <i>·</i> {t.assigneeName}</span>{t.result&&<p>{t.result}</p>}</button>;
}
function CatalogueLinks({openCatalogue}:{openCatalogue:(catalog:{title:string;route:string})=>Promise<void>}){
 return [
  {route:'glass-catalog',title:'Поставщики стекла',label:'Поставщики стекла',icon:LayoutGrid},
  {route:'fire-door-catalog',title:'Двери металлические противопожарные',label:'Металлические двери',icon:ShieldCheck},
 ].map(catalog=><button key={catalog.route} title={catalog.title} aria-label={catalog.title} onClick={()=>void openCatalogue(catalog)}><catalog.icon size={20}/><span>{catalog.label}</span></button>);
}

export default function Work(){return <Workspace/>}
const partnerTabs=new Set<Tab>(['Сегодня','Ещё','Сделки','Клиенты','Задачи','Календарь','Цех','Оборудование','Монтаж объектов','Обращения']);
type PartnerWorkspace={id:string;name:string};
function Workspace({partner,onExit}:{partner?:PartnerWorkspace;onExit?:()=>void}){
 const [fullPartner,setFullPartner]=useState<PartnerWorkspace|null>(null);
 useMobileViewport();useP1App();
 const token=useRef(''),manualAccount=useRef(''),booted=useRef(false),paymentId=useRef('');
 const currentData=useRef<Data|null>(null);
 const [clientSegment,setClientSegment]=useState<ClientType|'all'>('all');
 const [directory,setDirectory]=useState<{initialKey?:string;title:string;rows:DirectoryRow[]}|null>(null);
 const [menuOpen,setMenuOpen]=useState(false);
 const [demoLogin,setDemoLogin]=useState(false);
 const [accountOpen,setAccountOpen]=useState(false);
 const [sectionQuery,setSectionQuery]=useState('');
 const viewMode=useRef<{role:ViewRole;member:string}>({role:'',member:''}),loadVersion=useRef(0);
 const [viewRole,setViewRole]=useState<ViewRole>(''),[viewMember,setViewMember]=useState('');
 const [me,setMe]=useState<Me|null>(null),[data,setData]=useState<Data|null>(null),[team,setTeam]=useState<(Member&{hasPasswordLogin:boolean;hasPhoneLogin:boolean})[]>([]);

 const [rosterStatus,setRosterStatus]=useState<'waiting'|'ready'|'error'>('waiting');
 const refreshSequence=useRef(0);
 const [requestedRole,setRequestedRole]=useState('');
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[openCabinets,setOpenCabinets]=useState(false),[openActors,setOpenActors]=useState<OpenActor[]>([]),[configured,setConfigured]=useState(true);
 const [tab,setTab]=useState<Tab>('Сегодня'),[selected,setSelected]=useState<string|null>(null),[cardTab,setCardTab]=useState('Обзор'),[search,setSearch]=useState(''),[pipeline,setPipeline]=useState<'sales'|'execution'>('sales'),[stageFilter,setStageFilter]=useState('Все этапы'),[person,setPerson]=useState('Все'),[attention,setAttention]=useState('Все'),[view,setView]=useState<'list'|'board'>('list');
 const [editor,setEditor]=useState<'create'|'details'|null>(null),[form,setForm]=useState(inputFields),[quick,setQuick]=useState(false),[taskComposer,setTaskComposer]=useState(false),[taskOrder,setTaskOrder]=useState(''),[taskTitle,setTaskTitle]=useState(''),[taskDue,setTaskDue]=useState(nextDeadline),[assignee,setAssignee]=useState(''),[taskId,setTaskId]=useState(''),[completing,setCompleting]=useState<Task|null>(null),[result,setResult]=useState(''),[taskFilter,setTaskFilter]=useState('Открытые');
 const [rescheduling,setRescheduling]=useState<Task|null>(null),[newDeadline,setNewDeadline]=useState('');
 const [approvalPhones,setApprovalPhones]=useState<Record<string,string>>({});
 const [quote,setQuote]=useState('0'),[contract,setContract]=useState('0'),[payment,setPayment]=useState(''),[technical,setTechnical]=useState(''),[acceptance,setAcceptance]=useState(''),[note,setNote]=useState(''),[assignments,setAssignments]=useState<AssignmentDraft>(()=>draftAssignments({})),[newRoles,setNewRoles]=useState<Record<string,string>>({});
 const [assignmentBase,setAssignmentBase]=useState(''),[assignmentRevision,setAssignmentRevision]=useState(0),[assignmentConflict,setAssignmentConflict]=useState(false),[assignmentReturn,setAssignmentReturn]=useState<{id:string;title:string;tab:Tab}|null>(null);
 const [callbackSignal,setCallbackSignal]=useState<{period:CallbackPeriod;request:number}>();
 const [inquirySignal,setInquirySignal]=useState(0),[inquiryModal,setInquiryModal]=useState(false),[inquiryOpen,setInquiryOpen]=useState<{id:string;nonce:number}|null>(null);
 function newSalesInquiry(){setSelected(null);setQuick(false);setInquirySignal(v=>v+1)}
 function openSalesInquiry(id:string){setSelected(null);setInquiryOpen({id,nonce:Date.now()})}
 function newInquiry(){setSelected(null);setQuick(false);go('Обращения');setInquirySignal(v=>v+1)}
 const selectedRole=viewRole||me?.member.role||'',role=selectedRole&&selectedRole!=='pending'?workAccessRole(selectedRole):selectedRole,ownerControls=!!me?.isOwner&&!viewRole,displayName=viewRole?(team.find(m=>m.telegramId===viewMember)?.name||'Просмотр интерфейса'):me?.member.name||'',commercial=['director','manager'].includes(role),financial=['director','accountant'].includes(role),external=['customer','partner'].includes(role),marketEnabled=['director','manager','customer','partner'].includes(role);
 const telegramChatAccess=commercial;
 const effectivePipeline=commercial?pipeline:'execution';
 const tasks=data?.tasks||[],orders=data?.orders||[],order=orders.find(o=>o.id===selected),pending=team.filter(m=>m.status==='pending'||m.requestedRole);
 const [dispatchRevision,updateDispatch]=useState(0);
 const samples=useRef<Measurement[]>([]),speedTimer=useRef<number|undefined>(undefined),launchStart=useRef<(()=>number)|null>(null);
 useEffect(()=>()=>window.clearTimeout(speedTimer.current),[]);
 function track(key:Measurement['key'],elapsed:number,ok:boolean){
  if(partner||viewMode.current.role||!Number.isFinite(elapsed))return;
  if(samples.current.length<24)samples.current.push({key,ms:Math.min(180000,Math.max(0,Math.round(elapsed))),ok});
  if(speedTimer.current!==undefined)return;
  speedTimer.current=window.setTimeout(()=>{
   speedTimer.current=undefined;
   const batch=samples.current.splice(0);
   if(!viewMode.current.role&&currentData.current&&batch.length)void rawRequest('speed',{samples:batch}).catch(()=>{});
  },4000);
 }
 async function request<T=unknown>(path:string,body?:unknown,ownerAction=false):Promise<T>{
  const key=classify(path,body);
  if(!key||partner||viewMode.current.role)return rawRequest<T>(path,body,ownerAction);
  return timedRequest(key,()=>rawRequest<T>(path,body,ownerAction),track);
 }
 async function rawRequest<T=unknown>(path:string,body?:unknown,ownerAction=false):Promise<T>{
  const mode=ownerAction&&me?.isOwner&&viewMode.current.role==='engineer'&&(['workshop-contact-save','engineering-file-upload','stock','workshop-receipt-start','stock-file-upload','workshop-receipt-update'].includes(path)||path.startsWith('stock-file/'))
   ? {role:'',member:''} : viewMode.current,accountHeaders:Record<string,string>=mode.role&&!['me','team','status'].includes(path)?{'X-P1-View-Role':mode.role,...(mode.member?{'X-P1-View-Member':mode.member}:{})}:{};
  if(mode.role&&body!==undefined&&path!=='knowledge-search')throw new Error('Режим просмотра: вернитесь в кабинет руководителя для сохранения изменений');
  if(body instanceof FormData)validateWorkAttachments(body.getAll('file').filter((value):value is File=>typeof value!=='string'));
  if(/^tg-\d{1,16}$/.test(manualAccount.current))accountHeaders['X-P1-Expected-Member']=manualAccount.current;
  if(me?.member.id&&(['stock','stock-save','workshop-receipt-start','workshop-receipt-update','stock-file-upload'].includes(path)||path.startsWith('stock-file/')))accountHeaders['X-P1-Expected-Member']=me.member.id;
  const startupRequest=(body===undefined&&['status','me','overview','team','sms-status'].includes(path.split('?')[0]))||path==='auth';
  const transfer=body instanceof FormData||/file|download|export|document|upload|archive|receipt-read/.test(path);
  const limit=startupRequest?(path==='overview?updates=1'?16000:10000):transfer?120000:body===undefined?30000:90000;
  const send=(url:string,init:RequestInit)=>startupFetch(url,init,limit);
  const r=await send('/api/work/'+(partner?'partner-workspace/'+encodeURIComponent(partner.id)+'/':'')+path,{method:body===undefined?'GET':'POST',credentials:'include',headers:{...accountHeaders,...(body===undefined||body instanceof FormData?{}:{'Content-Type':'application/json'}),...(token.current?{Authorization:'Bearer '+token.current}:{})},body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body),cache:'no-store'});
  const isJson=r.headers.get('content-type')?.includes('application/json');
  if(r.ok&&(r.headers.has('content-disposition')||!isJson))return await r.blob() as T;
  const value=isJson?await r.json().catch(()=>null) as {error?:string;code?:string}|null:null;
  if(!r.ok||value===null){
   const fallback=r.status===413?'Файл слишком большой. Выберите файл до 10 МБ.':r.status>=500?'CRM временно недоступна. Попробуйте ещё раз.':'Не удалось выполнить действие. Обновите данные.';
   throw Object.assign(new Error(value?.error||fallback),{status:r.status,code:value?.code});
  }
  if(body!==undefined&&['visit-save','visit-confirm','installer-contact-save','installer-save','logistics-save'].includes(path))updateDispatch(n=>n+1);
  return value as T;
 }
 const [calendarDay,setCalendarDay]=useState<string>();
 const [teamTask,setTeamTask]=useState<{assigneeId?:string;day?:string;id?:string;returnTo?:'Календарь'|'Секретарь'}|null>(null);
 function openTeamTask(day:string,returnTo:'Календарь'|'Секретарь'){
  if(busy)return;
  if(returnTo==='Календарь')setCalendarDay(day);
  if(viewRole){
   if(!me?.isOwner)return;
   void switchView('');
  }
  go('Задачи команды');
  setTeamTask({day,returnTo,assigneeId:viewMember?'tg-'+viewMember:undefined});
 }
 const [workshopTab,setWorkshopTab]=useState<'contacts'|'timesheet'>('contacts');
 const [inquirySlot,setInquirySlot]=useState<HTMLDivElement|null>(null);
 const receiptScreen=useRef('');
 const [receiptCount,setReceiptCount]=useState<number|null>(null);
 const receiptScope=[me?.member.id,me?.member.role,me?.member.status,viewRole,tab].join(':');
 const [receiptOwner,setReceiptOwner]=useState(receiptScope);
 if(receiptScope!==receiptOwner){setReceiptOwner(receiptScope);setReceiptCount(null)}
 const fetchReceiptCount=useEffectEvent(request);
 useEffect(()=>{

  if(!data?.actor.id||me?.member.status!=='active'||partner||!['director','deputy','accountant'].includes(me.member.role)||viewRole)return;
  let current=true;
  async function check(){
   if(document.visibilityState!=='visible')return;
   try{const result=await fetchReceiptCount<{count:number}>('workshop-receipt-summary');if(current)setReceiptCount(result.count);}catch{/* Next refresh can recover. */}
  }
  // The overview already carries the receipt count for the first screen.
  if(receiptScreen.current===data.actor.id||tab!==roleHome(workAccessRole(me.member.role)))void check();
  receiptScreen.current=data.actor.id;
  const timer=window.setInterval(check,20000);
  return ()=>{current=false;window.clearInterval(timer)};
 },[data?.actor.id,me?.member.id,me?.member.role,me?.member.status,partner,viewRole,tab]);
 function enterWorkspace(me:Me){
  setEditor(null);setForm(inputFields);setInquiryModal(false);setInquirySignal(0);setInquiryOpen(null);
  setMenuOpen(false);setAccountOpen(false);setRequestedRole('');
  if(me?.member.status!=='active')return;
  const requested=new URLSearchParams(window.location.search).get('section');
  const localDirector=me.isOwner&&!partner&&['localhost','127.0.0.1','[::1]'].includes(window.location.hostname);
  const next=firstSection(me.member.role,requested||(localDirector?'sales':null),me.isOwner,!!partner);
  prepareSection(next);
  setTab(next);setPipeline('sales');setSelected(null);setPerson('Все');setStageFilter('Все этапы');
 }
 async function refresh(){
  const started=stopwatch();
  const version=loadVersion.current,seq=++refreshSequence.current;
  const m=await request<Me>('me').catch(error=>{
   if(version===loadVersion.current&&seq===refreshSequence.current&&[401,403].includes(error.status)){
    currentData.current=null;setData(null);setMe(null);setTeam([]);setMenuOpen(false);setAccountOpen(false);
   }
   throw error;
  });
  if(version!==loadVersion.current||seq!==refreshSequence.current)return;
  if(m.member.status!=='active'||me?.member.id!==m.member.id||me.member.role!==m.member.role){currentData.current=null;setData(null);}
  const entering=me?.member.id!==m.member.id||me.member.status!==m.member.status||me.member.role!==m.member.role||me.isOwner!==m.isOwner;
  if(entering){launchStart.current=loading?()=>performance.now():started;setTeam([]);enterWorkspace(m)}
  setMe(m);
  if(m.member.status!=='active')return;
  const initial=entering&&!partner&&!viewMode.current.role;
  const sales=initial&&['manager','director','deputy'].includes(m.member.role);
  const dashboard=request<Data>(sales?'overview?startup=1':'overview');
  let rosterRequest:Promise<void>|undefined;
  if(m.isOwner&&!partner){
   if(entering)setRosterStatus('waiting');
   rosterRequest=request<{members:(Member&{hasPasswordLogin:boolean;hasPhoneLogin:boolean})[]}>('team').then(roster=>{
    if(version!==loadVersion.current||seq!==refreshSequence.current)return;
    setTeam(roster.members);setRosterStatus('ready');
   }).catch(()=>{
    if(version!==loadVersion.current||seq!==refreshSequence.current)return;
    setTeam([]);setRosterStatus('error');
   });
  }else setTeam([]);
  const overview=await dashboard;
  if(version!==loadVersion.current||seq!==refreshSequence.current)return;
  if(!partner&&!viewMode.current.role&&(overview.actor.id!==m.member.id||overview.actor.role!==workAccessRole(m.member.role))){
   ++refreshSequence.current;currentData.current=null;setData(null);setMe(null);setTeam([]);
   throw new Error('Аккаунт или роль изменились. Обновите страницу.');
  }
  currentData.current=overview;setData(overview);
  if(!initial)await rosterRequest;
 }
 const recordLaunch=useEffectEvent(()=>{
  if(launchStart.current===null)return;
  track('launch',launchStart.current(),true);
  launchStart.current=null;
 });
 const reportLoaded=useEffectEvent(request);
 useEffect(()=>{
  if(loading||partner||viewRole||me?.member.status!=='active'||!data?.actor.id||
   data.actor.id!==me.member.id||['customer','partner'].includes(me.member.role))return;
  const memberId=data.actor.id;
  const frame=window.requestAnimationFrame(()=>{
   recordLaunch();
   void reportLoaded('workspace-loaded',{memberId,screen:window.innerWidth<=768?'narrow':'wide'}).catch(()=>{ /* Telemetry must not block access. */ });
  });
  return ()=>window.cancelAnimationFrame(frame);
 },[loading,partner,viewRole,me?.member.status,me?.member.role,me?.member.id,data?.actor.id]);
 const fetchSalesUpdates=useEffectEvent(request);
 useEffect(()=>{
  if(!data?.actor.id||me?.member.status!=='active'||viewRole||partner||data.actor.id!==me.member.id)return;
  const pollMail=me.isOwner||me.member.role==='manager'||data.crmLive===true;
  let stopped=false,running=false,timer:number|undefined,last=currentData.current?.salesVersion;
  async function update(){
   const before=currentData.current;
   if(!before||stopped)return;
   const result=await fetchSalesUpdates<{actor:Pick<Staff,'id'|'role'>;inquiries:InquiryRow[];salesVersion?:number}>('overview?updates=1');
   if(stopped||before!==currentData.current||before.actor.id!==result.actor.id||before.actor.role!==result.actor.role)return;
   const merged={...before,inquiries:result.inquiries,salesVersion:result.salesVersion,syncSales:false};
   currentData.current=merged;setData(merged);last=result.salesVersion;
  }
  // Mail and Telegram can each be slow. Neither should hold up the other.
  const firstSync=currentData.current?.syncSales?update().catch(()=>{last=undefined}):Promise.resolve();
  const tick=async()=>{
   if(stopped||running||!pollMail)return;
   running=true;window.clearTimeout(timer);
   let delay=60000;
   try{
    const poll=await fetchSalesUpdates<{delay:number;version:number}>('sales-mail-poll',{});
    if(stopped)return;
    delay=Math.max(2000,Math.min(300000,poll.delay));
    await firstSync;
    if(!stopped&&(last===undefined||last<poll.version))await update();
   }catch{delay=60000}
   finally{running=false;if(!stopped)timer=window.setTimeout(tick,delay)}
  };
  const active=()=>{if(!document.hidden)void tick()};
  if(pollMail){document.addEventListener('visibilitychange',active);void tick()}
  return ()=>{stopped=true;window.clearTimeout(timer);document.removeEventListener('visibilitychange',active)};
 },[data?.actor.id,data?.crmLive,me?.member.id,me?.member.status,me?.member.role,me?.isOwner,viewRole,partner]);
 async function switchView(next:ViewRole,member=''){
  if(!me?.isOwner||busy)return;
  const nextTab=next?roleHome(workAccessRole(next)):'Сегодня';
  prepareSection(nextTab);
  setAccountOpen(false);
  loadVersion.current++;viewMode.current={role:next,member};setViewRole(next);setViewMember(member);setBusy(true);setData(null);currentData.current=null;setSelected(null);setEditor(null);setQuick(false);setTaskComposer(false);setCompleting(null);setRescheduling(null);setCallbackSignal(undefined);setInquiryOpen(null);setInquirySignal(0);setInquiryModal(false);setMenuOpen(false);setError('');setNotice('');setPerson('Все');setStageFilter('Все этапы');setPipeline('sales');setTab(nextTab);
  try{await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 function rememberSession(session:string,account:string){
  token.current=session;manualAccount.current=account;
  try{
   if(session)sessionStorage.setItem(sessionKey,session);else sessionStorage.removeItem(sessionKey);
   if(account)sessionStorage.setItem(accountKey,account);else sessionStorage.removeItem(accountKey);
  }catch{}
 }
 async function signOut(){
  if(openCabinets){await openAsRole('director');return;}
  setBusy(true);setError('');
  try{
   await request('logout',{});clearDrafts();setEditor(null);setInquiryModal(false);
   loadVersion.current++;rememberSession('','signed-out');currentData.current=null;
   setMe(null);setData(null);setTeam([]);setAccountOpen(false);setMenuOpen(false);setNotice('');setSelected(null);setRequestedRole('');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function finishManualSignIn(memberId:string,session=''){
  loadVersion.current++;rememberSession(session,memberId);setError('');setSelected(null);await refresh();
 }
 async function passwordSignIn(login:string,password:string){const m=await request<Me>('password-auth',{login,password});await finishManualSignIn(m.member.id);}
 async function openAsRole(role:string){
  loadVersion.current++;setBusy(true);setError('');setNotice('');setInquirySignal(0);setInquiryOpen(null);setInquiryModal(false);setCallbackSignal(undefined);
  viewMode.current={role:'',member:''};setViewRole('');setViewMember('');setMe(null);setData(null);setTeam([]);setSelected(null);setAccountOpen(false);setMenuOpen(false);
  try{
   const m=await request<Me&{session:string}>('open-session',{role});
   rememberSession(m.session,m.member.id);setRequestedRole('');
   try{sessionStorage.setItem(openRoleKey,role);}catch{}
   await refresh();
  }catch(e){setError((e as Error).message);}
  finally{setBusy(false);setLoading(false);}
 }
 const startSession=useEffectEvent(()=>{if(booted.current)return;booted.current=true;(async()=>{try{
  try{
   const saved=sessionStorage.getItem(sessionKey),account=sessionStorage.getItem(accountKey);
   if(saved&&/^[A-Za-z0-9-]{72}$/.test(saved))token.current=saved;
   if(account&&(account==='signed-out'||/^tg-\d{1,16}$/.test(account)))manualAccount.current=account;
  }catch{}
  if(partner){await refresh();return}
  const settings=await request<{configured:boolean;preview:boolean;openCabinets?:boolean;actors?:OpenActor[];phoneReady?:boolean;partnerDemo?:boolean}>('status?login=1').catch(()=>null);
  if(settings){
   setDemoLogin(settings.partnerDemo===true);
   setConfigured(settings.configured||!!settings.openCabinets);
   if(settings.openCabinets){
    setOpenCabinets(true);
    setOpenActors(settings.actors||[]);
    let role='director';
    try{role=sessionStorage.getItem(openRoleKey)||'director';}catch{}
    if(!settings.actors?.some(actor=>actor.role===role))role='director';
    await openAsRole(role);
    return;
   }
  }
  const session=async()=>{
   if(manualAccount.current!=='signed-out')try{await refresh();}catch(e){if((e as {status?:number}).status!==401)throw e;}
  };
  await session();
 }catch(e){setError((e as Error).message);}finally{setLoading(false);}})();});
 useEffect(()=>{startSession()},[]);
 const [offline,setOffline]=useState(false);
 const recover=useEffectEvent(async()=>{
  if(!me||busy||loading||me.member.status!=='active')return;
  try{await refresh()}catch(e){setError((e as Error).message)}
 });
 useEffect(()=>{
  const lost=()=>setOffline(true);
  const online=()=>{setOffline(false);void recover()};
  if(!navigator.onLine)lost();
  window.addEventListener('offline',lost);window.addEventListener('online',online);
  return ()=>{window.removeEventListener('offline',lost);window.removeEventListener('online',online)};
 },[]);
 const [guardCreate]=useState(()=>saveOnce());
 async function act(action:string,body:unknown,message='Сохранено'){
  async function submit(){
   setBusy(true);setError('');setNotice('');
   try{
    const r=await request(action,body);
    try{await refresh();setNotice(message)}
    catch{setError(message+' Список не обновился. Обновите данные без повторной отправки.')}
    return r;
   }catch(e){setError((e as Error).message);if((e as {status?:number}).status===409)try{await refresh()}catch{}return null}
   finally{setBusy(false)}
  }
  return ['create','inquiry-create','inquiry-convert','inquiry-update'].includes(action)?guardCreate(submit):submit();
 }
 const [measurementOrder,setMeasurementOrder]=useState('');
 const [openNewCrew,setOpenNewCrew]=useState(false);
 const [crewReturn,setCrewReturn]=useState('');
 function openCrewDirectory(orderId:string,create:boolean){go('Монтажники');setMeasurementOrder(orderId);setCrewReturn(orderId);setOpenNewCrew(create);}

 function go(next:Tab){if(partner&&!partnerTabs.has(next)){setError('Этот раздел пока недоступен в кабинете партнёра');return}setSelected(null);setEditor(null);setQuick(false);setTaskComposer(false);setCompleting(null);setRescheduling(null);setMeasurementOrder('');setOpenNewCrew(false);setCrewReturn('');setTeamTask(null);setMenuOpen(false);if(next==='Сделки'&&commercial)setPipeline('sales');setTab(next);setSearch('');setPerson('Все');setTaskFilter('Открытые');setAttention('Все');setStageFilter('Все этапы');setError('');setNotice('');}
 function loadAssignments(o:Row){const draft=draftAssignments(o);setAssignments(draft);setAssignmentBase(JSON.stringify(draft));setAssignmentRevision(o.revision);setAssignmentConflict(false);setError('');}
 function open(o:Row){setSelected(o.id);setCardTab('Обзор');setQuote(String(o.quote||0));setContract(String(o.contract||0));setPayment('');paymentId.current=clientId();setAcceptance(o.report||'');setNote('');setTechnical(role==='production'?o.assembly||'':role==='installer'?o.report||'':o.technicalTask||'');loadAssignments(o);setAssignmentReturn(null);setError('');setNotice('');}
 const assignmentKey=order?order.id+':'+order.revision:'';
 const [lastAssignment,setLastAssignment]=useState('');
 if(lastAssignment!==assignmentKey){
  setLastAssignment(assignmentKey);
  if(order){const latest=draftAssignments(order),snapshot=JSON.stringify(latest);if(snapshot===assignmentBase){setAssignmentRevision(order.revision);setAssignmentConflict(false)}else if(JSON.stringify(assignments)===assignmentBase){loadAssignments(order)}else setAssignmentConflict(true)}
 }
 function openAssignmentTeam(){if(!order||!ownerControls)return;setAssignmentReturn({id:order.id,title:order.title,tab});setSelected(null);go('Команда');}
 function returnToAssignments(){if(!assignmentReturn)return;setTab(assignmentReturn.tab);setSelected(assignmentReturn.id);setCardTab('Работа');setAssignmentReturn(null);setError('');setNotice('');}
 async function saveAssignments(){if(!order||assignmentConflict)return;const payload=assignmentPayload(assignments,role==='director'),revision=assignmentRevision;const result=await act('assign',{orderId:order.id,...payload,revision},'Ответственные сохранены');if(result){const saved=draftAssignments({...order,...payload});setAssignments(saved);setAssignmentBase(JSON.stringify(saved));setAssignmentRevision(revision+1);setAssignmentConflict(false);}}
 const draftScope=me?.member.status==='active'&&!viewRole&&commercial?[partner?.id??'main',me.member.id,me.member.role].join(':'):'';
 const [requestId,setRequestId]=useState('');
 function create(){openDeal(false)}
 function openDeal(fresh:boolean){
  const draft=fresh?null:draftStore(draftScope,'order',inputFields).read();
  setRequestId(draft?.id??clientId());setForm(draft?.form??{...inputFields,due:moscowDay(new Date(now+14*86400000))});setSelected(null);setAssignmentReturn(null);setEditor('create');setQuick(false);setError('');}
 function edit(o:Row){setForm({...inputFields,...Object.fromEntries((Object.keys(inputFields) as (keyof typeof inputFields)[]).map(k=>[k,String(o[k]??inputFields[k])]))});setEditor('details');setError('');}
 function addTask(id=''){setTaskOrder(id||order?.id||orders[0]?.id||'');setTaskTitle('');setTaskDue(nextDeadline());setAssignee(data?.actor.id||'');setTaskId(clientId());setTaskComposer(true);setQuick(false);setError('');}
 async function openCatalogue(catalog:{title:string;route:string}){
  try{setDirectory({title:catalog.title,rows:await request<DirectoryRow[]>(catalog.route+'-rows')})}
  catch(error){setError(error instanceof Error?error.message:'Не удалось открыть справочник')}
 }
 const now=useWorkClock();
 const today=moscowDay(new Date(now));
 const byDeadline=(a:Task,b:Task)=>Date.parse(a.due)-Date.parse(b.due);
 const overdue=(t:Task)=>t.status==='open'&&Date.parse(t.due)<now;
 const dueToday=(t:Task)=>t.status==='open'&&moscowDay(new Date(t.due))===today;
 const taskOrders=[...orders,...(data?.taskObjects??[])];
 const nextTask=(id:string)=>tasks.filter(t=>t.orderId===id&&t.status==='open').sort(byDeadline)[0];
 const activeOrders=orders.filter(isOpenOrder);
 const lateOrders=activeOrders.filter(o=>o.due&&o.due<today);
 const ordersWithoutTasks=activeOrders.filter(o=>!nextTask(o.id));
 const contractBalance=Math.max(0,(data?.summary.contract||0)-(data?.summary.paid||0));
 const attentionOrders=attention==='В работе'?activeOrders:attention==='Без задач'?ordersWithoutTasks:attention==='Просрочены'?lateOrders:orders;
 const orderQuery=search.trim().toLowerCase();
 const searchedOrders=attentionOrders.filter(o=>([o.title,o.client,o.id,o.phone,o.address,o.system].join(' ').toLowerCase().includes(orderQuery)||!!o.phone&&orderQuery.replace(/\D/g,'').length>=3&&phoneKey(o.phone).includes(phoneKey(orderQuery)))&&(!commercial||person==='Все'||person==='Мои'&&o.managerId===data?.actor.id||o.managerId===person));
 const visibleOrders=searchedOrders.filter(o=>stageFilter==='Все этапы'||(effectivePipeline==='sales'?o.salesStage:o.executionStage)===stageFilter);
 const weekEnd=moscowDay(new Date(now+7*86400000));
 const taskViews=[
  {label:'Открытые',matches:(t:Task)=>t.status==='open'},
  {label:'Сегодня',matches:dueToday},
  {label:'Просроченные',matches:overdue},
  {label:'На 7 дней',matches:(t:Task)=>t.status==='open'&&!overdue(t)&&moscowDay(new Date(t.due))<=weekEnd},
  {label:'Выполненные',matches:(t:Task)=>t.status==='done'},
 ];
 const taskAssignees=[...new Map(tasks.map(t=>[t.assigneeId,t.assigneeName])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'ru'));
 const filteredTasks=tasks.filter(t=>[t.title,taskOrders.find(o=>o.id===t.orderId)?.title,t.assigneeName].join(' ').toLowerCase().includes(search.toLowerCase())&&(person==='Все'||t.assigneeId===(person==='Мои'?data?.actor.id:person)));
 const visibleTasks=filteredTasks.filter(taskViews.find(view=>view.label===taskFilter)?.matches??taskViews[0].matches).sort(byDeadline);
 const todayTasks=tasks.filter(dueToday).sort(byDeadline);
 const overdueTasks=tasks.filter(overdue).sort(byDeadline);
 const urgentTasks=[...overdueTasks,...todayTasks.filter(t=>!overdue(t))];
 function showTasks(filter:string){go('Задачи');setTaskFilter(filter);}
 function showCallbacks(period:CallbackPeriod){go('Обращения');setCallbackSignal(previous=>({period,request:(previous?.request??0)+1}));}
 function showOrders(filter:string){go('Сделки');setPipeline('execution');setAttention(filter);}
 const stageOptions=effectivePipeline==='sales'?salesStages:role==='engineer'?executionStages.filter(s=>s!=='Не запущено'):executionStages;
 const salesScreen=tab==='Сделки'&&commercial&&effectivePipeline==='sales';
 const showWorkShortcuts=tab==='Сегодня'||(role==='manager'&&tab==='Сделки');
 const objectDossier=tab==='Сделки'&&!salesScreen&&order&&order.id===data?.partnerCase?.id?data.partnerCase:undefined;
 const title=objectDossier?'Объекты':tab==='Договоры'?'Юридический отдел':tab==='Ещё'?'Все разделы':tab==='Материалы'?'Материалы и закупки':tab==='Цех'?'Сотрудники цеха':tab==='Сделки'?(commercial?(salesScreen?'Продажи':'Исполнение'):'Объекты'):tab;
 const modalActive=accountOpen||inquiryModal||!!(order&&!objectDossier||editor||quick||taskComposer||completing||rescheduling);
 const navigationHistory=useWorkHistory({
  scope:me?.member.status==='active'&&data&&!loading?[partner?.id,me.member.id,me.member.role,viewRole,viewMember].join(':'):null,
  routeKey:[tab,selected??'',editor??'',quick,taskComposer,completing?.id??'',rescheduling?.id??''].join('|'),
  snapshot:{requestId,tab,selected,cardTab,search,pipeline,stageFilter,person,attention,view,taskFilter,clientSegment,editor,quick,taskComposer,form,quote,contract,payment,technical,acceptance,note,assignments,assignmentBase,assignmentRevision,completing:completing?.id??'',rescheduling:rescheduling?.id??''},
  busy,
  extraOpen:menuOpen||inquiryModal,
  closeExtra:()=>{
   if(menuOpen){setMenuOpen(false);return true;}
   if(inquiryModal){Array.from(document.querySelectorAll<HTMLButtonElement>('.p1-overlay button[aria-label*="Закрыть"]')).at(-1)?.click();return true;}
   return false;
  },
  home:()=>{go(fallbackTab(tab,roleHome(role),teamTask?.returnTo));},
  restore:location=>{
   setRequestId(location.requestId);setForm(location.form);setQuote(location.quote);setContract(location.contract);setPayment(location.payment);setTechnical(location.technical);setAcceptance(location.acceptance);setNote(location.note);setAssignments(location.assignments);setAssignmentBase(location.assignmentBase);setAssignmentRevision(location.assignmentRevision);
   setTeamTask(null);setTab(location.tab);setSelected(location.selected);setCardTab(location.cardTab);setSearch(location.search);setPipeline(location.pipeline);setStageFilter(location.stageFilter);setPerson(location.person);setAttention(location.attention);setView(location.view);setTaskFilter(location.taskFilter);setClientSegment(location.clientSegment);setEditor(location.editor);setQuick(location.quick);setTaskComposer(location.taskComposer);
   setCompleting(tasks.find(t=>t.id===location.completing)??null);setRescheduling(tasks.find(t=>t.id===location.rescheduling)??null);setError('');setNotice('');
  },
 });

 function taskRow(t:Task){const o=orders.find(o=>o.id===t.orderId),late=overdue(t),canComplete=role==='director'||t.assigneeId===data?.actor.id||role==='manager'&&t.createdBy===data?.actor.id;return <div className={'p1-task-row '+(t.status==='done'?'is-done':'')} key={t.id}>
  <button className={'p1-task-check '+(late?'late':'')} disabled={busy||t.status==='done'||!canComplete} aria-label={'Выполнить задачу: '+t.title} onClick={()=>{setCompleting(t);setResult('');setError('')}}>{t.status==='done'?<Check size={17}/>:null}</button>
  <TaskLink t={t} o={o} fallback={taskOrders.find(x=>x.id===t.orderId)?.title} open={open}/>
  {canComplete&&t.status==='open'&&<button type="button" className="p1-reschedule" onClick={()=>{setRescheduling(t);setNewDeadline(new Date(Date.parse(t.due)+3*3600000).toISOString().slice(0,16));setError('')}} disabled={busy} aria-label={'Перенести срок: '+t.title}>Перенести</button>}
  <span className={'p1-task-time '+(late?'late':'')}>{t.status==='done'?'Выполнено':timeDate(t.due)}{late&&<small>Просрочено</small>}</span>
 </div>}
 function orderCard(o:Row){const t=nextTask(o.id);return <button className="p1-order-card" key={o.id} onClick={()=>open(o)}><div className="p1-order-top"><span>{o.id}</span>{o.priority==='high'&&<b className="p1-priority">Приоритет</b>}<ChevronRight size={17}/></div><h3>{o.title}</h3>{!!o.missingPack?.length&&<span className="p1-error">Комплект неполный · {o.missingPack.length} позиций ожидают</span>}<p>{role==='engineer'?o.address||'Адрес объекта пока не указан':o.client||o.system||'Объект компании'}</p><div className="p1-stage-pair">{commercial&&<span>{o.salesStage}</span>}{o.executionStage!=='Не запущено'&&<span className="execution">{o.executionStage}</span>}</div><div className={'p1-next-task '+(!t&&isOpenOrder(o)?'missing':'')}><Clock3 size={14}/><span>{t?t.title:isOpenOrder(o)?'Нет следующей задачи':'Работа завершена'}</span></div><div className="p1-order-bottom"><span className={o.due<moscowDay()&&isOpenOrder(o)?'late':''}>{shortDate(o.due)}</span><strong>{financial?(o.contract?money(o.contract):o.quote?money(o.quote):'На расчёте'):(o.readiness||0)+'% готово'}</strong></div></button>}
 const engineeringAccess=['director','engineer','production'].includes(role);
 const supplierAccess=ownerControls||!viewRole&&(selectedRole==='deputy'||role==='accountant');
 const accountingAccess=['director','accountant'].includes(role);
 const legalAccess=['director','lawyer','accountant','manager'].includes(role);
 const equipmentAccess=['director','engineer'].includes(role),coatingAccess=['director','manager','engineer'].includes(role);
 const logisticsAccess=coatingAccess||['logistician','installer','production'].includes(role);
 const directoryAccess=['director','manager','engineer','production','installer','accountant'].includes(role);
 const stockAccess=['director','engineer','production','accountant'].includes(role);
 const clientAccess=commercial||role==='accountant';
 const objectsTab:Tab=role==='engineer'?'Инженеры':'Сделки';
 const hasObjectWorkspace=!['lawyer','marketing'].includes(role);
 const homeTab=roleHome(role), tasksTab=hasObjectWorkspace?'Задачи':'Задачи команды';
 const installerAccess=supplierAccess||role==='engineer';
 const workshopAccess=['director','accountant','engineer','production'].includes(role),installationAccess=['director','manager','engineer','installer'].includes(role),historyAccess=role!=='engineer';
 const dossier=data?.partnerCase;
 const dossierOrder=orders.find(o=>o.id===dossier?.id);
 const sectionByArea:Record<CaseArea,Tab>={sales:'Сделки',engineering:'Инженеры',purchase:equipmentAccess?'Материалы':'Поставщики',stock:'Склад',production:'Цех',accounting:'Бухгалтерия',logistics:'Логистика',installation:'Монтаж объектов'};
 const areaBySection:Partial<Record<Tab,CaseArea>>={Склад:'stock',Материалы:'purchase',Поставщики:'purchase',Цех:'production',Логистика:'logistics','Монтаж объектов':'installation',Монтажники:'installation'};
 const allowedAreas:Record<CaseArea,boolean>={sales:commercial,engineering:engineeringAccess,purchase:equipmentAccess||supplierAccess,stock:stockAccess,production:workshopAccess,accounting:accountingAccess,logistics:logisticsAccess,installation:installationAccess};
 function casePanel(area:CaseArea,expanded=false,inOrder=false){
  if(!dossier||!allowedAreas[area])return null;
  return <WorkPartnerCase key={dossier.id+area} dossier={dossier} area={area} expanded={expanded}
   onObject={!inOrder&&dossierOrder?()=>{go('Сделки');setPipeline('execution');open(dossierOrder)}:undefined}
   onNavigate={next=>{if(allowedAreas[next])go(sectionByArea[next])}} canNavigate={next=>allowedAreas[next]}/>;
 }
 const sections: {title:string;items:{id:Tab;label:string;icon:typeof LayoutDashboard;show:boolean;count?:number}[]}[]=[
  {title:'Рабочий день',items:[
   {id:'Telegram-чаты',label:'Telegram-чаты',icon:Mail,show:telegramChatAccess},
   {id:'Мои заметки',label:'Мои заметки',icon:ClipboardList,show:!external&&!viewRole},
   {id:'Секретарь',label:'Секретарь',icon:ClipboardList,show:!external},
   {id:'Задачи команды',label:'Задачи команды',icon:CheckCheck,show:!external},
   {id:'Калькулятор',label:'Калькулятор СПК',icon:Calculator,show:!external&&role!=='engineer'},
   {id:'Календарь',label:'Календарь',icon:CalendarDays,show:true},
   {id:'Сегодня',label:'Сегодня',icon:LayoutDashboard,show:true},
   {id:'Задачи',label:'Задачи',icon:CheckCheck,show:hasObjectWorkspace,count:data?.summary.overdue},
   {id:objectsTab,label:commercial?'Продажи · канбан':role==='engineer'?'Объект':'Мои объекты',icon:LayoutGrid,show:hasObjectWorkspace},
   {id:'Обращения',label:'Обращения',icon:Phone,show:commercial},
   {id:'Клиенты',label:'Клиенты',icon:Users,show:clientAccess},
  ]},
  {title:'Производство и поставки',items:[
   {id:'Материалы',label:'Материалы и закупки',icon:ClipboardList,show:equipmentAccess},
   {id:'Инженеры',label:'Инженеры',icon:SlidersHorizontal,show:engineeringAccess&&role!=='engineer'},
   {id:'Табель сотрудников',label:'Табель сотрудников',icon:CalendarDays,show:accountingAccess},
   {id:'Цех',label:'Сотрудники цеха',icon:Factory,show:workshopAccess},
   {id:'Оборудование',label:'Оборудование',icon:Factory,show:equipmentAccess},
   {id:'Склад',label:'Склад и накладные',icon:FileSpreadsheet,show:stockAccess},
   {id:'Логистика',label:'Логистика',icon:MapPin,show:logisticsAccess},
   {id:'Водители',label:'Водители и перевозчики',icon:Users,show:directoryAccess},
   {id:'Покраска и логистика',label:'Покраска',icon:MapPin,show:coatingAccess},
   {id:'Монтаж объектов',label:'Монтаж объектов',icon:MapPin,show:installationAccess},
   {id:'Замеры',label:'Замеры',icon:CalendarDays,show:installerAccess},
   {id:'Монтажники',label:role==='installer'?'Мои выезды':'Монтажники и выезды',icon:Users,show:installerAccess||role==='installer'},
   {id:'Производители алюминиевого профиля',label:'Производители алюминиевого профиля',icon:Factory,show:directoryAccess},
   {id:'Поставщики',label:'Поставщики',icon:Users,show:supplierAccess},
   {id:'Покупатели',label:'Покупатели',icon:Users,show:supplierAccess},
   {id:'Справочники',label:'Справочники',icon:Users,show:directoryAccess},
  ]},
  {title:'Управление',items:[
   {id:'Презентации',label:'Презентации',icon:FileSpreadsheet,show:!external},
   {id:'Рынок',label:'Рынок · металлы и валюты',icon:LayoutGrid,show:!external},
   {id:'Приложение и вход',label:'Приложение и вход',icon:Monitor,show:!viewRole},
   {id:'Маркетинг',label:'Маркетинг',icon:LayoutGrid,show:['director','marketing'].includes(role)},
   {id:'SEO / AI-продвижение',label:'SEO / AI-продвижение',icon:LayoutGrid,show:['director','marketing'].includes(role)},
   {id:'Кабинет Феникса',label:'Кабинет Феникса',icon:Users,show:ownerControls},
   {id:'Партнёры по России',label:'Партнёры РФ',icon:Users,show:role==='director'&&!viewRole},
   {id:'Переработчики',label:'Переработчики РФ',icon:Factory,show:role==='director'&&!viewRole},
   {id:'Юридический отдел',label:'Юридический отдел',icon:ShieldCheck,show:legalAccess},
   {id:'Интеграция 1С',label:'Интеграция 1С',icon:FileSpreadsheet,show:!external&&role==='director'&&!viewRole},
   {id:'Реквизиты',label:'Реквизиты',icon:FileSpreadsheet,show:!external},
   {id:'Почта',label:'Почта',icon:Mail,show:!external},
   {id:'Счета и реквизиты',label:'Счета и реквизиты',icon:FileSpreadsheet,show:hasBillingAccess(role)},
   {id:'Счета бригад',label:'Счета монтажных бригад',icon:FileSpreadsheet,show:accountingAccess},
   {id:'Бухгалтерия',label:'Бухгалтерия',icon:FileSpreadsheet,show:accountingAccess},
   {id:'Сотрудники',label:'Сотрудники',icon:Users,show:['director','accountant'].includes(role)},
   {id:'Команда',label:'Команда и доступы',icon:ShieldCheck,show:ownerControls,count:pending.length},
   {id:'История',label:'История действий',icon:History,show:historyAccess},
   {id:'Регламент',label:'Как работаем',icon:ClipboardList,show:true},
   {id:'Системный контроль',label:'Системный контроль',icon:ShieldCheck,show:ownerControls},
   {id:'Файлы CRM',label:'Файлы CRM',icon:FileSpreadsheet,show:!external&&!viewRole},
   {id:'Хранение данных',label:'Хранение данных',icon:ShieldCheck,show:ownerControls},
   {id:'Биржа СПК',label:'Биржа СПК',icon:Users,show:marketEnabled},
  ]},
 ];
 const actualRole=viewRole||me?.member.role||role;
 const preferred:Tab[]=actualRole==='marketing'?['Маркетинг','SEO / AI-продвижение','Задачи команды','Календарь','Юридический отдел','Счета и реквизиты','Секретарь']:actualRole==='lawyer'?['Юридический отдел','Задачи команды','Календарь','Поставщики','Счета и реквизиты','Секретарь']:actualRole==='engineer'?['Материалы','Инженеры','Покраска и логистика','Логистика','Склад','Поставщики']:actualRole==='accountant'?['Бухгалтерия','Юридический отдел','Счета и реквизиты','Склад','Монтажники','Календарь']:actualRole==='installer'?['Монтажники','Календарь','Логистика','Счета и реквизиты','Задачи команды','Поставщики']:actualRole==='production'?['Цех','Инженеры','Склад','Оборудование','Материалы','Календарь']:['Сделки','Материалы','Юридический отдел','Логистика','Календарь','Калькулятор'];
 if(role==='logistician')for(const group of sections)for(const item of group.items)item.show&&=['Логистика','Календарь','Секретарь','Мои заметки'].includes(item.id);
 if(partner)for(const group of sections)for(const item of group.items)item.show&&=partnerTabs.has(item.id);
 const availableSections=sections.flatMap(g=>g.items).filter(i=>i.show);
 const homeShortcuts=([...(supplierAccess?['Поставщики','Покупатели'] as const:[]),...(!external?['Интеграция 1С','Реквизиты','Почта'] as const:[]),...preferred,...(['Производители алюминиевого профиля','Партнёры по России','Переработчики'] as const)]).filter(id=>id!=='Календарь').map(id=>availableSections.find(i=>i.id===id)).filter((i):i is typeof availableSections[number]=>!!i);
 const sectionAliases:Record<string,string>={'Реквизиты':'инн кпп банк расчётный счет реквизиты компании','Почта':'email отправить письмо клиенту','Юридический отдел':'документы договор договоры акты nda кп','Материалы':'закупки закупка заявки расходники','Склад':'товары остатки накладные приход','Счета и реквизиты':'оплата банк инн счёт счет','Покраска и логистика':'покраска ral цвет предложения','Цех':'работники сотрудники производство завод','Инженеры':'чертежи раскрой спецификации каталоги профиль системы','Переработчики':'архив заводы компании','Партнёры по России':'партнеры личные nda','Монтажники':'бригады исполнители выезды','Замеры':'замерщики выезд','Календарь':'напоминания события сроки','Секретарь':'бот голос поручения'};
 function sectionButtons(query=''){
  return sections.map(({title,items})=>{const visible=items.filter(item=>item.show&&(!query||[item.label,title,item.id,sectionAliases[item.id]].join(' ').toLowerCase().includes(query.trim().toLowerCase())));return !!visible.length&&<section key={title} className="p1-nav-group" aria-label={title}>
   <h2>{title}</h2>{visible.map(({id,label,icon:Icon,count})=><button key={id} aria-current={tab===id?'page':undefined} className={tab===id?'active':''} onClick={()=>go(id)}><Icon size={19}/><span>{label}</span>{!!count&&<em>{count}</em>}</button>)}
  </section>});
 }
 const canChooseRole=me?.member.status==='active'&&canRequestWorkRole(me.member.role)&&!viewRole;
 const currentRequestableRole=isRequestableWorkRole(me?.member.role)?me.member.role:'';
 const roleChoice=requestedRole||me?.member.requestedRole||currentRequestableRole;
 const openSales=me?.member.role==='manager'&&roleChoice==='manager'&&!me.member.requestedRole;
 function openAccount(){setMenuOpen(false);setError('');setNotice('');setRequestedRole('');setAccountOpen(true);}
 async function submitRoleRequest(role:RequestableWorkRole|null){
  const result=await act('role-request',{role},role===null||role===me?.member.role?'Запрос отменён':'Запрос роли отправлен руководителю');
  if(result)setRequestedRole('');
 }
 const roleForm=me&&<form className="p1-form" onSubmit={async event=>{
  event.preventDefault();
  if(openSales){setAccountOpen(false);go('Сделки');return;}
  if(!isRequestableWorkRole(roleChoice))return;
  await submitRoleRequest(roleChoice);
 }}>
  <label>Рабочая роль<select value={roleChoice} onChange={event=>setRequestedRole(event.target.value)} required>
   <option value="" disabled>Выберите роль</option>
   {requestableWorkRoles.map(value=><option key={value} value={value}>{labels[value]}{me.member.role===value?' · текущая роль':''}</option>)}
  </select></label>
  <button className="p1-primary" disabled={busy||!roleChoice||!openSales&&roleChoice===(me.member.requestedRole??me.member.role)}>
   {openSales?'Открыть продажи':roleChoice===me.member.role?'Оставить текущую роль':'Отправить на подтверждение'}
  </button>
  {canChooseRole&&me.member.requestedRole&&<button className="p1-link" type="button" disabled={busy} onClick={()=>void submitRoleRequest(null)}>Отозвать запрос роли</button>}
 </form>;
 const navigation=<>{canChooseRole&&<button onClick={openAccount}><Users size={19}/>Рабочая роль</button>}{sectionButtons()}{['director','manager','engineer'].includes(role)&&<a className="p1-knowledge-nav" href="https://proizvodstvo1.online/knowledge/" target="_blank" rel="noopener noreferrer">Институт СПК</a>}</>;
 if(!me&&!openCabinets&&!partner)return <WorkLogin loading={loading} demo={demoLogin} error={error} onLogin={passwordSignIn}/>;
 if(fullPartner&&!partner)return <Workspace key={fullPartner.id} partner={fullPartner} onExit={()=>setFullPartner(null)}/>;
 if(tab==='Кабинет Феникса'&&ownerControls&&me?.member.status==='active')return <main className="p1-app phoenix-workspace"><button className="p1-primary" onClick={()=>setFullPartner({id:'phoenix',name:'Феникс'})}>Открыть рабочий кабинет руководителя Феникса</button><WorkPartnerPilot request={request} onExit={()=>go('Партнёры по России')}/></main>;
 return <div className={'p1-app'+(salesScreen&&me?.member.status==='active'?' p1-sales-workspace':'')+(role==='manager'?' p1-is-manager':'')}>
 <div className="p1-layout" inert={modalActive}>
 <WorkNavigation open={menuOpen} onClose={()=>setMenuOpen(false)}><a className="p1-brand" href="/work"><span>P1</span><div><b>CONTROL</b><small>ПРОИЗВОДСТВО №1</small></div></a><div className="p1-workspace"><span className="dot"/>Рабочее пространство</div>{me?.member.status==='active'&&<nav>{external?<><button className={tab==='Биржа СПК'?'active':''} onClick={()=>go('Биржа СПК')}><Users size={19}/>Биржа СПК</button><button onClick={()=>go('Календарь')}>Календарь</button>{role==='partner'&&<button onClick={()=>go('Счета и реквизиты')}>Счета и реквизиты</button>}</>:navigation}</nav>} <div className="p1-sidebar-foot"><ShieldCheck size={18}/><p>Доступ по рабочей роли</p>{me&&<div className="p1-user"><span>{(displayName||me.member.name)[0]}</span><div><b>{displayName}</b><small>{labels[selectedRole]}</small></div></div>}{me?.member.status==='active'&&!viewRole&&!openCabinets&&<button className="p1-secondary p1-signout" onClick={signOut}>Выйти из CRM</button>}</div></WorkNavigation>
 <main className="p1-main" inert={menuOpen}>{partner&&<button className="p1-secondary" onClick={onExit}>Выйти из кабинета партнёра</button>}
 {openCabinets&&<div className="p1-preview p1-open-cabinets"><span>Локальный открытый кабинет · только просмотр · выбор роли</span><label>Посмотреть как <select aria-label="Рабочая роль кабинета" disabled={busy||loading} value={me?.member.role||'director'} onChange={event=>void openAsRole(event.target.value)}>{(openActors.length?openActors:[{id:'91001',role:'director',name:'Руководитель',label:'Руководитель'}]).map(actor=><option key={actor.role} value={actor.role}>{actor.label||actor.name}</option>)}</select></label></div>}

 {!partner&&!loading&&!openCabinets&&<WorkUpdate busy={busy||offline||modalActive} settings={tab==='Приложение и вход'&&me?.member.status==='active'}/>}
 {offline&&<p className="p1-error" role="status">Нет сети. Данные могут устареть. При восстановлении связи CRM обновит данные без повторной отправки изменений.</p>}
 <div className="p1-topbar">{me?.member.status==='active'&&<button className="p1-menu-toggle" aria-label="Открыть меню" aria-expanded={menuOpen} aria-controls="p1-work-menu" onClick={()=>setMenuOpen(true)}><Menu size={19}/><span>Меню</span></button>}<span><strong className="p1-company-mark">{partner?.name||'Производство №1'}</strong> <ChevronRight size={13}/><b>{me?.member.status==='active'?title:'Вход'}</b></span><div>{me&&!viewRole?<button className={'p1-account-toggle'+(role==='director'?' p1-lead-account':'')} aria-label={'Аккаунт · '+labels[me.member.role]} onClick={openAccount}><span className="p1-account-emblem" aria-hidden="true">{role==='director'?<ShieldCheck size={14}/>:<Users size={14}/>}</span><span>{labels[me.member.role]}</span><ChevronRight size={13} aria-hidden="true"/></button>:viewRole?<span>{labels[viewRole]}</span>:null}<WorkThemeToggle/><button className="p1-icon" aria-label="Обновить данные" disabled={busy||!me} onClick={()=>refresh().catch(e=>setError(e.message))}><RefreshCw size={17}/></button></div></div>
 {me?.member.status==='active'&&<nav className="p1-location-bar" aria-label="Навигация по CRM">
  <button className="p1-secondary" disabled={busy} onClick={navigationHistory.back}><ArrowLeft size={17}/>Назад</button>
  <button className="p1-secondary p1-nav-accent" aria-current={tab===homeTab?'page':undefined} disabled={busy} onClick={()=>go(homeTab)}><Home size={17}/>Главная</button>
  {commercial&&<button className="p1-secondary p1-nav-accent" aria-current={tab==='Сделки'&&!salesScreen?'page':undefined} onClick={()=>{go('Сделки');setPipeline('execution')}}><Factory size={17}/>Объекты</button>}
  {commercial&&<button className="p1-secondary p1-nav-accent" aria-current={salesScreen?'page':undefined} disabled={busy} onClick={()=>{setPipeline('sales');go('Сделки')}}><LayoutGrid size={17}/>Продажи</button>}<button className="p1-secondary p1-nav-accent" aria-current={tab==='Ещё'?'page':undefined} disabled={busy} onClick={()=>go('Ещё')}><LayoutGrid size={17}/>Все разделы</button>{!viewRole&&<button className="p1-secondary p1-shortcut-login" disabled={busy} onClick={()=>go('Приложение и вход')}><Monitor size={17}/>Вход в ярлык</button>}{!external&&<button className="p1-secondary p1-market-shortcut p1-nav-accent" aria-current={tab==='Рынок'?'page':undefined} disabled={busy} onClick={()=>go('Рынок')}><LayoutGrid size={17}/>Рынок</button>}
 </nav>}
 {me?.isOwner&&me.member.status==='active'&&(tab==='Сегодня'||tab==='Команда'||!!viewRole)&&<WorkRoleView role={viewRole} member={viewMember} members={team} busy={busy} onChange={switchView}/>}

 {me?.member.status==='active'&&<header className={'p1-heading'+(showWorkShortcuts?' p1-work-shortcut-heading':'')}><div><div className="p1-eyebrow">{tab==='Сегодня'?new Date().toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Moscow'}):''}</div><h1>{me?.member.status==='active'?title:'Ваш рабочий кабинет'}</h1><p>{objectDossier?'':tab==='Сегодня'?'Задачи, сроки и быстрые действия.':tab==='Сделки'?(commercial?'Клиенты, этапы и следующие действия.':'Объекты в исполнении, адреса и рабочие документы.'):tab==='Задачи'?'Договорённости с исполнителем и сроком.':''}</p></div><div className="p1-heading-actions">{showWorkShortcuts&&!objectDossier&&<>
  <button className="p1-primary" disabled={busy} onClick={()=>go('Календарь')}><CalendarDays size={17}/>Календарь</button>
  {telegramChatAccess&&<button className="p1-primary p1-telegram-shortcut" disabled={busy} onClick={()=>go('Telegram-чаты')}><Mail size={17}/>Telegram-чаты</button>}
  {!external&&<button className="p1-primary" disabled={busy} onClick={()=>go('Секретарь')}><ClipboardList size={17}/>Секретарь</button>}
 </>}{me?.member.status==='active'&&!external&&!salesScreen&&!objectDossier&&hasObjectWorkspace&&['Сегодня','Сделки','Задачи','Обращения'].includes(tab)&&<button className="p1-primary p1-desktop-add" disabled={busy} onClick={()=>tab==='Обращения'?newInquiry():tab==='Задачи'?addTask():commercial?create():addTask()}><Plus size={18}/>{tab==='Обращения'?'Записать звонок':tab==='Задачи'?'Новая задача':commercial?'Новая сделка':'Новая задача'}</button>}</div></header>}
 {error&&!modalActive&&<div className="p1-error" role="alert">{error}</div>}{notice&&!modalActive&&<div className="p1-success" role="status"><Check size={17}/>{notice}</div>}
 {loading?<Empty title={openCabinets?'Открываем кабинет…':'Проверяем вход…'} action={<button className="p1-link" onClick={()=>window.location.reload()}>Повторить загрузку</button>}/>:!configured&&!openCabinets?<Empty title="Подключение готовится" text="Вход команды ещё не включён руководителем." icon={<LockKeyhole/>}/>:!me&&openCabinets?<Empty title="Не удалось открыть кабинет" text={error||'Выберите роль ещё раз.'} action={<button className="p1-primary" disabled={busy} onClick={()=>void openAsRole('director')}>Открыть как руководитель</button>}/>:!me?<WorkLogin loading={false} demo={demoLogin} error={error} onLogin={passwordSignIn}/>:me.member.status!=='active'?<section className="p1-login"><ShieldCheck size={42}/>
  <h2>{me.member.requestedRole?'Ожидаем подтверждения':'Выберите рабочую роль'}</h2>
  <p>{me.member.requestedRole?<><strong>{labels[me.member.requestedRole]}</strong> · заявка у руководителя.</>:'Выберите свой кабинет. После подтверждения руководителем здесь откроются ваши рабочие разделы.'}</p>
  {roleForm}
  <div className="p1-action-row"><button className="p1-secondary" disabled={busy} onClick={()=>refresh().catch(e=>setError(e.message))}>Проверить доступ <RefreshCw size={17}/></button><button className="p1-link" disabled={busy} onClick={signOut}>Выйти</button></div>
 </section>:data&&<>
 {ownerControls&&!partner&&rosterStatus==='error'&&<p role="alert">Список сотрудников не загрузился. <button className="p1-link" disabled={busy} onClick={()=>refresh().catch(e=>setError(e.message))}>Повторить</button></p>}
 {ownerControls&&!partner&&<Alerts key={data.actor.id} request={request}/>}
 {!external&&!partner&&tab===homeTab&&<>
 {ownerControls&&role==='director'&&<DirectorCenter request={request} open={id=>{const row=orders.find(o=>o.id===id);if(row)open(row);else setError('Обновите список объектов')}} go={key=>{
  if(key==='tasks')showTasks('Просроченные');
  else if(key==='late')showOrders('Просрочены');
  else if(key==='sales')go('Сделки');
  else if(key==='production'){showOrders('В работе');setStageFilter('Производство')}
  else go(key);
 }}/>}
 <section className="p1-day">
 <h2>{ownerControls?'Быстрые действия':role==='director'?'Центр управления':role==='engineer'?'Сегодня в цехе':'Мой рабочий день'}</h2>
 <div className="p1-day-grid">
 {role==='director'&&<button className={lateOrders.length?'late':''} onClick={()=>showOrders('Просрочены')}><b>{lateOrders.length}</b>Срок объекта прошёл</button>}
 {role==='manager'&&<button onClick={()=>showCallbacks('На сегодня')}>Перезвонить сегодня</button>}
 {hasObjectWorkspace&&role!=='director'?<>
 <button onClick={()=>showTasks('Сегодня')}><b>{todayTasks.length}</b>На сегодня</button>
 <button className={overdueTasks.length?'late':''} onClick={()=>showTasks('Просроченные')}><b>{overdueTasks.length}</b>Просрочено</button>
 </>:role!=='director'&&<button onClick={()=>go('Задачи команды')}>Задачи отдела</button>}
 {accountingAccess&&<button onClick={()=>go('Табель сотрудников')}>Табель сотрудников</button>}
 {stockAccess&&['director','accountant'].includes(role)&&<button onClick={()=>go('Склад')}><b>{receiptCount??data.pendingWorkshopReceipts??0}</b>Накладные к проверке</button>}
 {role==='engineer'&&<button onClick={()=>go('Логистика')}>Назначить доставку</button>}
 {installerAccess&&role!=='accountant'&&<button onClick={()=>go('Монтажники')}>Бригады и выезды</button>}
 {role!=='engineer'&&<><button onClick={()=>go('Календарь')}>Календарь</button><button onClick={()=>go('Секретарь')}>Секретарь</button></>}
 </div>
 {role==='director'&&lateOrders.length>0&&<details><summary>Объекты с нарушенным сроком</summary>{lateOrders.slice().sort((a,b)=>a.due.localeCompare(b.due)).map(o=><button key={o.id} className="p1-journey" onClick={()=>open(o)}>{o.due.split('-').reverse().join('.')} · {o.title} · {o.managerName}</button>)}</details>}
 </section>
 </>}
 {!partner&&['director','manager','engineer','logistician','installer'].includes(role)&&(tab===homeTab||tab==='Логистика'||tab==='Монтажники')&&<Dispatch revision={dispatchRevision} key={role+viewMember+data.actor.id+tab} request={request} go={go}/>}
 {tab==='Сегодня'&&<>
 <section className="p1-metrics p1-today-metrics" aria-label="Показатели на сегодня">
 {[
  {count:activeOrders.length,label:'Объекты в работе',action:()=>showOrders('В работе')},
  {count:todayTasks.length,label:'Задачи на сегодня',action:()=>showTasks('Сегодня')},
  {count:overdueTasks.length,label:'Просроченные задачи',action:()=>showTasks('Просроченные'),tone:'warning'},
  {count:ordersWithoutTasks.length,label:'Объекты без задачи',action:()=>showOrders('Без задач'),tone:'gold'},
 ].map(metric=><button key={metric.label} className={'p1-metric '+(metric.tone??'')} onClick={metric.action}><span>{metric.label}<ArrowUpRight size={16}/></span><b>{metric.count}</b></button>)}
 </section>
 <section className="p1-home-shortcuts" aria-label="Основные разделы"><div className="p1-home-section-head"><h2>Быстрый доступ</h2><div className="p1-home-links"><button className="p1-link" onClick={()=>go('Ещё')}>Все разделы <ArrowRight size={16}/></button></div></div><div className="p1-shortcut-grid">{homeShortcuts.map(item=><button key={item.id} onClick={()=>go(item.id)}><item.icon size={20}/><span>{item.label}</span></button>)}
 {['manager','director'].includes(role) && !viewRole && !partner && <CatalogueLinks openCatalogue={openCatalogue}/>}</div></section>
 {directory && ['director','manager'].includes(role) && !viewRole && !partner && <CompanyDirectory director={role==='director'} request={request} managers={role==='director'?team.filter(m=>m.role==='manager' && m.status==='active'):[]} {...directory} close={()=>setDirectory(null)}/>}
 {commercial&&<div className="p1-callback-actions">
 {([{period:'На сегодня',label:'Перезвоны на сегодня'},{period:'Просроченные',label:'Просроченные перезвоны'}] as const).map(({period,label})=><button key={period} className="p1-callback-today" onClick={()=>showCallbacks(period)}><Phone size={20}/><b>{label}: {(data.inquiries||[]).filter(i=>matchesCallbackPeriod(i,period,new Date(now))).length}</b><ArrowRight size={18}/></button>)}
 </div>}
 <div className="p1-dashboard"><details className="p1-panel p1-upcoming"><summary><strong>Ближайшие действия</strong><span className="p1-upcoming-count">{urgentTasks.length}</span><ChevronRight size={18} aria-hidden="true"/></summary><div className="p1-upcoming-content"><div className="p1-section-head"><button className="p1-link" onClick={()=>{go('Задачи');setTaskFilter('Открытые')}}>Все задачи <ArrowRight size={15}/></button></div>{urgentTasks.length?urgentTasks.slice(0,8).map(taskRow):<Empty title="На сегодня задач нет" text={orders.length?'Проверьте ближайшие сроки или добавьте следующую задачу.':commercial?'Создайте первую сделку — задача менеджеру появится автоматически.':role==='engineer'?'Задачи появятся после передачи объекта в исполнение.':'Задачи появятся после назначения вам объекта.'} icon={<CheckCheck/>}/>}</div></details>
 <section className="p1-panel p1-control-summary" aria-labelledby="work-control-title">
  <h2 id="work-control-title">Контроль объектов</h2>
  <div className="p1-control-actions">
   {lateOrders.length>0&&<button type="button" className="p1-control-overdue" onClick={()=>showOrders('Просрочены')}>
    <span>Срок просрочен</span><b>{lateOrders.length}</b><ChevronRight size={16} aria-hidden="true"/>
   </button>}
   {ordersWithoutTasks.length>0&&<button type="button" onClick={()=>showOrders('Без задач')}>
    <span>Без следующей задачи</span><b>{ordersWithoutTasks.length}</b><ChevronRight size={16} aria-hidden="true"/>
   </button>}
   {!lateOrders.length&&!ordersWithoutTasks.length&&<p>Просроченных объектов и объектов без задач нет.</p>}
  </div>
  {financial&&contractBalance>0&&<p className="p1-control-balance"><span>К получению по договорам</span><strong>{money(contractBalance)}</strong></p>}
 </section></div>
 <section className="p1-panel"><div className="p1-section-head"><div><span className="p1-eyebrow">ОБЪЕКТЫ</span><h2>В работе</h2></div><button className="p1-link" onClick={()=>showOrders('В работе')}>Открыть все <ArrowRight size={15}/></button></div>{activeOrders.length?<div className="p1-order-grid">{activeOrders.slice(0,6).map(orderCard)}</div>:<Empty title={orders.length?'Нет объектов в работе':commercial?'Начните с первого объекта':'Вам пока не назначены объекты'} text={commercial?'Клиент, параметры конструкций, ответственный и ближайшая задача будут в одной карточке.':role==='engineer'?'Руководитель или менеджер назначит вас инженером и передаст объект в исполнение.':'Руководитель назначает ответственных в карточке объекта на вкладке «Работа».'} action={commercial?<button className="p1-primary" onClick={create}><Plus size={17}/>Создать сделку</button>:undefined}/>}</section>
 </>}
 {areaBySection[tab]&&casePanel(areaBySection[tab]!)}
 {tab==='Оборудование'&&equipmentAccess&&<WorkEquipment key={role+':'+viewMember} request={request} readOnly={!!viewRole}/>}
 {tab==='Логистика'&&logisticsAccess&&<WorkLogistics key={role+':'+viewMember} request={request} orders={orders} readOnly={!!viewRole} canUseWithoutOrder onCoating={()=>go('Покраска и логистика')} onDrivers={()=>go('Водители')}/>}
 {tab==='Водители'&&directoryAccess&&<WorkDirectory key={'drivers:'+role+':'+viewMember} request={request} readOnly={!!viewRole} driversOnly/>}
 {tab==='Покраска и логистика'&&coatingAccess&&<WorkCoating technicalOnly={role==='engineer'} key={role+':'+viewMember} request={request} readOnly={!!viewRole} orders={orders} canUseWithoutOrder={role==='director'}/>}
 {tab==='Покупатели'&&supplierAccess&&<WorkProcurementSuppliers key={'buyers:'+role+':'+viewMember} register="buyer" request={request} readOnly={!!viewRole}/>}
 {tab==='Поставщики'&&supplierAccess&&<WorkProcurementSuppliers key={'suppliers:'+role+':'+viewMember} request={request} readOnly={!!viewRole}/>}
 {tab==='Справочники'&&directoryAccess&&<WorkDirectory key={role+':'+viewMember} request={request} readOnly={!!viewRole}/>}
 {tab==='Склад'&&stockAccess&&role==='director'&&!viewRole&&!external&&!dossier&&<WorkProcurementPilot/>}
 {tab==='Склад'&&stockAccess&&<WorkStock key={role+':'+viewMember} request={request} readOnly={!!viewRole} orders={orders} actorId={data.actor.id}/>}
 {tab==='Сотрудники'&&['director','accountant'].includes(role)&&<section className="p1-panel p1-ops-panel"><h2>Сотрудники компании</h2><div className="p1-ops-grid">{data.staff.map(member=><article className="p1-ops-card" key={member.id}><h3>{member.name}</h3><p>{labels[member.role]}</p></article>)}</div></section>}
 {tab==='Бухгалтерия'&&accountingAccess&&<><button className="p1-secondary" onClick={()=>go('Табель сотрудников')}>Табель сотрудников</button><button className="p1-secondary" onClick={()=>go('Счета бригад')}>Счета монтажных бригад</button><WorkAccounting renderOrder={id=>id===dossier?.id?casePanel('accounting',true):null} key={role+':'+viewMember} request={request} onChange={refresh} readOnly={!!viewRole}/></>}

 {tab==='Партнёры по России'&&role==='director'&&!viewRole&&<WorkPrivatePartners openWorkspace={ownerControls?setFullPartner:undefined} request={request} openPhoenix={ownerControls?()=>go('Кабинет Феникса'):undefined}/>}
 {tab==='Переработчики'&&role==='director'&&!viewRole&&<WorkProcessors request={request}/>}
 {tab==='SEO / AI-продвижение'&&['director','marketing'].includes(role)&&<WorkSeo key={'seo:'+viewMember+':'+viewRole} request={request} readOnly={!!viewRole}/>}
 {tab==='Маркетинг'&&['director','marketing'].includes(role)&&<WorkDepartments key={'marketing:'+viewMember+':'+viewRole} request={request} department="marketing" readOnly={!!viewRole}/>}
 {tab==='Производители алюминиевого профиля'&&directoryAccess&&<WorkDirectory key={'profiles:'+role+':'+viewMember} request={request} readOnly={!!viewRole} profilesOnly/>}
 {(tab==='Юридический отдел'||tab==='Договоры')&&legalAccess&&<nav className="p1-stage-filters" aria-label="Юридический отдел">
  <button className={tab==='Юридический отдел'?'active':''} aria-pressed={tab==='Юридический отдел'} onClick={()=>go('Юридический отдел')}>Документы и контрагенты</button>
  <button className={tab==='Договоры'?'active':''} aria-pressed={tab==='Договоры'} onClick={()=>go('Договоры')}>Договоры</button>
 </nav>}
 {tab==='Юридический отдел'&&legalAccess&&<WorkLegal key={'legal:'+role+':'+viewMember} request={request} readOnly={!!viewRole} directoryAccess={directoryAccess}/>}
 {tab==='Договоры'&&legalAccess&&<WorkLegal key={'contracts:'+role+':'+viewMember} request={request} readOnly={!!viewRole} directoryAccess={directoryAccess} contractsOnly/>}
 {tab==='Задачи команды'&&!external&&<WorkDepartments key={'team:'+viewMember+':'+viewRole} request={request} department="team" readOnly={!!viewRole}
  initialAssignee={teamTask?.assigneeId}
  onCancelCreate={teamTask?.returnTo?()=>go(teamTask.returnTo!):undefined}
  createDay={teamTask?.day} initialTaskId={teamTask?.id}
  onCreated={teamTask?.returnTo?day=>{setCalendarDay(day);go(teamTask.returnTo!)}:undefined}/>}
 {tab==='Telegram-чаты'&&telegramChatAccess&&<WorkTelegramChat readOnly={!!viewRole} key={data.actor.id} request={request} owner={ownerControls} manager={role==='manager'}/> }
 {tab==='Секретарь'&&!external&&<WorkSecretary personalOnly={role==='logistician'} readOnly={!!viewRole} onNewTask={role==='engineer'&&!viewRole?()=>openTeamTask(moscowDay(),'Секретарь'):undefined} onCatalog={async key=>{
  const match=/^(glass-catalog-rows|fire-door-catalog-rows)-[0-9]+$/.exec(key);if(!match)return;
  try{
   const rows=await request<DirectoryRow[]>(match[1]);if(!rows.some(row=>row.key===key))throw new Error('Карточка недоступна');
   go('Сегодня');setDirectory({rows,initialKey:key,title:match[1]==='glass-catalog-rows'?'Поставщики стекла':'Металлические двери'});
  }catch(e){setError((e as Error).message)}
 }} expenseOrders={!viewRole&&['director','engineer','accountant','manager'].includes(role)?orders:undefined} request={request} availableSections={availableSections.map(item=>item.id)} onNavigate={section=>go(section as Tab)}/>}
 {tab==='Калькулятор'&&!external&&role!=='engineer'&&<CalculatorPlaceholder/>}
 {tab==='Мои заметки'&&!external&&<WorkCalendar notesOnly request={request} readOnly={!!viewRole} onOpen={()=>go('Календарь')}/>}
 {tab==='Календарь'&&<WorkCalendar key={role+':'+viewMember} initialDay={calendarDay} onTask={!external&&(!viewRole||me.isOwner)&&['director','engineer'].includes(role)?day=>openTeamTask(day,'Календарь'):undefined} request={request} readOnly={!!viewRole} onOpen={(id,day)=>{setCalendarDay(day);if(role==='logistician')go('Логистика');else if(id.startsWith('department:marketing:'))go('Маркетинг');else if(id.startsWith('department:lawyer:'))go('Юридический отдел');else if(id.startsWith('department:')){go('Задачи команды');setTeamTask({id:id.split(':').at(-1),returnTo:'Календарь'})}else if(id.startsWith('task:'))go('Задачи');else if(id.startsWith('visit:'))go('Монтажники');else if(id.startsWith('trip:'))go('Логистика');else if(id.startsWith('callback:'))go('Обращения');else if(id.startsWith('bill:'))go('Счета и реквизиты')}}/>}
 {tab==='Интеграция 1С'&&!external&&role==='director'&&!viewRole&&<WorkOnecDemo/>}
 {(tab==='Реквизиты'||tab==='Почта')&&!external&&<WorkCorporateMail key={tab+':'+role+':'+viewMember} request={request} mode={tab==='Реквизиты'?'requisites':'mail'} readOnly={!!viewRole}/>}
 {tab==='Счета и реквизиты'&&hasBillingAccess(role)&&<WorkBilling key={role+':'+viewMember} request={request} readOnly={!!viewRole}/>}
 {tab==='Счета бригад'&&accountingAccess&&<WorkInstallers key={'invoices:'+role+':'+viewMember} request={request} orders={orders} role={role} onChange={refresh} readOnly={!!viewRole} invoiceRegister/>}
 {tab==='Монтажники'&&crewReturn&&<button className="p1-secondary" onClick={()=>{const id=crewReturn;go('Инженеры');setCrewReturn(id)}}>Вернуться к объекту</button>}
 {(tab==='Монтажники'&&(installerAccess||role==='installer')||tab==='Замеры'&&installerAccess)&&<WorkInstallers key={tab+':'+role+':'+viewMember} request={request} orders={orders} role={role} measurementOnly={tab==='Замеры'} initialOrderId={measurementOrder} initialNewProfile={openNewCrew} readOnly={!!viewRole} onChange={refresh}/>}
 {tab==='Обращения'&&commercial&&<div id="p1-inquiry-slot" ref={setInquirySlot}/>}
 {objectDossier&&<WorkPartnerObject key={objectDossier.id} dossier={objectDossier} request={request}
  canUpload={commercial&&!viewRole} onBack={()=>setSelected(null)} onOrder={commercial?()=>setPipeline('sales'):undefined}/>}
 {tab==='Сделки'&&!objectDossier&&<>
 {commercial?<div className="p1-pipeline-tabs"><button className={pipeline==='sales'?'active':''} onClick={()=>{setPipeline('sales');setStageFilter('Все этапы')}}><ClipboardList size={17}/>Продажи</button><button className={pipeline==='execution'?'active':''} onClick={()=>{setPipeline('execution');setStageFilter('Все этапы')}}><Factory size={17}/>Исполнение</button><span>Одна карточка объекта · два процесса</span></div>:<div className="p1-execution-heading"><Factory size={19}/><b>Исполнение</b><span>Переданные вам объекты</span></div>}
 {salesScreen?<WorkSales key={role+':'+data.actor.id} readOnly={!!viewRole} rememberView={role==='manager'&&!viewRole} showManagerFilter={role==='director'} orders={orders} inquiries={data.inquiries||[]} tasks={tasks} staff={data.staff} actorId={data.actor.id} busy={busy} onNewInquiry={newSalesInquiry} onNewDeal={create} onOpenInquiry={openSalesInquiry} onOpenOrder={id=>{const o=orders.find(o=>o.id===id);if(o)open(o)}} onTask={addTask} onMove={(o,stage)=>act('workflow',{orderId:o.id,pipeline:'sales',stage,revision:o.revision},'Этап продаж обновлён')} onMoveInquiry={(i,stage,assigneeId)=>act('inquiry-stage',{id:i.id,revision:i.revision,stage,assigneeId},'Этап заявки обновлён')}/>:<>
 <div className="p1-filters"><SearchBox value={search} onChange={setSearch} placeholder={commercial?"Клиент, телефон, объект или номер":"Название, адрес или номер объекта"}/>{commercial&&<select aria-label="Ответственный за сделку" value={person} onChange={e=>setPerson(e.target.value)}><option>Все</option><option>Мои</option>{data.staff.filter(s=>['director','manager'].includes(s.role)).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}<select aria-label="Состояние объектов" value={attention} onChange={e=>setAttention(e.target.value)}><option>Все</option><option>В работе</option><option value="Без задач">Без следующей задачи</option><option value="Просрочены">Срок просрочен</option></select><div className="p1-view"><button aria-label={commercial?"Список сделок":"Список объектов"} aria-pressed={view==='list'} className={view==='list'?'active':''} onClick={()=>setView('list')}><List size={19}/></button><button aria-label={commercial?"Доска сделок":"Доска исполнения"} aria-pressed={view==='board'} className={view==='board'?'active':''} onClick={()=>setView('board')}><LayoutGrid size={18}/></button></div></div>
 <div className="p1-stage-filters"><button className={stageFilter==='Все этапы'?'active':''} onClick={()=>setStageFilter('Все этапы')}>Все этапы <b>{searchedOrders.length}</b></button>{stageOptions.map(s=><button key={s} className={stageFilter===s?'active':''} onClick={()=>setStageFilter(s)}>{s}<b>{searchedOrders.filter(o=>(effectivePipeline==='sales'?o.salesStage:o.executionStage)===s).length}</b></button>)}</div>
 {visibleOrders.length?view==='board'?<div className="p1-board">{stageOptions.filter(s=>stageFilter==='Все этапы'||stageFilter===s).map(s=><section className="p1-column" key={s}><h3>{s}<span>{visibleOrders.filter(o=>(effectivePipeline==='sales'?o.salesStage:o.executionStage)===s).length}</span></h3>{visibleOrders.filter(o=>(effectivePipeline==='sales'?o.salesStage:o.executionStage)===s).map(orderCard)}</section>)}</div>:<div className="p1-order-grid p1-full-grid">{visibleOrders.map(orderCard)}</div>:<Empty title={orders.length?'По этим условиям объектов нет':commercial?'Рабочая база пока пуста':'Объектов в исполнении пока нет'} text={orders.length?'Измените поиск или выбранный этап.':commercial?'Добавьте клиента и объект, чтобы начать работу.':'После загрузки исходной спецификации руководитель или менеджер передаст вам объект в исполнение.'} action={commercial?<button className="p1-primary" onClick={create}><Plus size={17}/>Новая сделка</button>:undefined}/>}
 </>}
 </>}
 {tab==='Задачи'&&<><div className="p1-filters"><SearchBox value={search} onChange={setSearch} placeholder="Задача, объект или исполнитель"/><select aria-label="Исполнитель задач" value={person} onChange={e=>setPerson(e.target.value)}><option value="Все">Все исполнители</option><option>Мои</option>{commercial&&taskAssignees.filter(([id])=>id!==data.actor.id).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><button className="p1-primary" disabled={!orders.length||busy} onClick={()=>addTask()}><Plus size={17}/>Задача</button></div><div className="p1-stage-filters">{taskViews.map(({label,matches})=><button key={label} aria-pressed={taskFilter===label} className={taskFilter===label?'active':''} onClick={()=>setTaskFilter(label)}>{label}<b>{filteredTasks.filter(matches).length}</b></button>)}</div><section className="p1-panel">{visibleTasks.length?visibleTasks.map(taskRow):<Empty title="Задач по выбранным условиям нет" text="У каждой задачи есть объект, исполнитель, срок и результат выполнения."/>}</section></>}
 {tab==='Клиенты'&&clientAccess&&<>
 <section className="p1-metrics" aria-label="Суммы договоров по типу клиента">
 {(['all','individual','company','unspecified'] as const).map(segment=>{const rows=orders.filter(o=>segment==='all'||(o.clientType??'unspecified')===segment);return <button key={segment} className={'p1-metric '+(clientSegment===segment?'gold':'')} aria-pressed={clientSegment===segment} onClick={()=>setClientSegment(segment)}><span>{segment==='all'?'Все договоры':clientTypes[segment]}</span><strong>{money(rows.reduce((sum,o)=>sum+(o.contract??0),0))}</strong><small>Оплачено {money(rows.reduce((sum,o)=>sum+(o.paid??0),0))}</small></button>})}
 </section>
 <div className="p1-filters"><SearchBox value={search} onChange={setSearch} placeholder="Имя клиента, телефон или email"/></div><div className="p1-client-grid">{Object.values(orders.filter(o=>clientSegment==='all'||(o.clientType??'unspecified')===clientSegment).reduce<Record<string,Row[]>>((acc,o)=>{const key=(o.clientType??'unspecified')+'|'+(o.phone||o.email||o.client||o.id).toLowerCase().replace(/[\s()-]/g,'');(acc[key]??=[]).push(o);return acc},{})).filter(group=>[group[0].client,group[0].phone,group[0].email].join(' ').toLowerCase().includes(search.toLowerCase())).map(group=><section className="p1-client" key={group[0].id}><span className="p1-client-avatar">{(group[0].client||'К')[0]}</span><h3>{group[0].client}</h3><p>{clientTypes[group[0].clientType??'unspecified']} · {money(group.reduce((sum,o)=>sum+(o.contract??0),0))}</p><Contact phone={group[0].phone} email={group[0].email}/><div className="p1-client-orders">{group.map(o=><button key={o.id} onClick={()=>open(o)}>{o.title}<ChevronRight size={15}/></button>)}</div></section>)}</div>{!orders.length&&<Empty title="Клиенты появятся из карточек сделок" text="Добавьте клиента при создании первого объекта."/>}</>}
 {((tab==='Инженеры'&&engineeringAccess)||(tab==='Материалы'&&equipmentAccess))&&<><WorkEngineering renderOrder={id=>id===dossier?.id?casePanel('engineering',true):null} taskCount={id=>tasks.filter(t=>t.orderId===id&&t.status==='open').length} renderTasks={id=>{
   const mine=tasks.filter(t=>t.orderId===id);
   return <section><div className="p1-section-head p1-in-card"><h3>Задачи по объекту</h3>
   {!viewRole&&taskOrders.some(o=>o.id===id)&&<button className="p1-primary" onClick={()=>addTask(id)}>＋ Задача</button>}</div>
   {mine.length?mine.map(taskRow):<p>У вас нет задач по этому объекту.</p>}</section>
  }} receiptOwner={viewRole==='engineer'&&me.isOwner?{id:me.member.id,request:(path,body)=>request(path,body,true)}:undefined} uploadAsOwner={viewRole==='engineer'&&me.isOwner?form=>request('engineering-file-upload',form,true):undefined} key={tab+':'+role+':'+viewMember} role={role} onCrewDirectory={openCrewDirectory} initialCoordinationId={crewReturn} onSchedule={go} onWorkshop={section=>{setWorkshopTab(section);go('Цех')}} initialSection={tab==='Материалы'?'requests':role==='engineer'||dossier?'objects':'drawing'} actorId={data.actor.id} staff={data.staff} request={request} onChange={refresh} readOnly={!!viewRole}/></>}
 {tab==='Табель сотрудников'&&accountingAccess&&<WorkTimesheet key={role+':'+viewMember} request={request} readOnly={!!viewRole}/>}
 {tab==='Цех'&&workshopAccess&&<WorkWorkshop key={role+':'+viewMember+':'+workshopTab} request={request} readOnly={!!viewRole} canSeeTimesheet={['director','accountant','engineer'].includes(role)} initialTab={workshopTab}
  saveAsOwner={me.isOwner&&viewRole==='engineer'?contact=>request('workshop-contact-save',contact,true):undefined}/>}
 {tab==='Монтаж объектов'&&installationAccess&&<WorkInstallationObjects installer={role==='installer'} readOnly={!!viewRole} key={role+':'+viewMember} request={request} onOpen={id=>{const o=orders.find(o=>o.id===id);if(o)open(o)}}/>}
 {tab==='Презентации'&&!external&&<WorkPresentations request={request} readOnly={!!viewRole}/>}
 {tab==='Рынок'&&!external&&<WorkMarketRates/>}
 {tab==='Приложение и вход'&&<>
 {canChooseRole&&<section className="p1-panel">
  <h2>Рабочая роль</h2><p>Ваш кабинет — <strong>{labels[me.member.role]}</strong>.</p>
  <p>{me.member.requestedRole?<>{labels[me.member.requestedRole]} · ожидает подтверждения руководителя.</>:'Чтобы перейти в другой кабинет, отправьте запрос руководителю.'}</p>
  {roleForm}
 </section>}<WorkApp request={request} authenticated={!viewRole&&!me?.isOwner}/></>}
 {tab==='Ещё'&&<section className="p1-all-sections"><details className="p1-window-settings"><summary>Параметры окна</summary><WorkDisplay request={request} authenticated={false} passwordOnly/></details><label className="p1-module-search"><Search size={19}/><input type="search" value={sectionQuery} onChange={e=>setSectionQuery(e.target.value)} placeholder="Найти раздел: документы, покраска, склад…" aria-label="Найти раздел"/>{sectionQuery&&<button aria-label="Очистить поиск разделов" onClick={()=>setSectionQuery('')}><X size={16}/></button>}</label><div className="p1-section-index">{sectionButtons(sectionQuery)}</div>{!availableSections.some(i=>[i.label,i.id,sectionAliases[i.id],sections.find(g=>g.items.some(j=>j.id===i.id))?.title].join(' ').toLowerCase().includes(sectionQuery.trim().toLowerCase()))&&<p className="p1-empty">Раздел не найден. Попробуйте другое название.</p>}</section>}

 {tab==='Регламент'&&<section className="p1-panel p1-ops-panel"><h2>Как работаем</h2>
 <div className="p1-ops-grid">
 {[
  {show:commercial,title:'Менеджер',items:['Запишите обращение, контакт и следующий звонок.','Создайте объект, сохраните КП, договор и приложение №1.','Назначьте инженера и передайте объект в исполнение.']},
  {show:engineeringAccess,title:'Инженер и цех',items:['Проверьте приложение №1 и актуальную версию чертежей.','Сохраните спецификацию и раскрой, затем передайте раскрой в цех.','Отметьте готовность изделий. При поставке прикрепите накладную к записи склада.']},
  {show:coatingAccess||role==='installer',title:'Логистика и монтаж',items:['Сверьте адрес, срок и ответственного.','Для покраски запишите предложения и назначьте перевозку.','После монтажа приложите отчёт к объекту и передайте на приёмку.']},
  {show:accountingAccess,title:'Бухгалтерия',items:['Проверьте договор, счёт и поступления по объекту.','Скачайте оригинал накладной в разделе склада.','Сохраните акт и отметьте его статус в бухгалтерском реестре.']},
 ].filter(group=>group.show).map(group=><article className="p1-ops-card p1-reglement" key={group.title}><h3>{group.title}</h3><ol>{group.items.map(item=><li key={item}>{item}</li>)}</ol></article>)}
 </div></section>}
 {tab==='Системный контроль'&&ownerControls&&<SystemControl request={request}/>}
 {tab==='Хранение данных'&&ownerControls&&<WorkStorage request={request}/>}
 {tab==='Биржа СПК'&&marketEnabled&&<Marketplace actor={data.actor} live transport={request} onChange={refresh} onOpenOrder={id=>{const o=orders.find(o=>o.id===id);if(o){open(o);setTab('Сделки')}}}/>}
 {tab==='Команда'&&ownerControls&&<section className="p1-panel">
  <div className="p1-section-head"><div><h2>Доступ сотрудников</h2><p>Сотрудник выбирает рабочую роль. Вы подтверждаете её здесь или назначаете другую.</p></div><ShieldCheck size={22}/></div>
  {assignmentReturn&&<div className="p1-assignment-return"><p>Вернитесь к объекту «{assignmentReturn.title}», чтобы продолжить назначение ответственных.</p><button className="p1-secondary" disabled={busy||!orders.some(o=>o.id===assignmentReturn.id)} onClick={returnToAssignments}>Вернуться к объекту</button></div>}
  <div className="p1-team-guide"><h3>Как подключить сотрудника</h3><ol><li>Сотрудник открывает @example_invalid_bot и нажимает «Открыть CRM».</li><li>Выбирает рабочую роль и отправляет её на подтверждение.</li><li>Вы нажимаете «Подтвердить роль». После этого у сотрудника открывается его кабинет.</li></ol>
  {rosterStatus==='waiting'&&<p role="status">Загружаем список сотрудников…</p>}
  {rosterStatus==='ready'&&!team.some(m=>m.telegramId!==me.member.telegramId&&m.status==='active')&&<p>Подключённых сотрудников пока нет. Инженера, производство или бригаду можно указать вручную на вкладке «Работа» в карточке объекта.</p>}</div>
  {team.map(m=>{
   const chosen=newRoles[m.telegramId]||m.requestedRole||assignableWorkRoles.find(role=>role===m.role)||'';
   const canApprove=!!chosen&&!busy&&(chosen!=='accountant'||!!approvalPhones[m.telegramId]?.trim())&&(chosen==='accountant'||m.status!=='active'||chosen!==m.role||!!m.requestedRole);
   return <div className="p1-member" key={m.telegramId}><span className="p1-member-avatar">{m.name[0]}</span><div><b>{m.name}</b>
    <small>{m.username?'@'+m.username+' · ':''}{m.status==='pending'?(m.requestedRole?'Ожидает решения':'Роль ещё не выбрана'):m.status==='revoked'?'Доступ отозван':labels[m.role]}</small>
    {m.requestedRole&&<small>Запросил роль «{labels[m.requestedRole]}»</small>}
    {m.status==='active'&&<small>{m.hasPhoneLogin?'Вход по звонку подключён':'Телефон для входа ещё не подтверждён'} · {m.hasPasswordLogin?'Личный вход по паролю настроен':'Личный вход по паролю ещё не настроен'}</small>}
   </div>{m.telegramId!==me.member.telegramId&&<div className="p1-member-actions">
    <select aria-label={'Роль '+m.name} value={chosen} onChange={event=>setNewRoles({...newRoles,[m.telegramId]:event.target.value})}>
     <option value="" disabled>Выберите роль</option>{assignableWorkRoles.map(role=><option key={role} value={role}>{labels[role]}</option>)}
    </select>
    {chosen==='accountant'&&<label>Телефон бухгалтера для входа по звонку<input type="tel" value={approvalPhones[m.telegramId]||''} onChange={e=>setApprovalPhones({...approvalPhones,[m.telegramId]:e.target.value})}/></label>}
    <button className="p1-primary" disabled={!canApprove} onClick={async()=>{
     const result=await act('approve',{telegramId:m.telegramId,role:chosen,...(chosen==='accountant'?{phone:approvalPhones[m.telegramId]}:{})},'Роль подтверждена');
     if(result)setNewRoles(previous=>({...previous,[m.telegramId]:''}));
    }}>{m.status==='active'&&!m.requestedRole?'Сохранить роль':'Подтвердить роль'}</button>
    {m.status!=='revoked'&&<button className="p1-link" disabled={busy} onClick={()=>act('revoke',{telegramId:m.telegramId},'Доступ отозван')}>Отозвать</button>}
   </div>}</div>;
  })}
  <WorkNotifications request={request}/><div className="p1-backup"><button className="p1-secondary" onClick={()=>go('Хранение данных')}>Хранение данных и экспорт</button></div>
 </section>}
 {tab==='Файлы CRM'&&!external&&!viewRole&&<VisibleUploads request={request}/>}
 {tab==='История'&&historyAccess&&<section className="p1-panel p1-history-panel"><SearchBox value={search} onChange={setSearch} placeholder="Действие, сотрудник или номер объекта"/>{data.timeline.length?data.timeline.filter(e=>[e.result,e.actorName,e.orderId].join(' ').toLowerCase().includes(search.trim().toLowerCase())).map(e=><EventRow key={e.id} event={e} order={orders.find(o=>o.id===e.orderId)} onOpen={open}/>):<Empty title="История действий пока пуста" text="Изменения карточек и результаты задач будут сохраняться здесь."/>}</section>}
 </>}
 <footer className="p1-footer"><span>P1 CONTROL · Производство №1</span><span>{displayName||'Защищённый вход'}</span></footer>
 </main>
 {me?.member.status==='active'&&!external&&<nav className="p1-mobile-nav" aria-label="Быстрый доступ" inert={menuOpen}>
  <button aria-current={tab==='Сегодня'?'page':undefined} className={tab==='Сегодня'?'active':''} onClick={()=>go('Сегодня')}><LayoutDashboard/><span>Сегодня</span></button>
  <button aria-current={tab===tasksTab?'page':undefined} className={tab===tasksTab?'active':''} onClick={()=>go(tasksTab)}><CheckCheck/><span>Задачи</span></button>
  {hasObjectWorkspace?<><button className="p1-mobile-plus" aria-label="Добавить" disabled={busy} onClick={()=>{setQuick(true);setError('')}}><Plus/></button>
  <button aria-current={tab===objectsTab?'page':undefined} className={tab===objectsTab?'active':''} onClick={()=>go(objectsTab)}><LayoutGrid/><span>{commercial?'Продажи':role==='engineer'?'Объект':'Объекты'}</span></button></>:<button aria-current={tab===homeTab?'page':undefined} className={tab===homeTab?'active':''} aria-label={homeTab} onClick={()=>go(homeTab)}><LayoutGrid/><span>{homeTab==='Юридический отдел'?'Юр. отдел':homeTab}</span></button>}
  <button aria-current={tab==='Ещё'?'page':undefined} className={!['Сегодня',tasksTab,hasObjectWorkspace?objectsTab:homeTab].includes(tab)?'active':''} onClick={()=>go('Ещё')}><MoreHorizontal/><span>Разделы</span></button>
 </nav>}
 </div>
 {accountOpen&&me&&<Modal title="Учётная запись" onClose={()=>setAccountOpen(false)} busy={busy} error={error}>
  <p><strong>{me.member.name}</strong>{me.member.username&&<> · @{me.member.username}</>}</p>
  <p>Рабочая роль — <strong>{labels[me.member.role]}</strong>.</p>
  {canChooseRole&&<>
   {me.member.requestedRole&&<p>Роль «{labels[me.member.requestedRole]}» ожидает подтверждения.</p>}
   {roleForm}
   {me.member.requestedRole&&<button className="p1-secondary" disabled={busy} onClick={async()=>{
    setBusy(true);setError('');try{await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
   }}>Проверить подтверждение</button>}
   {notice&&<p role="status">{notice}</p>}
  </>}
  {ownerControls&&<>
   <section className="p1-profile-role-switch" aria-label="Просмотр кабинетов сотрудников">
    <h3>Посмотреть кабинет сотрудника</h3>
    <div className="p1-role-view-tabs">{requestableWorkRoles.map(value=><button key={value} type="button" disabled={busy} onClick={()=>void switchView(value)}>{labels[value]}</button>)}</div>
   </section>
   <button className="p1-secondary" disabled={busy} onClick={()=>{setAccountOpen(false);go('Команда')}}>Команда и доступы</button>
  </>}

  <button className="p1-secondary" disabled={busy} onClick={signOut}>Сменить аккаунт</button>
 </Modal>}
 {commercial&&data&&<WorkInquiries hideConversation={!!viewRole||!!partner} key={draftScope} draftScope={draftScope} slot={inquirySlot} manager={role==='manager'&&!viewRole?data.actor.id:''} request={request} callbackSignal={callbackSignal} openSignal={inquiryOpen} rows={data.inquiries||[]} orders={orders} visible={tab==='Обращения'} createSignal={inquirySignal} busy={busy} error={error} act={act} onClear={()=>{setError('');setNotice('')}} onModalChange={setInquiryModal} onOpenOrder={id=>{const o=currentData.current?.orders.find(o=>o.id===id);if(o){go('Сделки');open(o)}}}/>}
 {quick&&<Modal title="Добавить" onClose={()=>setQuick(false)} busy={busy}><div className="p1-quick">{commercial&&<MoreCard title="Записать звонок" text="Клиент, запрос и дата перезвона" icon={<Phone/>} onClick={newInquiry}/>} {commercial&&<MoreCard title="Сделку и клиента" text="Новый объект в рабочей базе" icon={<LayoutGrid/>} onClick={create}/>}<MoreCard title="Задачу сотруднику" text="Поручение и срок, можно без объекта" icon={<CheckCheck/>} onClick={()=>go('Задачи команды')}/><MoreCard title="Напоминание" text="Событие в вашем календаре" icon={<CalendarDays/>} onClick={()=>go('Календарь')}/>{['director','manager','accountant','lawyer'].includes(role)&&<MoreCard title="Документ" text="Договор, КП, счёт или акт" icon={<FileSpreadsheet/>} onClick={()=>go('Юридический отдел')}/>}</div></Modal>}
 {editor&&<Modal title={editor==='create'?'Новая сделка':'Клиент и объект'} onClose={()=>setEditor(null)} busy={busy} error={error}>
 {editor==='create'&&<CardDraft scope={draftScope} kind="order" id={requestId} form={form} disabled={busy} reset={()=>openDeal(true)}/>}
 <form className="p1-form" onSubmit={async e=>{e.preventDefault();const payload=editor==='create'?{requestId,title:form.title,client:form.client,clientType:form.clientType,contactChannel:form.contactChannel,telegramContact:form.telegramContact,maxContact:form.maxContact,address:form.address,...(form.deliveryMode?{deliveryMode:form.deliveryMode,receiverName:form.receiverName,receiverPhone:form.receiverPhone}:{}),...(form.installationMode?{installationMode:form.installationMode,installationFee:Number(form.installationFee)}:{}),system:form.system,phone:form.phone,email:form.email,source:form.source,quantity:Number(form.quantity),area:Number(form.area),due:form.due}:{orderId:order?.id,title:form.title,client:form.client,clientType:form.clientType,contactChannel:form.contactChannel,telegramContact:form.telegramContact,maxContact:form.maxContact,address:form.address,...(form.deliveryMode?{deliveryMode:form.deliveryMode,receiverName:form.receiverName,receiverPhone:form.receiverPhone}:{}),...(form.installationMode?{installationMode:form.installationMode,installationFee:Number(form.installationFee)}:{}),system:form.system,phone:form.phone,email:form.email,source:form.source,priority:form.priority,due:form.due,quantity:Number(form.quantity),area:Number(form.area),revision:order?.revision};const r=await act(editor==='create'?'create':'details',payload,editor==='create'?'Сделка создана. Первое действие назначено менеджеру.':'Данные сохранены');if(r){const createdId=typeof r==='object'&&'id' in r&&typeof r.id==='string'?r.id:null;if(editor==='create'){draftStore(draftScope,'order',inputFields).remove();navigationHistory.replaceCurrent()}setEditor(null);if(editor==='create'&&createdId){setTab('Сделки');setSelected(createdId);setCardTab('Обзор');setQuote('0');setContract('0');setPayment('');setTechnical('');setAcceptance('');setNote('');setAssignments(draftAssignments({}));setAssignmentBase(JSON.stringify(draftAssignments({})));setAssignmentRevision(0);setAssignmentConflict(false);paymentId.current=clientId()}}}}>
 <FormInput label="Название объекта" value={form.title} onChange={v=>setForm({...form,title:v})} required maxLength={160} placeholder="Например, остекление дома в Вёшках"/>
 <label>Тип клиента<select value={form.clientType} onChange={e=>setForm({...form,clientType:e.target.value})}>{Object.entries(clientTypes).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
 <FormInput label="Клиент / компания" value={form.client} onChange={v=>setForm({...form,client:v})} required maxLength={160}/>
 <div className="p1-form-pair"><FormInput label="Телефон" type="tel" value={form.phone} onChange={v=>setForm({...form,phone:v})} maxLength={50}/><FormInput label="Email" type="email" value={form.email} onChange={v=>setForm({...form,email:v})} maxLength={160}/></div>
 <label>Предпочтительный канал связи<select value={form.contactChannel} onChange={e=>setForm({...form,contactChannel:e.target.value})}>{Object.entries(contactChannels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
 <div className="p1-form-pair"><FormInput label="Контакт Telegram" value={form.telegramContact} onChange={v=>setForm({...form,telegramContact:v})} maxLength={100} placeholder="@username или ссылка"/><FormInput label="Контакт MAX" value={form.maxContact} onChange={v=>setForm({...form,maxContact:v})} maxLength={180} placeholder="Номер или ссылка"/></div>
 <label>Получение заказа<select required={editor==='create'} value={form.deliveryMode} onChange={e=>setForm({...form,deliveryMode:e.target.value})}><option value="" disabled>Выберите способ</option><option value="delivery">Доставка на объект</option><option value="pickup">Самовывоз</option></select></label>{form.deliveryMode==='delivery'&&<div className="p1-form-pair"><FormInput label="Кто встречает на объекте" required maxLength={100} value={form.receiverName} onChange={v=>setForm({...form,receiverName:v})}/><FormInput label="Телефон встречающего" type="tel" required maxLength={40} value={form.receiverPhone} onChange={v=>setForm({...form,receiverPhone:v})}/></div>}
 <label>Монтаж<select value={form.installationMode} required={editor==='create'} onChange={e=>setForm({...form,installationMode:e.target.value})}><option value="" disabled>Выберите условия</option><option value="without">Без монтажа</option><option value="with">С монтажом</option></select></label>{form.installationMode==='with'&&<FormInput label="Стоимость работ бригады за объект, ₽" type="number" min={0} step="0.01" value={form.installationFee} onChange={v=>setForm({...form,installationFee:v})}/>}
 <FormInput label="Адрес объекта" value={form.address} onChange={v=>setForm({...form,address:v})} required maxLength={400}/><FormInput label="Система / конструкции" value={form.system} onChange={v=>setForm({...form,system:v})} required maxLength={160} placeholder="VIDNAL, окна / двери / фасад"/>
 <div className="p1-form-pair"><FormInput label="Количество изделий" type="number" min={1} max={10000} value={form.quantity} onChange={v=>setForm({...form,quantity:v})} required/><FormInput label="Площадь, м²" type="number" min={0} max={100000} step="0.01" value={form.area} onChange={v=>setForm({...form,area:v})} required/></div>
 <div className="p1-form-pair"><FormInput label="Плановый срок объекта" type="date" value={form.due} onChange={v=>setForm({...form,due:v})} required/><FormInput label="Источник обращения" value={form.source} maxLength={160} onChange={v=>setForm({...form,source:v})}/></div>{editor==='details'&&<label>Приоритет<select value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}><option value="normal">Обычный</option><option value="high">Высокий</option></select></label>}
 <button className="p1-primary p1-wide" type="submit" disabled={busy}>{busy?'Сохраняем…':editor==='create'?'Создать сделку':'Сохранить изменения'}<ArrowRight size={17}/></button>
 </form></Modal>}
 {taskComposer&&<Modal title="Новая задача" onClose={()=>setTaskComposer(false)} busy={busy} error={error}><form className="p1-form" onSubmit={async e=>{e.preventDefault();const o=taskOrders.find(o=>o.id===taskOrder);if(!o){setError("Объект недоступен. Обновите данные.");return;}const r=await act('task-create',{orderId:o.id,id:taskId,title:taskTitle,due:taskDue+':00+03:00',assigneeId:assignee,revision:o.revision},'Задача поставлена');if(r)setTaskComposer(false)}}><label>Объект<select required value={taskOrder} onChange={e=>{setTaskOrder(e.target.value);setAssignee(data?.actor.id||'')}}>{taskOrders.map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label><FormInput label="Что нужно сделать" value={taskTitle} onChange={setTaskTitle} required maxLength={300} placeholder="Например, согласовать замер с клиентом"/><FormInput label="Срок, московское время" type="datetime-local" value={taskDue} onChange={setTaskDue} required/><label>Исполнитель<select required value={assignee} onChange={e=>setAssignee(e.target.value)}><option value={data?.actor.id}>{me?.member.name} · я</option>{commercial&&data?.staff.filter(s=>s.id!==data.actor.id&&(()=>{const o=orders.find(o=>o.id===taskOrder);return o&&[o.managerId,o.engineerId,o.productionId,o.installerId].includes(s.id)})()).map(s=><option key={s.id} value={s.id}>{s.name} · {labels[s.role]}</option>)}</select></label><button className="p1-primary p1-wide" disabled={busy}>Поставить задачу<Plus size={17}/></button></form></Modal>}
 {completing&&<Modal title="Результат задачи" onClose={()=>setCompleting(null)} busy={busy} error={error}><p className="p1-dialog-subtitle">{completing.title}</p><form className="p1-form" onSubmit={async e=>{e.preventDefault();const o=taskOrders.find(o=>o.id===completing.orderId);if(!o)return;const r=await act('task-complete',{orderId:o.id,taskId:completing.id,taskRevision:completing.revision,revision:o.revision,result},'Задача выполнена');if(r)setCompleting(null)}}><label>Что сделано<textarea required maxLength={1000} rows={4} value={result} onChange={e=>setResult(e.target.value)} placeholder="Зафиксируйте результат и договорённости"/></label><button className="p1-primary p1-wide" disabled={busy}>Завершить задачу<Check size={17}/></button></form></Modal>}
 {order&&!objectDossier&&!editor&&!taskComposer&&!completing&&<Modal title={order.title} subtitle={order.id} onClose={()=>setSelected(null)} busy={busy} error={error} wide chat={commercial&&!viewRole&&!partner?<WorkClientConversation key={order.id} request={request} kind="order" id={order.id} readOnly={openCabinets||order.id===dossier?.id}/>:undefined}>
 {order.id===dossier?.id?<>{casePanel(role==='engineer'?'engineering':role==='accountant'?'accounting':role==='production'?'production':role==='installer'?'installation':'sales',true,true)}
  {commercial&&<button className="p1-link" type="button" onClick={()=>openSalesInquiry(dossier.inquiryId)}>Исходное обращение CRM</button>}
 </>:<>
 <div className="p1-card-subtitle"><span>{order.client||order.system}</span>{commercial&&<button className="p1-link" disabled={busy} onClick={()=>edit(order)}>Изменить</button>}</div>
 <ObjectTabs active={cardTab} change={setCardTab} history={historyAccess} count={tasks.filter(task=>task.orderId===order.id&&task.status==='open').length}/>
 {cardTab==='Обзор'&&<>
 <section className="p1-card-stages">{commercial&&<label>Продажи<select aria-label="Этап продаж" value={order.salesStage} disabled={busy||!commercial} onChange={e=>act('workflow',{orderId:order.id,pipeline:'sales',stage:e.target.value,revision:order.revision},'Этап продаж обновлён')}>{salesStages.map(s=><option key={s}>{s}</option>)}</select></label>}<label>Исполнение<select aria-label="Этап исполнения" value={order.executionStage} disabled={busy||!['director','manager','engineer','production','installer'].includes(role)} onChange={e=>act('workflow',{orderId:order.id,pipeline:'execution',stage:e.target.value,revision:order.revision},'Этап исполнения обновлён')}>{executionStages.filter(s=>role!=='engineer'||s!=='Не запущено').map(s=><option key={s}>{s}</option>)}</select></label></section>
 <ObjectOverview order={order} contacts={commercial}>{commercial&&assignmentFields.map(field=><Field key={field.id} label={field.label} value={assignmentDisplay(order,field,data?.staff||[])}/>)}<Field label="Источник" value={order.source}/></ObjectOverview>

 {!viewRole&&!partner&&['director','manager'].includes(role)&&<ClientRequisites key={order.id} request={request} email={order.email}/>}
 {!viewRole&&!partner&&['director','manager','engineer'].includes(role)&&order.address&&<ObjectSupplierRequest key={order.id} id={order.id} address={order.address} request={request}/>}
 {['director','manager','accountant'].includes(role)&&<WorkObjectDocuments key={order.id} orderId={order.id} revision={order.revision} request={request} readOnly={!!viewRole} onChange={refresh} started={order.executionStage!=='Не запущено'} onHandoff={()=>act('execution-handoff',{orderId:order.id,revision:order.revision},'Объект передан инженеру в исполнение')}/>}
 {order.missingPack&&<p className={order.missingPack.length?'p1-error':''}>{order.missingPack.length?'Для отгрузки не хватает: '+order.missingPack.join(', '):'Комплект документов собран'}</p>}
 {order.updRequest&&<p>УПД · задание создано по этому заказу. Ожидает подключения Диадока.</p>}
 {order.batches?.map((batch,index)=><p key={batch.id}>Партия №{index+1} · {batch.quantity} шт. · {new Date(batch.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК</p>)}
 {['director','engineer','production'].includes(role)&&!order.shipment&&<ReleaseForm key={order.id+':'+order.revision} order={order}
  disabled={busy||!!viewRole||order.readiness!==100||(role!=='engineer'&&(order.paidPercent!==100||order.missingPack?.length!==0))}
  submit={body=>void act('shipment-release',body,'Отгрузка зарегистрирована')}/>}
 {order.paidPercent!==undefined&&<section className="p1-form">
 <h3>Можно ли отгружать?</h3>
 <strong>{order.shipment?'Товар отпущен':order.paidPercent===100&&order.readiness===100&&order.missingPack?.length===0?'Можно отгружать':'Отгрузка закрыта'}</strong>
 <p>Оплачено {order.paidPercent}%{order.paidPercent<100?' · Ожидаем '+(100-order.paidPercent)+'%':''}{order.readiness!==undefined?' · Готовность изделий '+order.readiness+'%':''}</p>
 {order.shipment&&<p>{order.shipment.name} · {new Date(order.shipment.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК</p>}
 {['director','accountant'].includes(role)&&<label>Схема оплаты<select value={order.paymentPlan||''} disabled={busy||!!viewRole} onChange={e=>act('payment-plan',{orderId:order.id,revision:order.revision,plan:e.target.value},'Схема оплаты сохранена')}><option value="" disabled>Выберите схему</option><option value="full">100% предоплата</option><option value="split">80% + 20% перед отгрузкой</option></select></label>}
 {order.paymentPlan&&order.contract&&order.balance&&['director','accountant'].includes(role)?<button className="p1-secondary" disabled={busy||!!viewRole} onClick={()=>{const target=order.paymentPlan==='split'&&(order.paid||0)<Math.round(order.contract!*0.8)?Math.round(order.contract!*0.8):order.contract!;if(window.confirm('Подтвердить поступление '+money(target-(order.paid||0))+'?'))act('payment',{orderId:order.id,revision:order.revision,amount:target-(order.paid||0),requestId:clientId()},'Оплата подтверждена')}}>{order.paymentPlan==='split'&&(order.paid||0)<Math.round(order.contract*0.8)?'Подтвердить аванс 80%':'Подтвердить полную оплату'}</button>:null}
 </section>}
 {financial&&<details><summary>Суммы и история оплаты</summary><div className="p1-card-finance"><Field label="Договор" value={money(order.contract)}/><Field label="Оплачено" value={money(order.paid)}/><Field label="Остаток" value={money(order.balance)}/></div>{financial&&<form className="p1-form" onSubmit={e=>{e.preventDefault();act('commercial',{orderId:order.id,quote:Number(quote),contract:Number(contract),revision:order.revision},'Суммы сохранены')}}><div className="p1-form-pair"><FormInput label="Предложение, ₽" type="number" min={0} max={100000000} value={quote} onChange={setQuote} required/><FormInput label="Договор, ₽" type="number" min={order.paid||0} max={100000000} value={contract} onChange={setContract} required/></div><button className="p1-secondary p1-wide" disabled={busy}>Сохранить суммы</button></form>}{['director','accountant'].includes(role)&&<form className="p1-form p1-payment-form" onSubmit={async e=>{e.preventDefault();if(await act('payment',{orderId:order.id,amount:Number(payment),requestId:paymentId.current,revision:order.revision},'Оплата зарегистрирована')){setPayment('');paymentId.current=clientId()}}}><FormInput label="Полученная оплата, ₽" type="number" min={1} max={order.balance||0} value={payment} onChange={setPayment} required/><button className="p1-secondary" disabled={busy||!order.balance}>Зарегистрировать</button></form>}</details>}
 <div className="p1-card-next"><h3>Следующее действие</h3>{nextTask(order.id)?taskRow(nextTask(order.id)!):<p>{isOpenOrder(order)?'Задача не назначена. Добавьте следующий шаг.':'Объект завершён.'}</p>}<button className="p1-link" disabled={busy} onClick={()=>addTask(order.id)}><Plus size={16}/>Добавить задачу</button></div>
 </>}
 {cardTab==='Задачи'&&<><div className="p1-section-head p1-in-card"><h3>Задачи по объекту</h3><button className="p1-primary" disabled={busy} onClick={()=>addTask(order.id)}><Plus size={17}/>Задача</button></div>{tasks.filter(t=>t.orderId===order.id).sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')||Date.parse(a.due)-Date.parse(b.due)).map(taskRow)}{!tasks.some(t=>t.orderId===order.id)&&<Empty title="Добавьте первое действие"/>}</>}
 {cardTab==='Работа'&&<>
 {(commercial||role==='engineer')&&<button className="p1-secondary" onClick={()=>{setSelected(null);go('Замеры');setMeasurementOrder(order.id)}}><CalendarDays size={17}/>Назначить замер по объекту</button>}
 {commercial&&<WorkAssignments values={assignments} onChange={value=>{setAssignments(value);setNotice('');setError('')}} staff={data?.staff||[]} isDirector={role==='director'} isOwner={ownerControls} busy={busy} conflict={assignmentConflict} saved={notice==='Ответственные сохранены'} onTeam={openAssignmentTeam} onReload={()=>loadAssignments(order)} onSave={saveAssignments} onError={setError}/>}
 {[['Инженерное задание',order.technicalTask],['Задание цеху',order.assembly],['Монтажное задание',order.installation],['Отчёт по монтажу',order.report]].map(([label,value])=>value?<section className="p1-work-note" key={label}><h3>{label}</h3><p>{value}</p></section>:null)}
 {['director','engineer','production','installer'].includes(role)&&<form className="p1-form" onSubmit={e=>{e.preventDefault();act('task',{orderId:order.id,text:technical,revision:order.revision},'Рабочий текст сохранён')}}><label>{role==='installer'?'Отчёт по монтажу / приёмке':role==='production'?'Задание и заметки цеха':'Инженерное задание'}<textarea required rows={4} maxLength={1000} value={technical} onChange={e=>setTechnical(e.target.value)}/></label><button className="p1-secondary p1-wide" disabled={busy}>Сохранить текст</button></form>}
 {role==='director'&&<form className="p1-form" onSubmit={e=>{e.preventDefault();act('acceptance',{orderId:order.id,text:acceptance,revision:order.revision},'Отчёт по приёмке сохранён')}}><label>Отчёт по приёмке / поставке<textarea required rows={3} maxLength={1000} value={acceptance} onChange={e=>setAcceptance(e.target.value)} placeholder="Результат приёмки изделий или завершения работ"/></label><button className="p1-secondary p1-wide" disabled={busy}>Сохранить приёмку</button></form>}
 {['director','production'].includes(role)&&<label className="p1-readiness">Готовность изделий<select value={order.readiness||0} disabled={busy||!!order.shipment||!!order.batches?.length} onChange={e=>act('readiness',{orderId:order.id,value:Number(e.target.value),revision:order.revision},'Готовность обновлена')}>{[0,25,50,75,100].map(n=><option key={n} value={n}>{n}%</option>)}</select></label>}
 {financial&&data?.payments.filter(p=>p.orderId===order.id).map(p=><div className="p1-payment" key={p.id}><span>{timeDate(p.at)}</span><b>{money(p.amount)}</b></div>)}<p className="p1-file-status">Задачи и рабочие тексты сохраняются в кабинете. Руководитель подключает уведомления в разделе «Команда».</p>
 </>}
 {cardTab==='История'&&historyAccess&&<><form className="p1-form" onSubmit={async e=>{e.preventDefault();if(await act('note',{orderId:order.id,text:note,revision:order.revision},'Комментарий сохранён'))setNote('')}}><label>Комментарий по объекту<textarea required rows={3} maxLength={1500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Договорённости, замечания или результат разговора"/></label><button className="p1-secondary p1-wide" disabled={busy}>Добавить в историю</button></form><div className="p1-timeline">{data?.timeline.filter(e=>e.orderId===order.id).map(e=><EventRow key={e.id} event={e}/>)}</div></>}
 {notice&&!(cardTab==='Работа'&&notice==='Ответственные сохранены')&&<div className="p1-success" role="status"><Check size={17}/>{notice}</div>}
 </>}
 </Modal>}
 {rescheduling&&<Modal title="Перенести срок задачи" onClose={()=>setRescheduling(null)} busy={busy} error={error}>
 <p className="p1-dialog-subtitle">{rescheduling.title}</p>
 <form className="p1-form" onSubmit={async e=>{
  e.preventDefault();
  const object=taskOrders.find(o=>o.id===rescheduling.orderId);
  if(!object)return;
  const saved=await act('task-reschedule',{orderId:object.id,taskId:rescheduling.id,taskRevision:rescheduling.revision,revision:object.revision,due:newDeadline+':00+03:00'},'Срок задачи обновлён');
  if(saved)setRescheduling(null);
 }}>
 <FormInput label="Новый срок, московское время" type="datetime-local" value={newDeadline} onChange={setNewDeadline} required/>
 <button className="p1-primary p1-wide" disabled={busy}>Сохранить срок</button>
 </form></Modal>}
 </div>;
}

function Empty({title,text,icon,action}:{title:string;text?:string;icon?:ReactNode;action?:ReactNode}){return <div className="p1-empty">{icon||<ClipboardList size={28}/>}<h3>{title}</h3>{text&&<p>{text}</p>}{action}</div>}
function SearchBox({value,onChange,placeholder}:{value:string;onChange:(v:string)=>void;placeholder:string}){return <label className="p1-search"><Search size={18}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/>{value&&<button aria-label="Очистить поиск" onClick={()=>onChange('')}><X size={15}/></button>}</label>}

function FormInput({label,onChange,...props}:{label:string;onChange:(v:string)=>void}&Omit<React.InputHTMLAttributes<HTMLInputElement>,'onChange'>){return <label>{label}<input {...props} onChange={e=>onChange(e.target.value)}/></label>}
function MoreCard({title,text,icon,onClick}:{title:string;text:string;icon:ReactNode;onClick:()=>void}){return <button className="p1-more-card" onClick={onClick}>{icon}<div><b>{title}</b><p>{text}</p></div><ChevronRight size={18}/></button>}
function EventRow({event,order,onOpen}:{event:Event;order?:Row;onOpen?:(o:Row)=>void}){return <div className="p1-event"><span><History size={15}/></span><div><p>{event.result}</p>{order&&<button className="p1-link" onClick={()=>onOpen?.(order)}>{order.title}</button>}<small>{event.actorName||'Сотрудник'} · {timeDate(event.at)}</small></div></div>}
function Modal({title,subtitle,children,onClose,busy,error,wide,chat}:{title:string;subtitle?:string;children:ReactNode;onClose:()=>void;busy:boolean;error?:string;wide?:boolean;chat?:ReactNode}){
 const ref=useRef<HTMLElement>(null),close=useRef(onClose);useLayoutEffect(()=>{close.current=onClose;},[onClose]);
 useEffect(()=>{const previous=document.activeElement as HTMLElement,overflow=document.body.style.overflow;document.body.style.overflow='hidden';ref.current?.focus();return()=>{document.body.style.overflow=overflow;previous?.focus()}},[]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(ref.current!==Array.from(document.querySelectorAll('.p1-overlay > .p1-dialog')).at(-1))return;if(e.key==='Escape'&&!busy){e.preventDefault();close.current()}if(e.key==='Tab'){const nodes=ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled])');if(!nodes?.length){e.preventDefault();return}const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===ref.current)){e.preventDefault();last.focus()}else if(!e.shiftKey&&(document.activeElement===last||document.activeElement===ref.current)){e.preventDefault();first.focus()}}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[busy]);
 return <div className="p1-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose()}}><section ref={ref} tabIndex={-1} className={'p1-dialog '+(wide?'p1-dialog-wide':'')+(chat?' p1-chat-dialog':'')} role="dialog" aria-modal="true" aria-label={title}><button className="p1-dialog-back p1-link" disabled={busy} onClick={onClose}><ArrowLeft size={17}/>Назад</button><button className="p1-dialog-close" aria-label="Закрыть окно" disabled={busy} onClick={onClose}><X size={20}/></button>{subtitle&&<div className="p1-eyebrow">{subtitle}</div>}<h2>{title}</h2>{error&&<div className="p1-error" role="alert">{error}</div>}{chat?<div className="p1-conversation-layout"><div className="p1-conversation-info">{children}</div>{chat}</div>:children}</section></div>
}

function VisibleUploads({request}:{request:<T>(path:string)=>Promise<T>}){
 const [files,setFiles]=useState<{id:string;group:string;name:string}[]>([]);
 const [error,setError]=useState('');
 const reader=useRef(request);useLayoutEffect(()=>{reader.current=request;},[request]);
 useEffect(()=>{let active=true;reader.current<typeof files>('visible-uploads').then(rows=>{if(active)setFiles(rows)}).catch(e=>{if(active)setError(e.message)});return ()=>{active=false}},[]);
 async function download(file:typeof files[number]){
  try{
   const blob=await request<Blob>('visible-upload/'+file.group+'/'+file.id);
   const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }catch(e){setError((e as Error).message)}
 }
 return <section className="p1-panel"><h2>Файлы CRM</h2>{error&&<p role="alert">{error}</p>}{files.map(f=><button key={f.group+f.id} className="p1-secondary" onClick={()=>download(f)}>{f.name}</button>)}</section>
}
