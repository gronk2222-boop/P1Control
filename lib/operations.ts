import {engineeringOrder,technicalAccess} from './engineering.ts';
import {deliveryTerms} from './workflow.ts';
import type {SupplierMail} from './supplier-mail.ts';
import {Denied, getOrder, visible, type Actor, type State} from './model.ts';
import {tripKinds,type TripKind,type LogisticsTrip,directoryKinds,supplierKinds, stockUnits,legalForms,equipmentEvents,type Equipment,type CoatingOrder, type DirectoryContact, type DirectoryKind, type StockMovement} from './operations-shared.ts';

export type OperationsState = State & {directory?: DirectoryContact[]; stock?: StockMovement[]; equipment?:Equipment[]; coating?:CoatingOrder[]; supplierMail?:SupplierMail[]; trips?:LogisticsTrip[]};

export const directoryRoles = ['director', 'manager', 'engineer', 'production', 'installer', 'accountant'];
export const stockRoles = ['director', 'engineer', 'production', 'accountant'];
const stockWriters = ['director', 'engineer', 'production'];
const stockKey = (m: StockMovement) => [m.warehouse, m.sku, m.unit].map(v => v.toLowerCase()).join('\u0000');

function field(value: unknown, limit = 180, required = false) {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
    throw new Denied(400, 'Проверьте обязательные поля и длину текста');
  }
  return value.trim();
}

export function directoryOverview(state: OperationsState, actor: Actor) {
  if (!directoryRoles.includes(actor.role)) throw new Denied();
  return {rows:(state.directory??[]).map(({telegramActorId,...row})=>actor.role==='director'?{...row,telegramActorId}:row),actorRole:actor.role,drivers:actor.role==='director'?state.actors.filter(a=>a.active&&['installer','production'].includes(a.role)).map(({id,name})=>({id,name})):[]};
}

export function saveDirectory(state: OperationsState, actor: Actor, b: Record<string, unknown>) {
  const kind = String(b.kind) as DirectoryKind;
  if (!Object.hasOwn(directoryKinds, kind)) throw new Denied(400, 'Выберите раздел справочника');
  if (!['director', 'manager'].includes(actor.role) && !(directoryRoles.includes(actor.role) && supplierKinds.has(kind)) && !(actor.role === 'installer' && ['dealer', 'installer'].includes(kind))) throw new Denied();
  const id = field(b.id, 36, true);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Denied(400);
  state.directory ??= [];
  const existing = state.directory.find(row => row.id === id);
  if (existing && (existing.kind !== kind || (actor.role === 'installer' && !supplierKinds.has(kind)))) throw new Denied();
  if (b.revision !== (existing?.revision ?? 0)) throw new Denied(409, 'Карточка уже обновилась. Откройте её заново.');
  const email = field(b.email, 180), website = field(b.website, 240), phone = field(b.phone, 60);
  if (email && !/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email)) throw new Denied(400, 'Проверьте электронную почту');
  if (website && !/^https?:\/\/[^\s]+$/i.test(website)) throw new Denied(400, 'Укажите полный адрес сайта с https://');
  if (kind!=='profile' && !phone && !email && !website) throw new Denied(400, 'Укажите телефон, почту или сайт');
  const next: DirectoryContact = {
    id, kind, revision: (existing?.revision ?? 0) + 1, name: field(b.name, 180, true),
    region: field(b.region, 120, ['installer', 'dealer'].includes(kind)), city: field(b.city, 100),
    contact: field(b.contact, 160), phone, email, website, assortment: field(b.assortment, 250), note: field(b.note, 500),
  };
  if(kind==='profile')next.companyName=field(b.companyName??existing?.companyName??'',180);
  const legalForm=field(b.legalForm??'',20,kind==='driver'), taxId=field(b.taxId??'',12);
  if(legalForm&&!legalForms.some(form=>form===legalForm))throw new Denied(400,'Выберите форму работы');
  if(taxId&&!/^(?:[0-9]{10}|[0-9]{12})$/.test(taxId))throw new Denied(400,'Проверьте ИНН');
  if(kind==='driver'){
    const binding=actor.role==='director'?field(b.telegramActorId??existing?.telegramActorId??'',40):existing?.telegramActorId??'';
    if(binding&&actor.role==='director'&&!state.actors.some(a=>a.id===binding&&a.active&&['installer','production'].includes(a.role)))throw new Denied(400,'Выберите подтверждённого сотрудника');
    next.telegramActorId=binding;
  }
  const kpp=field(b.kpp??existing?.kpp??'',9),registrationNumber=field(b.registrationNumber??existing?.registrationNumber??'',15);
  if(kpp&&!/^\d{9}$/.test(kpp))throw new Denied(400,'Проверьте КПП');
  if(registrationNumber&&!/^(?:\d{13}|\d{15})$/.test(registrationNumber))throw new Denied(400,'Проверьте ОГРН или ОГРНИП');
  const bank=field(b.bank??existing?.bank??'',180),bik=field(b.bik??existing?.bik??'',9),account=field(b.account??existing?.account??'',20),correspondent=field(b.correspondent??existing?.correspondent??'',20);
  if(bik&&!/^\d{9}$/.test(bik)||account&&!/^\d{20}$/.test(account)||correspondent&&!/^\d{20}$/.test(correspondent))throw new Denied(400,'Проверьте банковские реквизиты');
  Object.assign(next,{legalForm,taxId,kpp,registrationNumber,bank,bik,account,correspondent,vehicle:field(b.vehicle??'',120),pickupAddress:field(b.pickupAddress??'',300)});
  const normalized = (s: string) => s.toLowerCase();
  if (state.directory.some(row => row.id !== id && row.kind === kind && normalized(row.name) === normalized(next.name) && normalized(row.region) === normalized(next.region) && normalized(row.city) === normalized(next.city))) {
    throw new Denied(409, 'Такая карточка уже есть в этом регионе и городе');
  }
  if (existing) Object.assign(existing, next);
  else state.directory.push(next);
  return {id};
}

