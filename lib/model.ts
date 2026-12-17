import {workflowStages} from './workflow-shared.ts';
export type Role = 'logistician'|'marketing'|'lawyer'|'deputy'|'director'|'manager'|'engineer'|'production'|'installer'|'accountant'|'customer'|'partner';
export const roles: Record<Role,string> = {logistician:'Логист',marketing:'Маркетинг',lawyer:'Юрист',deputy:'Заместитель директора',director:'Руководитель',manager:'Менеджер',engineer:'Инженер',production:'Производство',installer:'Монтажник',accountant:'Бухгалтер',customer:'Заказчик биржи',partner:'Исполнитель биржи'};
export type Actor = {id:string; name:string; role:Role; active:boolean; executionOnly?:boolean};
export const actors: Actor[] = [
 {id:'head',name:'Руководитель · демо',role:'director',active:true},
 {id:'manager-a',name:'Менеджер А · демо',role:'manager',active:true},
 {id:'manager-b',name:'Менеджер Б · демо',role:'manager',active:true},
 {id:'engineer',name:'Инженер · демо',role:'engineer',active:true},
 {id:'factory',name:'Мастер цеха · демо',role:'production',active:true},
 {id:'installer',name:'Бригада №1 · демо',role:'installer',active:true},
 {id:'accountant',name:'Бухгалтер · демо',role:'accountant',active:true},
 {id:'customer-a',name:'Заказчик «Сосны» · демо',role:'customer',active:true},
 {id:'customer-b',name:'Заказчик «Берег» · демо',role:'customer',active:true},
 {id:'partner-a',name:'Монтажный партнёр · демо',role:'partner',active:true},
 {id:'partner-b',name:'Производственный партнёр · демо',role:'partner',active:true}
];
export const stages = ['Новая заявка','Подготовка КП','Согласование','Производство','Монтаж','Завершён'] as const;
export type Stage = typeof stages[number];
export type ShipmentBatch={id:string;quantity:number;at:string;by:string;name:string};
export type Order = {batches?:ShipmentBatch[];id:string; title:string; client:string; address:string; deliveryMode?:"delivery"|"pickup"; deliveryDue?:string; deliveryAddress?:string; receiverName?:string; receiverPhone?:string; installationMode?:"with"|"without"; installationFee?:number; installationApplicants?:string[]; managerId:string; engineerId:string; productionId:string; installerId:string;installerProfileId?:string; engineerName?:string; productionName?:string; installerName?:string; stage:Stage; due:string; quantity:number; area:number; system:string; task:string; assembly:string; installation:string; readiness:number; report:string; updRequest?:{orderId:string;createdAt:string;status:'awaiting_diadok'}; estimateOnly?:Record<string,boolean>; supplierExpenseKind?:Record<string,keyof typeof import('./order-pack.ts').expenseKinds>; realizationRecordId?:string; writeoff?:{fingerprint:string;by:string;at:string}; expenseChecks?:Record<string,import('./order-pack.ts').ExpenseConfirmation>; paymentPlan?:'full'|'split'; shipment?:{at:string;by:string;name:string}; contract:number; paid:number; purchase:number; cost:number; quote:number; revision:number; source:string};
export type Grant = {actorId:string; orderId:string; expires:string; reason:string; issuedBy:string};
export type Audit = {id:string; at:string; actorId:string; action:string; orderId:string|null; result:string};
export type Notice = {id:string; orderId:string; recipientId:string; text:string; status:'simulation'; at:string};
export type State = {orders:Order[]; actors:Actor[]; grants:Grant[]; audit:Audit[]; notices:Notice[]};
export type Identity = {ownerId:string; actorId:string};
export class Denied extends Error {status:number; constructor(status=403,message='Доступ запрещён'){super(message);this.status=status;}}
export function seed():State {
 const data = [
  ['D-1001','Панорамное остекление','Демо-клиент «Сосны»','Демо-объект А, Московская область','manager-a','Подготовка КП','2026-10-26',8,46,'Тёплый алюминий',1480000,0,710000,1010000,15],
  ['D-1002','Входная группа','Демо-клиент «Атриум»','Демо-объект Б, Москва','manager-a','Производство','2026-10-28',3,18,'Входная группа',820000,656000,300000,530000,65],
  ['D-1003','Раздвижные порталы','Демо-клиент «Берег»','Демо-объект В, Московская область','manager-b','Монтаж','2026-10-23',2,24,'Подъёмно-раздвижная система',1230000,984000,510000,810000,100],
  ['D-1004','Алюминиевый фасад','Демо-клиент «Квартал»','Демо-объект Г, Москва','manager-b','Согласование','2026-11-02',12,92,'Стоечно-ригельный фасад',2840000,0,1250000,1910000,0],
  ['D-1005','Окна для террасы','Демо-клиент «Парк»','Демо-объект Д, Московская область','manager-a','Новая заявка','2026-11-05',6,32,'Тёплый алюминий',0,0,0,0,0],
  ['D-1006','Двери для павильона','Демо-клиент «Линия»','Демо-объект Е, Москва','manager-b','Завершён','2026-10-20',4,16,'Холодный алюминий',420000,420000,140000,270000,100]
 ];
 const orders=data.map((d,i)=>({id:d[0],title:d[1],client:d[2],address:d[3],managerId:d[4],stage:d[5],due:d[6],quantity:d[7],area:d[8],system:d[9],contract:d[10],paid:d[11],purchase:d[12],cost:d[13],readiness:d[14],engineerId:i===3?'engineer-other':'engineer',productionId:i===3?'factory-other':'factory',installerId:i===2||i===5?'installer':'installer-other',task:'Проверить геометрию, узлы примыкания и комплектность.',assembly:'Подготовить профиль, собрать рамы, провести ОТК.',installation:'Проверить проёмы, выполнить крепление и монтажный шов. Зафиксировать результат.',report:i===5?'Демонстрационный фотоотчёт: этап завершён.':'Фотоотчёт ещё не добавлен.',quote:d[10],revision:1,source:i%2?'Рекомендация · демо':'Telegram · демо'} as Order));
 return {orders,actors:structuredClone(actors),grants:[],audit:[],notices:[]};
}
export function actorOf(state:State,id:string):Actor {const a=state.actors.find(x=>x.id===id&&x.active);if(!a)throw new Denied(403);return a;}
export function visible(actor:Actor,order:Order):boolean {
 if(!actor.active)return false;
 switch(actor.role){case 'director':case 'accountant':return true;case 'manager':return order.managerId===actor.id;case 'engineer':return order.engineerId===actor.id&&(!actor.executionOnly||workflowStages(order).executionStage!=='Не запущено');case 'production':return order.productionId===actor.id;case 'installer':return order.installerId===actor.id;default:return false;}
}
export function getOrder(state:State,actor:Actor,id:string):Order {const o=state.orders.find(x=>x.id===id);if(!o||!visible(actor,o))throw new Denied(404,'Объект недоступен');return o;}
export function economicAccess(state:State,actor:Actor,order:Order,now=Date.now()):boolean {return visible(actor,order)&&(actor.role==='director'||(actor.role==='manager'&&state.grants.some(g=>g.actorId===actor.id&&g.orderId===order.id&&Date.parse(g.expires)>now)));}
export function project(state:State,a:Actor,o:Order){
 if(!visible(a,o))throw new Denied(404,'Объект недоступен');
 const base:Record<string,unknown>={id:o.id,title:o.title,stage:o.stage,due:o.due,revision:o.revision};
 if(o.batches&&['director','accountant','production','engineer'].includes(a.role))base.batches=o.batches;
 if(['director','accountant','production'].includes(a.role)){
  base.readiness=o.readiness;
  base.paymentPlan=o.paymentPlan;
  base.paidPercent=o.contract>0?Math.min(100,Math.floor(o.paid*100/o.contract)):0;
  base.shipment=o.shipment;
  if(['director','accountant'].includes(a.role))base.updRequest=o.updRequest;
 }
 if(['director','manager'].includes(a.role))Object.assign(base,{client:o.client,address:o.address,managerId:o.managerId,source:o.source,contract:o.contract,paid:o.paid,balance:Math.max(0,o.contract-o.paid),quote:o.quote});
 if(['director','manager'].includes(a.role))Object.assign(base,{deliveryMode:o.deliveryMode,receiverName:o.receiverName,receiverPhone:o.receiverPhone,installationMode:o.installationMode,installationFee:o.installationFee});
 if(a.role==='accountant')Object.assign(base,{address:o.address,client:o.client,contract:o.contract,paid:o.paid,balance:Math.max(0,o.contract-o.paid)});
 if(['director','manager','engineer','production','installer'].includes(a.role))Object.assign(base,{system:o.system,quantity:o.quantity,area:o.area,readiness:o.readiness});
 if(['director','engineer'].includes(a.role))base.technicalTask=o.task;
 if(a.role==='engineer'&&a.executionOnly)Object.assign(base,{address:o.address,shipment:o.shipment});
 if(['director','production'].includes(a.role))base.assembly=o.assembly;
 if(['director','installer'].includes(a.role))Object.assign(base,{address:o.address,installation:o.installation,report:o.report});
 if(economicAccess(state,a,o))Object.assign(base,{purchase:o.purchase,cost:o.cost,profit:o.contract-o.cost});
 const docs=a.role==='director'?['quote','technical','invoice','closing','installation']:a.role==='manager'?['quote','invoice','closing']:a.role==='accountant'?['invoice','closing']:['engineer','production'].includes(a.role)?['technical']:['installation'];
 base.documents=docs;return base;
}
export function overview(state:State,a:Actor){
 const orders=state.orders.filter(o=>visible(a,o));
 const rows=orders.map(o=>project(state,a,o));
 const summary:Record<string,number>={orders:rows.length,active:orders.filter(o=>o.stage!=='Завершён').length};
 if(['director','manager','accountant'].includes(a.role))Object.assign(summary,{contract:orders.reduce((s,o)=>s+o.contract,0),paid:orders.reduce((s,o)=>s+o.paid,0)});
 if(a.role==='director')Object.assign(summary,{cost:orders.reduce((s,o)=>s+o.cost,0),profit:orders.reduce((s,o)=>s+o.contract-o.cost,0)});
 return {actor:a,orders:rows,summary,grants:a.role==='director'?state.grants:state.grants.filter(g=>g.actorId===a.id),audit:a.role==='director'?state.audit.slice(-40).reverse():state.audit.filter(x=>x.actorId===a.id).slice(-10).reverse(),notices:state.notices.filter(n=>a.role==='director'||n.recipientId===a.id).slice(-20).reverse(),staff:a.role==='director'?state.actors:[]};
}
export function log(state:State,a:Actor,action:string,orderId:string|null,result:string){state.audit.push({id:crypto.randomUUID(),at:new Date().toISOString(),actorId:a.id,action,orderId,result});state.audit=state.audit.slice(-300);}
function exact(body:Record<string,unknown>,keys:string[]){if(Object.keys(body).some(k=>!keys.includes(k)))throw new Denied(400,'В запросе есть недопустимые поля');}
function money(v:unknown){if(!Number.isSafeInteger(v)||Number(v)<0||Number(v)>100_000_000)throw new Denied(400,'Некорректная сумма');return Number(v);}
export function execute(state:State,a:Actor,action:string,body:Record<string,unknown>):unknown {
 if(action==='telegram-lead'){
  exact(body,[]);if(a.role!=='director')throw new Denied();
  const managers=state.actors.filter(m=>m.role==='manager'&&m.active).sort((x,y)=>state.orders.filter(o=>o.managerId===x.id&&o.stage!=='Завершён').length-state.orders.filter(o=>o.managerId===y.id&&o.stage!=='Завершён').length);
  if(!managers.length)throw new Denied(409,'Нет доступного менеджера');
  const projected=execute(state,managers[0],'create',{kind:'windows'}) as {id:string};const o=state.orders.find(x=>x.id===projected.id)!;o.source='Telegram CRM · симуляция';
  state.notices.push({id:crypto.randomUUID(),orderId:o.id,recipientId:managers[0].id,text:`P1 CONTROL · ${o.id}: вам назначена новая заявка. Откройте её в кабинете.`,status:'simulation',at:new Date().toISOString()});
  log(state,a,action,o.id,'Заявка из бота автоматически распределена');return project(state,a,o);
 }
 if(action==='create'){
  exact(body,['kind']);if(!['director','manager'].includes(a.role))throw new Denied();
  const kinds:Record<string,string>={windows:'Окна',portal:'Портал',facade:'Фасад'};if(typeof body.kind!=='string'||!kinds[body.kind])throw new Denied(400);
  if(state.orders.length>=50)throw new Denied(400,'Лимит демонстрационных заявок: 50');
  const template=seed().orders[4];const o:Order={...template,id:'D-'+crypto.randomUUID().slice(0,8).toUpperCase(),title:kinds[body.kind]+' · тестовая заявка',client:'Вымышленный клиент',address:'Тестовый объект, без реального адреса',managerId:a.role==='manager'?a.id:'manager-a',contract:0,paid:0,cost:0,purchase:0,quote:0,source:'Кабинет · демо'};state.orders.push(o);log(state,a,action,o.id,'Создана тестовая заявка');return project(state,a,o);
 }
 if(action==='grant'){
  exact(body,['actorId','orderId','days']);if(a.role!=='director')throw new Denied();const target=actorOf(state,String(body.actorId));const o=getOrder(state,a,String(body.orderId));if(target.role!=='manager'||o.managerId!==target.id||![1,7,30].includes(Number(body.days)))throw new Denied(400,'Разрешение только менеджеру своей сделки на 1, 7 или 30 дней');
  state.grants=state.grants.filter(g=>!(g.actorId===target.id&&g.orderId===o.id));state.grants.push({actorId:target.id,orderId:o.id,expires:new Date(Date.now()+Number(body.days)*86400000).toISOString(),issuedBy:a.id,reason:'Просмотр экономики своей сделки — демонстрационное разрешение руководителя'});log(state,a,action,o.id,'Выдано отдельное разрешение');return {ok:true};
 }
 if(action==='revoke'){
  exact(body,['actorId','orderId']);if(a.role!=='director')throw new Denied();state.grants=state.grants.filter(g=>!(g.actorId===body.actorId&&g.orderId===body.orderId));log(state,a,action,String(body.orderId),'Разрешение отозвано');return {ok:true};
 }
 const o=getOrder(state,a,String(body.orderId));
 if(action==='status'){
  exact(body,['orderId','stage','revision']);if(body.revision!==o.revision)throw new Denied(409,'Карточка изменена. Обновите её.');
  const next=String(body.stage) as Stage;const index=stages.indexOf(o.stage);if(stages[index+1]!==next)throw new Denied(400,'Доступен только следующий этап');
  if(!(a.role==='director'||(a.role==='manager'&&index<3)||(a.role==='production'&&index===3)||(a.role==='installer'&&index===4)))throw new Denied();o.stage=next;o.revision++;queueHandoff(state,o);log(state,a,action,o.id,'Этап обновлён; следующее задание сформировано');return project(state,a,o);
 }
 if(action==='quote'){
  exact(body,['orderId','amount','revision']);if(!['director','manager'].includes(a.role))throw new Denied();if(body.revision!==o.revision)throw new Denied(409,'Карточка изменена');o.quote=money(body.amount);o.revision++;log(state,a,action,o.id,'Черновик КП обновлён');return project(state,a,o);
 }
 if(action==='payment'){
  exact(body,['orderId','amount','revision']);if(!['director','accountant'].includes(a.role))throw new Denied();if(body.revision!==o.revision)throw new Denied(409,'Карточка изменена');const amount=money(body.amount);if(amount>o.contract)throw new Denied(400,'Оплата не может превышать сумму договора');o.paid=amount;o.revision++;log(state,a,action,o.id,'Учебная оплата обновлена');return project(state,a,o);
 }
 if(action==='readiness'){
  exact(body,['orderId','value','revision']);if(!['director','production'].includes(a.role))throw new Denied();if(body.revision!==o.revision)throw new Denied(409,'Карточка изменена');const v=Number(body.value);if(![0,25,50,75,100].includes(v))throw new Denied(400);o.readiness=v;o.revision++;log(state,a,action,o.id,'Готовность обновлена');return project(state,a,o);
 }
 if(action==='report'){
  exact(body,['orderId','revision']);if(!['director','installer'].includes(a.role))throw new Denied();if(body.revision!==o.revision)throw new Denied(409,'Карточка изменена');o.report='Тестовый отчёт: проверены крепления, геометрия и монтажные швы. Реальные фото не загружались.';o.revision++;log(state,a,action,o.id,'Учебный отчёт добавлен');return project(state,a,o);
 }
 if(action==='notice'){
  exact(body,['orderId']);if(!['director','manager'].includes(a.role))throw new Denied();const recipientId=o.managerId;const notice:Notice={id:crypto.randomUUID(),orderId:o.id,recipientId,text:`P1 CONTROL · ${o.id}: обновлено задание. Откройте защищённую карточку в кабинете.`,status:'simulation',at:new Date().toISOString()};state.notices.push(notice);state.notices=state.notices.slice(-100);log(state,a,action,o.id,'Сформирована симуляция, отправки нет');return notice;
 }
 throw new Denied(404,'Операция не найдена');
}
export function documentText(state:State,a:Actor,id:string,kind:string){
 const o=getOrder(state,a,id);const p=project(state,a,o);if(!(p.documents as string[]).includes(kind))throw new Denied();
 const header=`P1 CONTROL · КОМПАНИЯ\nУЧЕБНЫЙ ДОКУМЕНТ · НЕ ДЛЯ ОПЛАТЫ\n${o.id} · ${o.title}\n`;
 if(kind==='quote')return header+`Демонстрационный черновик КП\nКлиент: ${o.client}\nСостав: ${o.quantity} изделий, ${o.area} м²\nСистема: ${o.system}\nПредложение: ${o.quote.toLocaleString('ru-RU')} ₽\nВерсия: ${o.revision}\nНе является реальным коммерческим предложением.\n`;
 if(kind==='invoice'||kind==='closing')return header+`${kind==='invoice'?'Учебный счёт':'Учебный закрывающий документ'}\n${o.client}\nПо договору: ${o.contract} ₽\nОплачено: ${o.paid} ₽\nБанковские реквизиты отсутствуют.\n`;
 if(kind==='technical')return header+`Техническое задание\n${o.system}\nКоличество: ${o.quantity}; площадь: ${o.area} м²\n${o.task}\n${o.assembly}\nПроверить рабочие чертежи перед запуском. Данные демонстрационные.\n`;
 return header+`Монтажное задание\nАдрес: ${o.address}\n${o.installation}\nСрок: ${o.due}\n${o.report}\n`;
}

export function queueHandoff(state:State,o:Order){
 let recipientId=o.stage==='Подготовка КП'?o.managerId:o.stage==='Согласование'?o.engineerId:o.stage==='Производство'?o.productionId:o.stage==='Монтаж'?o.installerId:(state.actors.find(a=>a.active&&a.role==='accountant')?.id||'');
 const needsAssignment=!state.actors.some(a=>a.id===recipientId&&a.active);if(needsAssignment)recipientId=state.actors.find(a=>a.active&&a.role==='director')?.id||'head';
 const id=`handoff:${o.id}:${o.revision}`;if(state.notices.some(n=>n.id===id))return;
 state.notices.push({id,orderId:o.id,recipientId,text:`P1 CONTROL · ${o.id}: этап «${o.stage}». ${needsAssignment?'Назначьте ответственного сотрудника.':'Вам назначено следующее действие.'} Откройте задание в кабинете.`,status:'simulation',at:new Date().toISOString()});
 state.notices=state.notices.slice(-100);
}
