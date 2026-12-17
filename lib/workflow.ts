import {technicalAccess,engineeringOrder} from './engineering.ts';
import {Denied,getOrder,visible,type Actor,type Order} from './model.ts';
import type {MarketplaceState} from './marketplace.ts';
import {clientTypes,contactChannels,type ContactChannel,type ClientType,salesStageActions,salesStages,executionStages,workflowStages,isOpenOrder,type WorkflowFields,type WorkTask} from './workflow-shared.ts';
export type WorkflowState=MarketplaceState&{tasks?:WorkTask[]};
type WorkOrder=Order&WorkflowFields;
const commercial=(a:Actor)=>['director','manager'].includes(a.role);
function exact(b:Record<string,unknown>,keys:string[]){if(Object.keys(b).some(k=>!keys.includes(k)))throw new Denied(400,'Недопустимые поля запроса');}
function text(v:unknown,max:number,required=false){if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw new Denied(400,'Проверьте текстовые поля');return v.trim();}
export function customerContact(b:Record<string,unknown>, current:WorkflowFields={}){
 const contactChannel=b.contactChannel??current.contactChannel??'unspecified';
 if(typeof contactChannel!=='string'||!Object.hasOwn(contactChannels,contactChannel))throw new Denied(400,'Выберите канал связи');
 const telegramContact=b.telegramContact===undefined?current.telegramContact??'':text(b.telegramContact,100);
 const maxContact=b.maxContact===undefined?current.maxContact??'':text(b.maxContact,180);
 return {contactChannel:contactChannel as ContactChannel,telegramContact,maxContact};
}
function revision(o:Order,v:unknown){if(v!==o.revision)throw new Denied(409,'Карточка изменена другим сотрудником. Обновите данные.');}
function due(v:unknown){const s=text(v,30,true);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?(Z|\+03:00)$/.test(s)||!Number.isFinite(Date.parse(s)))throw new Denied(400,'Проверьте срок задачи');return new Date(s).toISOString();}
function log(s:WorkflowState,a:Actor,o:Order,action:string,result:string){s.audit.push({id:crypto.randomUUID(),at:new Date().toISOString(),actorId:a.id,orderId:o.id,action,result});s.audit=s.audit.slice(-1000);}
function eligible(s:WorkflowState,o:Order,id:string){return s.actors.some(a=>a.id===id&&a.active&&visible(a,o));}
function handoff(s:WorkflowState,a:Actor,o:Order,title:string,assigneeId:string){
  s.tasks??=[];
  const id='auto:'+o.id+':'+o.revision;
  const fallback=s.actors.find(x=>x.id===o.managerId&&x.active)?.id||s.actors.find(x=>x.role==='director'&&x.active)?.id||a.id;
  const assigned=eligible(s,o,assigneeId)?assigneeId:fallback;
  const task:WorkTask={id,orderId:o.id,title:assigned===assigneeId?title:title+' · назначить исполнителя',due:new Date(Date.now()+24*3600000).toISOString(),assigneeId:assigned,createdBy:a.id,status:'open',result:'',revision:1,createdAt:new Date().toISOString()};
  if(!s.tasks.some(t=>t.id===id||t.orderId===o.id&&t.status==='open'&&t.assigneeId===assigned&&t.title===task.title))s.tasks.push(task);
}
export function firstTask(s:WorkflowState,a:Actor,o:Order){handoff(s,a,o,'Связаться с клиентом и уточнить задачу',o.managerId);}
export function workflowProjection(s:WorkflowState,a:Actor){
  const orders=s.orders.filter(o=>visible(a,o)),ids=new Set(orders.map(o=>o.id));
  // Technical queue grants personal tasks only. Keep sales fields and audit scoped to visible orders.
  const taskObjects=a.role==='engineer'?s.orders.filter(o=>!ids.has(o.id)&&technicalAccess(a,o)).map(({id,title,revision})=>({id,title,revision})):[];
  const taskIds=new Set([...ids,...taskObjects.map(o=>o.id)]);
  const tasks=(s.tasks||[]).filter(t=>taskIds.has(t.orderId)&&(commercial(a)||t.assigneeId===a.id)).map(t=>({...t,assigneeName:s.actors.find(x=>x.id===t.assigneeId)?.name||'Сотрудник'}));
  const fields=Object.fromEntries(orders.map(base=>{const o=base as WorkOrder;return [o.id,{...(a.role==='engineer'&&a.executionOnly?{executionStage:workflowStages(o).executionStage}:workflowStages(o)),priority:o.priority||'normal',...(commercial(a)||a.role==='accountant'?{phone:o.phone||'',email:o.email||'',clientType:o.clientType??'unspecified',...customerContact({},o)}:{}),...(commercial(a)?{engineerId:o.engineerId,productionId:o.productionId,installerId:o.installerId,engineerName:o.engineerName??'',productionName:o.productionName??'',installerName:o.installerName??''}:{}),managerName:s.actors.find(x=>x.id===o.managerId)?.name||'Не назначен'}]}));
  const timeline=s.audit.filter(e=>e.orderId&&ids.has(e.orderId)&&(commercial(a)||e.actorId===a.id)).slice(-200).reverse().map(e=>({...e,actorName:s.actors.find(x=>x.id===e.actorId)?.name||'Сотрудник'}));
  const now=Date.now();
  return {fields,tasks,taskObjects,timeline,workflow:{active:orders.filter(isOpenOrder).length,overdue:tasks.filter(t=>t.status==='open'&&Date.parse(t.due)<now).length,withoutTasks:orders.filter(o=>isOpenOrder(o)&&!tasks.some(t=>t.orderId===o.id&&t.status==='open')).length}};
}
export function executeWorkflow(s:WorkflowState,a:Actor,action:string,b:Record<string,unknown>){
  s.tasks??=[];
  const personal=a.role==='engineer'&&['task-create','task-complete','task-reschedule'].includes(action);
  const o=(personal?engineeringOrder:getOrder)(s,a,String(b.orderId)) as WorkOrder;
  if(action==='task-create'){
    exact(b,['orderId','id','title','due','assigneeId','revision']);
    const id=text(b.id,36,true);if(!/^[0-9a-f-]{36}$/i.test(id))throw new Denied(400,'Некорректный номер задачи');
    const title=text(b.title,300,true),deadline=due(b.due),assigneeId=text(b.assigneeId,40,true);
    if(personal ? assigneeId!==a.id : (!eligible(s,o,assigneeId)||!commercial(a)&&assigneeId!==a.id))throw new Denied(403,'Задача доступна только сотруднику этого объекта');
    const previous=s.tasks.find(t=>t.id===id);if(previous){if(previous.orderId!==o.id||previous.createdBy!==a.id||previous.title!==title||previous.due!==deadline||previous.assigneeId!==assigneeId)throw new Denied(409,'Номер задачи уже использован');return {id};}
    revision(o,b.revision);if(s.tasks.length>=2000)throw new Denied(409,'Достигнут лимит задач рабочего кабинета');
    s.tasks.push({id,orderId:o.id,title,due:deadline,assigneeId,createdBy:a.id,status:'open',result:'',revision:1,createdAt:new Date().toISOString()});o.revision++;log(s,a,o,action,'Поставлена задача: '+title);return {id};
  }
  if(action==='task-complete'||action==='task-reschedule'){
    exact(b,['orderId','taskId','taskRevision','revision',action==='task-reschedule'?'due':'result']);
    const t=s.tasks.find(t=>t.id===b.taskId&&t.orderId===o.id);if(!t)throw new Denied(404,'Задача недоступна');
    if(a.role!=='director'&&t.assigneeId!==a.id&&!(a.role==='manager'&&t.createdBy===a.id))throw new Denied();
    revision(o,b.revision);if(b.taskRevision!==t.revision||t.status!=='open')throw new Denied(409,'Задача уже изменена. Обновите данные.');
    if(action==='task-reschedule'){
      const deadline=due(b.due);
      if(deadline===t.due)return {ok:true};
      const format=new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'});
      const oldDeadline=format.format(new Date(t.due));
      t.due=deadline;t.revision++;o.revision++;
      log(s,a,o,action,'Перенесён срок: '+t.title+' · '+oldDeadline+' → '+format.format(new Date(deadline))+' (МСК)');
      return {ok:true};
    }
    t.result=text(b.result,1000,true);t.status='done';t.completedAt=new Date().toISOString();t.revision++;o.revision++;log(s,a,o,action,'Выполнена задача: '+t.title);return {ok:true};
  }
  if(action==='workflow'){
    exact(b,['orderId','pipeline','stage','revision']);revision(o,b.revision);
    const stage=String(b.stage),current=workflowStages(o);
    if(b.pipeline==='sales'){
      if(!commercial(a))throw new Denied();if(!salesStages.includes(stage as never))throw new Denied(400,'Неизвестный этап продаж');
      if(stage===current.salesStage)return {ok:true};
      if(stage==='Выиграна'&&o.contract<=0)throw new Denied(409,'Сначала укажите сумму согласованного договора');
      o.salesStage=stage as WorkOrder['salesStage'];
    }else if(b.pipeline==='execution'){
      if(!executionStages.includes(stage as never))throw new Denied(400,'Неизвестный этап исполнения');
      if(!commercial(a)&&!(a.role==='engineer'&&['Не запущено','Проектирование'].includes(current.executionStage)&&['Проектирование','Закупки'].includes(stage))&&!(a.role==='production'&&['Закупки','Производство'].includes(current.executionStage)&&['Производство','Готово к отгрузке'].includes(stage))&&!(a.role==='installer'&&['Доставка','Монтаж','Приёмка'].includes(current.executionStage)&&['Монтаж','Приёмка','Завершено'].includes(stage)))throw new Denied();
      if(stage===current.executionStage)return {ok:true};
      if(['Готово к отгрузке','Доставка','Монтаж','Приёмка','Завершено'].includes(stage)&&o.readiness!==100)throw new Denied(409,'Сначала подтвердите готовность изделий 100%');
      const shippedStages=['Доставка','Монтаж','Приёмка','Завершено'];
      if(shippedStages.includes(stage)&&!shippedStages.includes(current.executionStage)&&!o.shipment)throw new Denied(409,'Сначала подтвердите отпуск из цеха в обзоре объекта');
      if(stage==='Завершено'&&!o.report.trim())throw new Denied(409,'Добавьте отчёт по монтажу или приёмке');
      o.executionStage=stage as WorkOrder['executionStage'];
    }else throw new Denied(400,'Неизвестная воронка');
    const next=workflowStages(o);o.stage=next.executionStage==='Завершено'?'Завершён':['Монтаж','Приёмка'].includes(next.executionStage)?'Монтаж':next.executionStage!=='Не запущено'?'Производство':['Новая заявка','Замер / ТЗ'].includes(next.salesStage)?'Новая заявка':['Расчёт КП','КП отправлено'].includes(next.salesStage)?'Подготовка КП':'Согласование';
    o.revision++;log(s,a,o,action,(b.pipeline==='sales'?'Продажи':'Исполнение')+': '+stage);
    if(b.pipeline==='sales'&&stage!=='Отказ')handoff(s,a,o,salesStageActions[next.salesStage as keyof typeof salesStageActions],o.managerId);
    if(b.pipeline==='execution'&&!['Не запущено','Завершено'].includes(stage))handoff(s,a,o,({Проектирование:'Подготовить и проверить рабочие чертежи',Закупки:'Проверить заказ материалов и комплектность',Производство:'Изготовить изделия и подтвердить готовность','Готово к отгрузке':'Организовать отгрузку',Доставка:'Подтвердить доставку на объект',Монтаж:'Выполнить монтаж и добавить отчёт',Приёмка:'Согласовать приёмку и закрывающие документы'} as Record<string,string>)[stage],stage==='Проектирование'?o.engineerId:stage==='Производство'?o.productionId:['Монтаж','Приёмка'].includes(stage)?o.installerId:o.managerId);
    return {ok:true};
  }
  if(action==='details'){
    exact(b,['orderId','title','client','address','system','phone','email','source','priority','due','quantity','area','installationMode','installationFee','deliveryMode','receiverName','receiverPhone','clientType','contactChannel','telegramContact','maxContact','revision']);if(!commercial(a))throw new Denied();revision(o,b.revision);
    const before={system:o.system,quantity:o.quantity,area:o.area,installationMode:o.installationMode,deliveryMode:o.deliveryMode,address:o.address};
    Object.assign(o,installationTerms(b),deliveryTerms(b,o));
    const contact=customerContact(b,o);
    for(const key of ['title','client','address','system'] as const)if(b[key]!==undefined)o[key]=text(b[key],key==='address'?400:160,true);
    if(b.phone!==undefined)o.phone=text(b.phone,50);if(b.email!==undefined){const v=text(b.email,160);if(v&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw new Denied(400,'Проверьте email');o.email=v;}
    if(b.source!==undefined)o.source=text(b.source,160);if(b.priority!==undefined){if(!['normal','high'].includes(String(b.priority)))throw new Denied(400);o.priority=b.priority as 'normal'|'high';}
    if(b.due!==undefined){const v=text(b.due,10,true);if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new Denied(400,'Проверьте дату');o.due=v;}
    if(b.clientType!==undefined){if(!Object.hasOwn(clientTypes,String(b.clientType)))throw new Denied(400,'Выберите тип клиента');o.clientType=b.clientType as ClientType;}
    if(b.quantity!==undefined){
      if(typeof b.quantity!=='number'||!Number.isSafeInteger(b.quantity)||b.quantity<1||b.quantity>10000)throw new Denied(400,'Проверьте количество изделий');
      o.quantity=b.quantity;
    }
    if(b.area!==undefined){
      if(typeof b.area!=='number'||!Number.isFinite(b.area)||b.area<0||b.area>100000)throw new Denied(400,'Проверьте площадь');
      o.area=b.area;
    }
    const changed=before.system!==o.system||before.quantity!==o.quantity||before.area!==o.area;
    if((o.shipment||o.batches?.length)&&(changed||before.installationMode!==o.installationMode||before.deliveryMode!==o.deliveryMode||before.address!==o.address))
      throw new Denied(409,'После начала отгрузки состав заказа и условия доставки зафиксированы');
    if(changed&&o.readiness){
      o.readiness=0;
      log(s,a,o,action,'Изменены параметры изделий. Требуется повторная проверка готовности');
    }
    Object.assign(o,contact);
    o.revision++;log(s,a,o,action,'Обновлены данные клиента и объекта');return {ok:true};
  }
  if(action==='note'){
    exact(b,['orderId','text','revision']);revision(o,b.revision);const value=text(b.text,1500,true);o.revision++;log(s,a,o,action,value);return {ok:true};
  }
  throw new Denied(404);
}

export function installationTerms(b:Record<string,unknown>){
 if(b.installationMode===undefined&&b.installationFee===undefined)return {};
 if(!['with','without'].includes(String(b.installationMode)))throw new Denied(400,'Выберите условия монтажа');
 const fee=b.installationFee??0;
 if(typeof fee!=='number'||!Number.isFinite(fee)||fee<0||fee>1000000000)throw new Denied(400,'Проверьте стоимость монтажа');
 return {installationMode:b.installationMode as 'with'|'without',installationFee:b.installationMode==='with'?Math.round(fee*100)/100:0};
}

export function deliveryTerms(b:Record<string,unknown>,current?:Order){
 if(b.deliveryMode===undefined&&b.receiverName===undefined&&b.receiverPhone===undefined)return {};
 const mode=b.deliveryMode??current?.deliveryMode;
 if(mode!=='delivery'&&mode!=='pickup')throw new Denied(400,'Выберите доставку или самовывоз');
 if(current?.shipment&&current.deliveryMode&&mode!==current.deliveryMode)throw new Denied(409,'Способ получения уже зафиксирован при отпуске');
 if(mode==='pickup')return {deliveryMode:mode as 'pickup',receiverName:'',receiverPhone:''};
 const receiverName=text(b.receiverName??current?.receiverName,100,true);
 const receiverPhone=text(b.receiverPhone??current?.receiverPhone,40,true);
 if(!/^\+?[0-9 ()-]+$/.test(receiverPhone)||!/^\d{7,15}$/.test(receiverPhone.replace(/\D/g,'')))throw new Denied(400,'Укажите телефон встречающего на объекте');
 return {deliveryMode:mode as 'delivery',receiverName,receiverPhone};
}