export function stockReceiptAllowed(state: OperationsState, actor: Actor, row: StockMovement) {
 if (!row.workshopReceipt) return true;
 if (row.workshopReceipt.authorId === actor.id) {
  if (!row.orderId) return true;
  try { engineeringOrder(state,actor,row.orderId); return true; } catch { return false; }
 }
 if (!row.workshopReceipt.at) return false;
 return ['director','accountant'].includes(actor.role)
  || !!row.orderId && state.orders.some(order => order.id===row.orderId && (actor.role==='engineer'?technicalAccess(actor,order):visible(actor,order)));
}
export function startWorkshopReceipt(state: OperationsState, actor: Actor, b: Record<string, unknown>) {
 if (!stockWriters.includes(actor.role)) throw new Denied();
 const id = operationId(b.id), orderId = field(b.orderId,80);
 if(orderId)engineeringOrder(state,actor,orderId);
 const note=field(b.note??'',500);
 const manual=b.manual===true;
 const contents=manual?field(b.contents,1200,true):field(b.contents??"",1200)||undefined;
 const date=operationDate(b.date),counterparty=field(b.counterparty??'',180,manual),document=field(b.document??'',100);
 const old=state.stock?.find(row=>row.id===id);
 if(old){
  if(old.workshopReceipt?.authorId!==actor.id||old.orderId!==orderId||old.note!==note||old.workshopReceipt.contents!==contents||old.date!==date||old.document!==document||old.counterparty!==counterparty)throw new Denied(409);
  return {id};
 }
 (state.stock ??= []).unshift({
  id,direction:'document',date,warehouse:'Основной · Вешки',sku:'',
  item:'Поступление в цех',unit:'шт.',quantity:0,counterparty,
  document,orderId,note,enteredBy:actor.name,workshopReceipt:{authorId:actor.id,contents,...(manual?{at:new Date().toISOString(),fileIds:[]}: {})},
 });
 return {id};
}
export function updateWorkshopReceipt(state: OperationsState, actor: Actor, b: Record<string,unknown>, files: {id:string;record_id:string}[]) {
 const id=operationId(b.id), row=state.stock?.find(row=>row.id===id), receipt=row?.workshopReceipt;
 if(!row||!receipt||!stockReceiptAllowed(state,actor,row))throw new Denied(404);
 if(b.action==='publish'){
  if(receipt.authorId!==actor.id)throw new Denied();
  if(row.orderId)engineeringOrder(state,actor,row.orderId);
  if(receipt.at)return {id};
  if(!Array.isArray(b.fileIds)||b.fileIds.length<1||b.fileIds.length>10||new Set(b.fileIds).size!==b.fileIds.length
   ||!b.fileIds.every(id=>files.some(file=>file.id===id&&file.record_id===row.id)))throw new Denied(400,'Прикрепите фото или PDF накладной');
  receipt.fileIds=b.fileIds as string[];
  receipt.at=new Date().toISOString();
 }else if(b.action==='review'){
  if(actor.role!=='accountant'||!receipt.at)throw new Denied();
  if(b.status!=='verified'&&b.status!=='clarify')throw new Denied(400,'Выберите результат проверки');
  if((receipt.review?.at??'')!==b.reviewAt)throw new Denied(409,'Накладную уже проверили. Обновите список.');
  receipt.review={status:b.status,by:actor.name,at:new Date().toISOString(),note:field(b.note??'',500,b.status==='clarify')};
 }else throw new Denied(400);
 return {id};
}

