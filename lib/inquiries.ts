import {Denied,type Actor,type Order} from './model.ts';
import {firstTask,type WorkflowState} from './workflow.ts';
import {inquirySalesStages,canHandleInquiryStage,salesStageActions,type SalesStage,type WorkflowFields} from './workflow-shared.ts';
import {cancelTeamHandoff,createTeamHandoff,type DepartmentState} from './departments.ts';
import {inquirySalesStage,inquiryStatuses,needsCallback,type Inquiry,type InquiryRow} from './inquiries-shared.ts';
export type InquiryState=WorkflowState&DepartmentState&{inquiries?:Inquiry[]};
const commercial=(a:Actor)=>['director','manager'].includes(a.role);
const allowed=(a:Actor,i:Inquiry)=>commercial(a)&&(a.role==='director'||(i.managerId===a.id||!i.managerId&&['telegram-secretary','crm-channel'].includes(i.createdBy)));
function exact(b:Record<string,unknown>,keys:string[]){if(Object.keys(b).some(k=>!keys.includes(k)))throw new Denied(400,'Недопустимые поля запроса');}
function text(v:unknown,max:number,required=false){if(typeof v!=='string'||v.length>max||required&&!v.trim())throw new Denied(400,'Проверьте поля обращения');return v.trim();}
function values(b:Record<string,unknown>,allowEmptyPhone=false){
 const client=text(b.client,160,true),phone=text(b.phone,50,!allowEmptyPhone),source=text(b.source,160,true),subject=text(b.subject,500,true),status=text(b.status,30,true);
 if(phone&&(!/^[+\d\s().-]+$/.test(phone)||!/^\d{7,15}$/.test(phone.replace(/\D/g,''))))throw new Denied(400,'Проверьте телефон клиента');
 if(!inquiryStatuses.includes(status as never)||status==='В сделке')throw new Denied(400,'Выберите статус обращения');
 const raw=text(b.callback,30);let callback='';
 if(raw){const m=raw.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}):00\+03:00$/);const d=new Date(raw);if(!m||!Number.isFinite(d.getTime())||new Date(d.getTime()+3*3600000).toISOString().slice(0,16)!==m[1])throw new Denied(400,'Проверьте дату перезвона по Москве');callback=d.toISOString();}
 if(needsCallback(status)&&!callback)throw new Denied(400,'Укажите дату и время перезвона');
 if(status==='Отказ')callback='';
 return {client,phone,source,subject,status:status as Inquiry['status'],callback};
}
function history(i:Inquiry,a:Actor,value:string){if(i.history.length>=200)throw new Denied(409,'Достигнут лимит истории обращения');i.history.push({id:crypto.randomUUID(),at:new Date().toISOString(),actorId:a.id,actorName:a.name,text:value});i.updatedAt=new Date().toISOString();}
export function inquiryProjection(s:InquiryState,a:Actor):InquiryRow[]{
 const tasks = new Map((s.departmentTasks ?? []).map(task => [task.id, task]));
 return (s.inquiries||[]).filter(i=>allowed(a,i)).map(({creationKey,stageTaskId,...i})=>{
  // The creation key is private and must not be part of the projection.
  void creationKey;
  const task = stageTaskId ? tasks.get(stageTaskId) : undefined;
  const assigneeName = task && s.actors.find(actor=>actor.id===task.assigneeId && actor.active)?.name;
  return {...i,managerName:s.actors.find(a=>a.id===i.managerId)?.name||(i.managerId?'Не подключён':'Без ответственного'),
   ...(task ? {stageTask:{title:task.title,due:task.due,status:task.status,assigneeName:assigneeName||'Не подключён'}} : {})};
 });
}
function moveInquiry(s: InquiryState, a: Actor, i: Inquiry, b: Record<string,unknown>) {
 exact(b, ['id','revision','stage','assigneeId']);
 const stage = b.stage as (typeof inquirySalesStages)[number];
 if (!inquirySalesStages.includes(stage)) throw new Denied(400, 'Выберите этап заявки');
 if (i.orderId) throw new Denied(409, 'Обращение уже переведено в сделку');
 if (inquirySalesStage(i) === stage && !(stage==="Новая заявка"&&i.status==="Новое"&&!i.salesStage&&!i.takenAt)) return {id:i.id};
 if (b.revision !== i.revision) throw new Denied(409, 'Обращение изменено. Обновите данные.');
 const manager = s.actors.find(actor=>actor.id===i.managerId && actor.active && commercial(actor)) ?? a;
 const candidates = s.actors.filter(actor=>actor.active && canHandleInquiryStage(stage,actor.role));
 let assignee = manager;
 if (b.assigneeId !== undefined) {
  const chosen = candidates.find(actor=>actor.id===b.assigneeId);
  if (!chosen) throw new Denied(400, 'Выберите подключённого сотрудника для этого этапа');
  assignee = chosen;
 } else if (candidates.length > 1) {
  throw new Denied(409, 'Выберите ответственного за этап');
 } else if (candidates.length === 1) {
  assignee = candidates[0];
 }
 if (i.history.length>=200) throw new Denied(409,'Достигнут лимит истории обращения');
 const task = stage==='Отказ' ? undefined : createTeamHandoff(s,a,assignee,salesStageActions[stage],
  ['Клиент: '+i.client, 'Запрос: '+i.subject, 'Менеджер: '+manager.name].join('\n'));
 cancelTeamHandoff(s,i.stageTaskId);
 history(i,a,'Этап продаж: '+inquirySalesStage(i)+' → '+stage+(task?' · Ответственный: '+assignee.name:''));
 i.salesStage=stage;
 i.stageTaskId=task?.id;
 i.managerId=manager.id;
 if(stage==='Отказ'){i.status='Отказ';i.callback=''}
 else if(i.status==='Отказ'){i.status='Новое'}
 i.revision++;
 return {id:i.id};
}
export function executeInquiry(s:InquiryState,a:Actor,action:string,b:Record<string,unknown>){
 if(!commercial(a))throw new Denied();s.inquiries??=[];
 if(action==='inquiry-create'){
  exact(b,['id','client','phone','source','subject','status','callback','note']);const id=text(b.id,36,true);if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw new Denied(400,'Некорректный номер обращения');
  const v=values(b),note=text(b.note,1500,true),creationKey=JSON.stringify({...v,note}),existing=s.inquiries.find(i=>i.id===id);
  if(existing){if(existing.createdBy!==a.id||!allowed(a,existing)||existing.creationKey!==creationKey)throw new Denied(409,'Номер обращения уже использован');return {id};}
  if(s.inquiries.length>=2000)throw new Denied(409,'Достигнут лимит: 2000 обращений');
  const now=new Date().toISOString(),i:Inquiry={id,...v,managerId:a.id,createdBy:a.id,createdAt:now,updatedAt:now,revision:1,history:[],creationKey};history(i,a,'Первое обращение · '+v.status+' · '+note);s.inquiries.unshift(i);return {id};
 }
 const i=s.inquiries.find(i=>i.id===b.id&&allowed(a,i));if(!i)throw new Denied(404,'Обращение недоступно');
 if(action==='inquiry-stage')return moveInquiry(s,a,i,b);
 if(action==='inquiry-take'){
  exact(b,['id','revision']);
  if(a.role!=='manager'||i.managerId!==a.id)throw new Denied();
  if(i.takenBy===a.id)return {id:i.id};
  if(i.orderId||i.status!=='Новое'||i.revision!==b.revision)throw new Denied(409,'Обновите карточку');
  i.takenBy=a.id;i.takenAt=new Date().toISOString();history(i,a,'Заявка взята в работу');i.revision++;
  return {id:i.id};
 }
 if(action==='inquiry-update'){
  exact(b,['id','revision','client','phone','source','subject','status','callback','note']);if(i.orderId)throw new Denied(409,'Обращение уже переведено в сделку');if(b.revision!==i.revision)throw new Denied(409,'Обращение изменено. Обновите данные и проверьте результат разговора.');
  const v=values(b,i.createdBy==='telegram-secretary'||(i.createdBy==='sales-mail'||i.createdBy==='social-inbox'||i.createdBy==='crm-channel')),note=text(b.note,1500,true);history(i,a,v.status+' · '+note+(v.callback?' · Перезвон: '+new Date(v.callback).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'}):''));if(v.status==='Отказ'){cancelTeamHandoff(s,i.stageTaskId);i.stageTaskId=undefined;i.salesStage='Отказ'}
  else if(i.status==='Отказ'){i.salesStage='Новая заявка'}
  Object.assign(i,v);if(i.managerId===a.id&&!i.takenAt){i.takenAt=new Date().toISOString();i.takenBy=a.id;}if(!i.managerId)i.managerId=a.id;i.revision++;return {id:i.id};
 }
 if(action==='inquiry-convert'){
  exact(b,['id','revision','title','address','system','quantity','area','due']);
  if(i.orderId)return {id:i.orderId};
  if(b.revision!==i.revision)throw new Denied(409,'Обращение изменено. Обновите данные.');
  if(s.orders.length>=100)throw new Denied(409,'Достигнут лимит первого рабочего контура: 100 объектов');
  if(!i.managerId)i.managerId=a.id;
  if(!s.actors.some(a=>a.id===i.managerId&&a.active&&commercial(a)))throw new Denied(409,'Менеджер обращения больше не подключён');
  const title=text(b.title,160,true),address=text(b.address,400,true),system=text(b.system,160,true),due=text(b.due,10,true);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due)throw new Denied(400,'Проверьте срок объекта');
  if(typeof b.quantity!=='number'||!Number.isSafeInteger(b.quantity)||b.quantity<1||b.quantity>10000||typeof b.area!=='number'||!Number.isFinite(b.area)||b.area<0||b.area>100000)throw new Denied(400,'Проверьте количество и площадь');
  const stage:SalesStage=i.status==='Отказ'?'Новая заявка':inquirySalesStage(i);
  const id='P1-'+crypto.randomUUID().slice(0,8).toUpperCase();
  const order:Order&WorkflowFields={id,title,client:i.client,address,system,quantity:b.quantity,area:Math.round(b.area*100)/100,due,managerId:i.managerId,engineerId:'',productionId:'',installerId:'',stage:['Расчёт КП','КП отправлено'].includes(stage)?'Подготовка КП':['Согласование','Договор','Отказ'].includes(stage)?'Согласование':'Новая заявка',task:'',assembly:'',installation:'',report:'',readiness:0,contract:0,paid:0,purchase:0,cost:0,quote:0,revision:1,source:i.source,phone:i.phone,email:'',salesStage:stage,executionStage:'Не запущено',priority:'normal'};
  history(i,a,'Переведено в сделку '+id);i.orderId=id;i.status='В сделке';i.callback='';i.revision++;s.orders.unshift(order);if(!i.stageTaskId)firstTask(s,a,order);
  s.audit.push({id:crypto.randomUUID(),at:new Date().toISOString(),actorId:a.id,orderId:id,action:'inquiry-convert',result:'Создана сделка из обращения: '+i.subject});return {id};
 }
 throw new Denied(404);
}
