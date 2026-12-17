import {Denied,getOrder,log,type Actor,type State} from './model.ts';
import {workflowStages,type WorkflowFields} from './workflow-shared.ts';
import {supplyStatuses,type EngineeringState,type SupplyRequest,type SupplyItem} from './engineering-shared.ts';
export function engineeringAccess(a:Actor){if(!a.active||!['director','engineer','production'].includes(a.role))throw new Denied();}
// An explicit assignment narrows access to one engineer. Unassigned objects share a technical queue.
export function technicalAccess(actor:Actor,order:State['orders'][number]){
 return actor.active&&actor.role==='engineer'&&(!order.engineerId||order.engineerId===actor.id);
}
export function engineeringOrder(state: State, actor: Actor, id: string) {
 const order = actor.active && actor.role === 'engineer'
  ? state.orders.find(order => order.id === id && technicalAccess(actor,order))
  : undefined;
 return order ?? getOrder(state, actor, id);
}
export function engineeringObjects(state: State, actor: Actor) {
 engineeringAccess(actor);
 return state.orders.flatMap(order => {
  try { engineeringOrder(state, actor, order.id); } catch { return []; }
  const {id,title,address,system,due,deliveryMode,deliveryDue,revision} = order;
  const details=order as typeof order & WorkflowFields;
  const contact = actor.role === 'production' ? {} : {
   client:order.client,
   managerName:state.actors.find(a=>a.id===order.managerId)?.name||'',
   engineerName:state.actors.find(a=>a.id===order.engineerId)?.name||order.engineerName||'',
   productionName:state.actors.find(a=>a.id===order.productionId)?.name||order.productionName||'',
   installerName:state.actors.find(a=>a.id===order.installerId)?.name||order.installerName||'',
   executionStage:workflowStages(order).executionStage,
   readiness:order.readiness,installationMode:order.installationMode,
   assembly:order.assembly,installation:order.installation,report:order.report,
   contactChannel:details.contactChannel,
   telegramContact:details.telegramContact,
   maxContact:details.maxContact,
   quantity:order.quantity,area:order.area,technicalTask:order.task,
   email:(order as typeof order & {email?:string}).email || '',
   phone:(order as typeof order & {phone?:string}).phone || '',
   deliveryAddress:order.deliveryAddress || order.address,
   receiverName:order.receiverName || '',
   receiverPhone:order.receiverPhone || '',
  };
  return [{id,title,address:actor.role==='production'?'':address,system,due,deliveryMode,deliveryDue,revision,inExecution:workflowStages(order).executionStage!=='Не запущено',...contact}];
 });
}
function exact(b:Record<string,unknown>,keys:string[]){if(Object.keys(b).some(k=>!keys.includes(k)))throw new Denied(400,'Недопустимые поля заявки');}
function text(v:unknown,max:number,required=false){if(typeof v!=='string'||v.length>max||required&&!v.trim()||typeof v==='string'&&/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v))throw new Denied(400,'Проверьте поля заявки');return v.trim();}
function uuid(v:unknown){const id=text(v,36,true);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))throw new Denied(400);return id;}
function day(v:unknown){const s=text(v,10,true),d=new Date(s+'T12:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)throw new Denied(400,'Укажите дату, к которой нужны материалы');return s;}
export function supplyProjection(s:EngineeringState,a:Actor){engineeringAccess(a);if(a.role==='production')return [];return (s.supplyRequests||[]).filter(r=>{try{engineeringOrder(s,a,r.orderId);return a.role==='director'||r.authorId===a.id}catch{return false}});}
export function executeSupply(s:EngineeringState,a:Actor,action:string,b:Record<string,unknown>){
 engineeringAccess(a);if(a.role==='production')throw new Denied();
 s.supplyRequests??=[];const id=uuid(b.id),existing=s.supplyRequests.find(r=>r.id===id),now=new Date().toISOString();
 if(action==='supply-save'){
  exact(b,['id','orderId','revision','neededBy','comment','items']);const order=engineeringOrder(s,a,String(b.orderId));
  if(existing&&(existing.orderId!==order.id||a.role!=='director'&&existing.authorId!==a.id))throw new Denied();
  if(!Array.isArray(b.items)||b.items.length<1||b.items.length>15)throw new Denied(400,'Добавьте от 1 до 15 позиций');
  const items:SupplyItem[]=b.items.map(v=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Denied(400);exact(v,['name','article','quantity','unit']);if(typeof v.quantity!=='number'||!Number.isFinite(v.quantity)||v.quantity<0.001||v.quantity>1000000||Math.abs(v.quantity*1000-Math.round(v.quantity*1000))>0.000001)throw new Denied(400,'Количество: больше нуля, до трёх знаков после запятой');return {name:text(v.name,100,true),article:text(v.article,40),quantity:v.quantity,unit:text(v.unit,12,true)}});
  const value={orderId:order.id,neededBy:day(b.neededBy),comment:text(b.comment,300),items};
  if(existing){if(JSON.stringify({orderId:existing.orderId,neededBy:existing.neededBy,comment:existing.comment,items:existing.items})===JSON.stringify(value))return {id};if(existing.status!=='draft')throw new Denied(409,'Отправленную заявку нельзя изменять');if(b.revision!==existing.revision)throw new Denied(409,'Заявка уже изменена. Обновите данные');Object.assign(existing,value,{revision:existing.revision+1,updatedAt:now});}
  else{if(b.revision!==0)throw new Denied(409);if(s.supplyRequests.length>=1000)throw new Denied(409,'Достигнут лимит заявок');s.supplyRequests.unshift({id,...value,authorId:a.id,authorName:a.name.slice(0,120),status:'draft',decision:'',revision:1,createdAt:now,updatedAt:now,submittedAt:''});}
  log(s,a,action,order.id,'Сохранён черновик заявки на материалы');return {id};
 }
 exact(b,['id','revision','status','decision']);if(!existing)throw new Denied(404,'Заявка не найдена');engineeringOrder(s,a,existing.orderId);if(a.role!=='director'&&existing.authorId!==a.id)throw new Denied();
 const status=String(b.status) as SupplyRequest['status'];if(!Object.hasOwn(supplyStatuses,status))throw new Denied(400);const decision=text(b.decision??'',300);
 if(action!=='supply-status')throw new Denied(404);
 if(a.role!=='director'&&!['submitted','cancelled'].includes(status))throw new Denied();
 if(a.role!=='director'&&status==='cancelled'&&!['draft','submitted'].includes(existing.status))throw new Denied(403,'После согласования заявку отменяет руководитель');
 if(existing.status===status)return {id};if(b.revision!==existing.revision)throw new Denied(409,'Заявка уже изменена. Обновите данные');
 const transitions:Record<SupplyRequest['status'],string[]>={draft:['submitted','cancelled'],submitted:['approved','rejected','cancelled'],approved:['ordered','cancelled'],ordered:['received','cancelled'],received:[],rejected:[],cancelled:[]};
 if(!transitions[existing.status].includes(status))throw new Denied(409,'Этот переход статуса недоступен');if(status==='rejected'&&!decision)throw new Denied(400,'Укажите причину отказа');
 Object.assign(existing,{status,decision,revision:existing.revision+1,updatedAt:now,...status==='submitted'?{submittedAt:now}:{}});log(s,a,action,existing.orderId,'Заявка на материалы: '+supplyStatuses[status]);return {id};
}