export function saveEngineeringDelivery(state: OperationsState, actor: Actor, b: Record<string,unknown>) {
 if(!['engineer','director'].includes(actor.role))throw new Denied();
 const order=engineeringOrder(state,actor,field(b.orderId,80,true));
 const deliveryAddress=field(b.deliveryAddress??order.address,400,true);
 const terms=deliveryTerms({deliveryMode:'delivery',receiverName:b.receiverName,receiverPhone:b.receiverPhone},order);
 const deliveryDue=operationDate(b.deliveryDue);
 if(order.deliveryMode==='delivery'&&order.receiverName===terms.receiverName&&order.receiverPhone===terms.receiverPhone&&order.deliveryDue===deliveryDue&&(order.deliveryAddress||order.address)===deliveryAddress)return {id:order.id};
 if(order.revision!==b.revision)throw new Denied(409,'Карточка объекта обновилась. Откройте актуальные данные');
 if(order.batches?.length)throw new Denied(409,"Отгрузка уже началась");
 if(state.trips?.some(trip=>trip.orderId===order.id&&trip.releaseDispatch&&trip.status!=='cancelled'))throw new Denied(409,'Водитель уже назначен. Уточните рейс в «Логистике».');
 Object.assign(order,terms,{deliveryDue,deliveryAddress,revision:order.revision+1});
 return {id:order.id};
}

export function stockOverview(state: OperationsState, actor: Actor) {
  if (!stockRoles.includes(actor.role)) throw new Denied();
  const balances = new Map<string, {warehouse:string; sku:string; item:string; unit:string; quantity:number}>();
  for (const m of state.stock ?? []) {
    if (m.direction === 'document') continue;
    const key = stockKey(m);
    const entry = balances.get(key) ?? {warehouse:m.warehouse, sku:m.sku, item:m.item, unit:m.unit, quantity:0};
    entry.quantity += (m.direction === 'in' ? 1 : -1) * Math.round(m.quantity * 1000);
    balances.set(key,entry);
  }
  const rows = (state.stock ?? []).filter(m=>stockReceiptAllowed(state,actor,m)).map(m => {
    if (!m.workshopReceipt && m.orderId && !state.orders.some(o => o.id === m.orderId && visible(actor,o))) return {...m,orderId:''};
    return m;
  });
  return {rows, balances:[...balances.values()].map(row=>({...row,quantity:row.quantity/1000})), canWrite:stockWriters.includes(actor.role)};
}

export function receiveStock(state: OperationsState, actor: Actor, b: Record<string, unknown>) {
  if (!stockWriters.includes(actor.role)) throw new Denied();
  const id = field(b.id, 36, true), date = field(b.date, 10, true);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) throw new Denied(400,'Проверьте дату операции');
  const direction = b.direction, unit = field(b.unit, 10, true), quantity = direction==='document'?0:b.quantity;
  if ((direction !== 'in' && direction !== 'out' && direction !== 'document') || !stockUnits.some(s=>s===unit) || typeof quantity!=='number' || !Number.isFinite(quantity) || (direction!=='document'&&quantity < .001) || quantity > 1e7 || Math.abs(Math.round(quantity*1000)-quantity*1000)>1e-6) throw new Denied(400,'Проверьте количество и единицу измерения');
  const orderId = field(b.orderId, 80);
  if (orderId) getOrder(state,actor,orderId);
  const m: StockMovement = {id,direction,date,unit,quantity,orderId,
    warehouse:field(b.warehouse,120,true),sku:field(b.sku,100,direction!=='document'),item:direction==='document'?'Накладная без оприходования':field(b.item,180,true),
    counterparty:field(b.counterparty,180,direction!=='out'),document:field(b.document,100,direction!=='out'),note:field(b.note,500),enteredBy:actor.name,
  };
  state.stock ??= [];
  const existing = state.stock.find(row=>row.id===id);
  if (existing) {
    if (JSON.stringify(existing)!==JSON.stringify(m)) throw new Denied(409,'Операция с таким номером уже проведена');
    return {id};
  }
  if (direction==='out') {
    const available = stockOverview(state,actor).balances.find(row=>stockKey({...m,...row})===stockKey(m))?.quantity ?? 0;
    if (available<quantity) throw new Denied(409,'На складе недостаточно этой позиции');
  }
  state.stock.unshift(m);
  return {id};
}


function operationId(value:unknown){const id=field(value,36,true);if(!/^[0-9a-f-]{36}$/i.test(id))throw new Denied(400);return id;}
function operationDate(value:unknown,required=true){const date=field(value,10,required);if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw new Denied(400,'Проверьте дату');return date;}
export function equipmentOverview(state:OperationsState,actor:Actor){
 if(!['director','engineer'].includes(actor.role))throw new Denied();
 return {rows:state.equipment??[]};
}
export function saveEquipment(state:OperationsState,actor:Actor,b:Record<string,unknown>){
 equipmentOverview(state,actor);
 const id=operationId(b.id);state.equipment??=[];
 if(b.equipmentId){
  const equipment=state.equipment.find(row=>row.id===b.equipmentId);
  if(!equipment)throw new Denied(404,'Оборудование не найдено');
  if(equipment.events.some(event=>event.id===id))return {id};
  const kind=field(b.kind,40,true);
  if(!equipmentEvents.some(event=>event===kind))throw new Denied(400,'Выберите вид обслуживания');
  equipment.events.unshift({id,kind,date:operationDate(b.date),details:field(b.details,800,true),by:actor.name});
 }else if(!state.equipment.some(row=>row.id===id)){
  const serial=field(b.serial,100);
  if(serial&&state.equipment.some(row=>row.serial.toLowerCase()===serial.toLowerCase()))throw new Denied(409,'Серийный номер уже есть в журнале');
  state.equipment.unshift({id,name:field(b.name,140,true),model:field(b.model,140),serial,started:operationDate(b.started,false),events:[]});
 }
 return {id};
}
export function coatingOverview(state:OperationsState,actor:Actor){
 if(!['director','manager','engineer'].includes(actor.role))throw new Denied();
 return {rows:(state.coating??[]).filter(row=>!row.orderId?actor.role==='director':state.orders.some(order=>order.id===row.orderId&&visible(actor,order))),
 partners:(state.directory??[]).filter(p=>['driver','coating'].includes(p.kind)).map(({telegramActorId,...row})=>({...row,telegramLinked:!!telegramActorId}))};
}
export function saveCoating(state:OperationsState,actor:Actor,b:Record<string,unknown>){
 const allowed=coatingOverview(state,actor),id=operationId(b.id);
 state.coating??=[];
 if(b.action==='create'){
  const orderId=field(b.orderId,80,actor.role!=='director');
  if(orderId)getOrder(state,actor,orderId);
  if(state.coating.some(row=>row.id===id)){
   if(!allowed.rows.some(row=>row.id===id))throw new Denied(404);
   return {id};
  }
  if(!Array.isArray(b.suppliers)||!b.suppliers.length||b.suppliers.length>20)throw new Denied(400,'Выберите от 1 до 20 партнёров');
  const ids=[...new Set(b.suppliers.map(operationId))];
  if(ids.some(key=>!allowed.partners.some(p=>p.id===key&&p.kind==='coating')))throw new Denied(400,'Партнёр по покраске не найден');
  state.coating.unshift({id,revision:1,orderId,profile:field(b.profile,300,true),color:field(b.color,120,true),quantity:field(b.quantity,120,true),deadline:operationDate(b.deadline),pickup:field(b.pickup,300,true),suppliers:ids.map(id=>({id,price:null,ready:'',note:''})),selected:'',driverId:'',destination:''});
 }else{
  const row=allowed.rows.find(item=>item.id===id);
  if(!row)throw new Denied(404,'Заявка недоступна');
  if(row.revision!==b.revision)throw new Denied(409,'Заявка изменилась. Обновите раздел');
  const supplier=row.suppliers.find(s=>s.id===b.supplierId);
  if(!supplier)throw new Denied(400,'Выберите участника запроса');
  if(b.action==='quote'){
   if(actor.role==='engineer')throw new Denied();
   if(typeof b.price!=='number'||!Number.isFinite(b.price)||b.price<=0||b.price>1e9)throw new Denied(400,'Проверьте цену');
   Object.assign(supplier,{price:b.price,ready:operationDate(b.ready),note:field(b.note,300)});
  }else if(b.action==='assign'){
   if(supplier.price===null)throw new Denied(409,'Сначала внесите ответ партнёра');
   const driverId=operationId(b.driverId);
   if(!allowed.partners.some(p=>p.id===driverId&&p.kind==='driver'))throw new Denied(400,'Выберите водителя');
   const destination=field(b.destination,300,true);
   const registered=state.directory?.find(p=>p.id===driverId)?.telegramActorId;
   const recipient=state.actors.find(a=>a.id===registered&&a.active&&['installer','production'].includes(a.role))?.id??'';
   if(row.selected===supplier.id&&row.driverId===driverId&&row.destination===destination&&(row.routeRecipient??'')===recipient)return {id};
   Object.assign(row,{selected:supplier.id,driverId,destination,routeAssignedAt:Math.max(Date.now(),(row.routeAssignedAt??0)+1),routeRecipient:recipient});
  }else throw new Denied(400);
  row.revision++;
 }
 return {id};
}

export function logisticsOverview(state:OperationsState,actor:Actor){
 const dispatcher=actor.role==='logistician';
 const canManage=['logistician','director','manager','engineer'].includes(actor.role);
 if(!canManage&&!['installer','production'].includes(actor.role))throw new Denied();
 const drivers=(state.directory??[]).filter(p=>p.kind==='driver');
 const rows=(state.trips??[]).filter(row=>canManage
  ? dispatcher ? row.releaseDispatch===true : row.orderId ? state.orders.some(o=>o.id===row.orderId&&(visible(actor,o)||technicalAccess(actor,o))) : true
  : row.routeRecipient===actor.id&&drivers.some(p=>p.id===row.driverId&&p.telegramActorId===actor.id));
 const deliveries=canManage?state.orders.filter(o=>o.deliveryMode==='delivery'&&(dispatcher||visible(actor,o)||technicalAccess(actor,o))).flatMap(o=>{
  const batches=o.batches?.length?o.batches:[undefined];
  return batches.map((batch,index)=>({
   id:o.id,batchId:batch?.id,address:o.deliveryAddress||o.address,
   cargo:batch?`${o.system} · партия №${index+1} · ${batch.quantity} шт.`:[o.system,o.quantity+' изделий',o.area+' м²'].join(' · '),
   receiverName:o.receiverName||'',receiverPhone:o.receiverPhone||'',due:o.deliveryDue||o.due,released:batch?.at||o.shipment?.at||'',
   tripStatus:rows.find(r=>r.orderId===o.id&&r.batchId===batch?.id&&r.releaseDispatch&&r.status!=='cancelled')?.status
  }));
 }): [];
 return {rows,deliveries,dispatcher,canManage,contacts:canManage?(state.directory??[]).filter(p=>p.kind==='driver'||!dispatcher&&supplierKinds.has(p.kind)).map(({id,name,kind,phone,pickupAddress})=>({id,name,kind,phone,pickupAddress})):[]};
}

export function saveLogistics(state:OperationsState,actor:Actor,b:Record<string,unknown>){
 const view=logisticsOverview(state,actor),id=operationId(b.id);
 let row=view.rows.find(r=>r.id===id);
 if(b.action==='create'){
  if(!view.canManage)throw new Denied();
  if(row)return {id};
  state.trips??=[];
  if(state.trips.some(r=>r.id===id)||state.coating?.some(r=>r.id===id))throw new Denied(409);
  if(state.trips.length>=3000)throw new Denied(409,'Достигнут лимит рейсов');
  const orderId=field(b.orderId,80);
  const dispatch=b.releaseDispatch===true;
  if(view.dispatcher&&!dispatch)throw new Denied();
  const job=dispatch?view.deliveries.find(d=>d.id===orderId&&d.batchId===(b.batchId||undefined)):undefined;
  if(dispatch&&(!job?.released||job.tripStatus||b.kind!=='site'||b.previousId))throw new Denied(409,'Проверьте выпуск из цеха и назначенный рейс');
  if(orderId&&!view.dispatcher)engineeringOrder(state,actor,orderId);
  const previousId=field(b.previousId??'',36);
  if(previousId&&!view.rows.some(r=>r.id===previousId&&r.orderId===orderId&&r.status!=='cancelled')&&!state.coating?.some(r=>r.id===previousId&&r.orderId===orderId&&r.driverId))throw new Denied(400,'Предыдущий рейс недоступен');
  const kind=String(b.kind) as TripKind;
  if(!Object.hasOwn(tripKinds,kind))throw new Denied(400,'Выберите вид рейса');
  const driverId=operationId(b.driverId),driver=state.directory?.find(p=>p.id===driverId&&p.kind==='driver');
  if(!driver)throw new Denied(400,'Выберите водителя');
  const recipient=state.actors.find(a=>a.id===driver.telegramActorId&&a.active&&['installer','production'].includes(a.role));
  row={id,batchId:job?.batchId,releaseDispatch:dispatch,revision:1,kind,orderId,previousId,driverId,cargo:job?.cargo??field(b.cargo,300,true),pickup:field(b.pickup,300,true),destination:job?.address??field(b.destination,300,true),deadline:operationDate(b.deadline),note:job?[job.receiverName,job.receiverPhone].join(' · '):field(b.note??'',500),status:'planned',routeAssignedAt:Date.now(),routeRecipient:recipient?.id??''};
  state.trips.unshift(row);
 }else if(b.action==='status'){
  if(!row)throw new Denied(404,'Рейс недоступен');
  if(row.revision!==b.revision)throw new Denied(409,'Рейс изменился. Обновите раздел.');
  const next=b.status;
  if(!((row.status==='planned'&&next==='in_transit')||(row.status==='in_transit'&&next==='delivered')||(view.canManage&&['planned','in_transit'].includes(row.status)&&next==='cancelled')))throw new Denied(409,'Недопустимый статус рейса');
  row.status=next;row.revision++;
 }else throw new Denied(400);
 state.audit.push({id:crypto.randomUUID(),actorId:actor.id,orderId:row.orderId||null,at:new Date().toISOString(),action:'logistics-save',result:tripKinds[row.kind]+' · '+({planned:'назначен',in_transit:'в пути',delivered:'доставлен',cancelled:'отменён'}[row.status])});
 state.audit=state.audit.slice(-1000);
 return {id};
}
