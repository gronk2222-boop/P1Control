import {buildPartnerCase,demoCrew,demoSupplier,demoWorkshop,partnerCaseVersion} from '../lib/partner-case.ts';

const idOf=(value)=>'partner-case-'+value;
const manager='tg-90003',engineer='tg-90002',director='tg-90001';

export function migratePartnerCase(db){
 db.exec('BEGIN IMMEDIATE');
 try{
  db.exec('CREATE TABLE IF NOT EXISTS work_partner_case (id TEXT PRIMARY KEY, version INTEGER NOT NULL, payload TEXT NOT NULL)');
  const version=db.prepare('SELECT MAX(version) AS version FROM work_partner_case').get().version;
  if(version>=partnerCaseVersion){db.exec('COMMIT');return;}
  const existing=db.prepare("SELECT version,payload FROM work_records WHERE id='p1'").get();
  const legacy=db.prepare('SELECT payload FROM work_partner_demo WHERE id=1').get();
  if(!existing||!legacy)throw new Error('Partner demo CRM state is incomplete');
  const crm=JSON.parse(existing.payload),dossier=buildPartnerCase(JSON.parse(legacy.payload));
  const {id,inquiryId,client,object,address,documents,movements,events}=dossier;
  const byPrefix=prefix=>documents.find(doc=>doc.id===`ДЕМО-${prefix}-001`);
  const order=byPrefix('ЗК'),sale=byPrefix('СЧ'),spec=byPrefix('СП'),vendor=byPrefix('СПС'),shipment=byPrefix('ТТНИ'),mount=byPrefix('МН');
  const date=at=>at.slice(0,10),paid=(sale.totalMinor??0)/100;
  const delivered={at:shipment.at,by:director,name:'Учебная логистика'};
  const profileId='40685070-95db-46e8-92d2-b2d73dc02783';
  const insert=(field,row)=>{const rows=crm[field]??=[];if(!rows.some(item=>item.id===row.id))rows.push(row);};
  const member=db.prepare("INSERT OR IGNORE INTO work_members(telegram_id,name,username,role,status,joined_at) VALUES (?,?,'',?,'active',?)");
  for(const [memberId,name,role] of [['90004','Учебный мастер цеха','production'],['90005','Учебный логист','logistician'],['90006',demoCrew,'installer']]){
   member.run(memberId,name,role,Date.parse(order.at));
  }

  insert('orders',{id,title:object,client,clientType:'company',address,source:'ДЕМО · CRM',managerId:manager,engineerId:engineer,
   productionId:'tg-90004',productionName:demoWorkshop,installerId:'tg-90006',installerProfileId:profileId,installerName:demoCrew,revision:1,
   stage:'Монтаж',salesStage:'Выиграна',executionStage:'Монтаж',due:date(mount.at),system:'Учебная алюминиевая система P1',
   quantity:dossier.quantity,area:10.08,task:'Подготовить спецификацию на 6 блоков 1200 × 1400 мм',assembly:'Выпуск завершён',
   installation:'Бригада назначена · на выезде',installationMode:'with',deliveryMode:'delivery',deliveryAddress:address,
   deliveryDue:date(shipment.at),readiness:100,report:'',contract:paid,paid,quote:paid,paymentPlan:'full',
   purchase:(vendor.totalMinor??0)/100,cost:(vendor.totalMinor??0)/100,shipment:delivered,
   batches:[{id:idOf('shipment'),quantity:dossier.quantity,...delivered}]});
  insert('inquiries',{id:inquiryId,client,phone:'',source:'ДЕМО · CRM',subject:object,status:'В сделке',callback:'',managerId:manager,
   createdBy:manager,createdAt:events[0].at,updatedAt:order.at,revision:1,creationKey:idOf('inquiry'),orderId:id,
   history:[
    {id:idOf('incoming-message'),at:events[0].at,actorId:'demo-customer',actorName:client,
     text:'Добрый день! Нужны шесть оконных блоков для панорамного остекления шоурума 1200 × 1400 мм.',
     social:{hash:idOf('message'),names:[]}},
    {id:idOf('calculation-note'),at:byPrefix('РС').at,actorId:manager,actorName:'Учебный менеджер',text:'Ручной первичный расчёт ДЕМО-РС-001 готов. КП ДЕМО-КП-001 условно отправлено в учебной переписке.'},
    {id:idOf('contract-note'),at:sale.at,actorId:manager,actorName:'Учебный менеджер',text:'Договор ДЕМО-ДГ-001 заключён в симуляции ЭДО. Выставлен ДЕМО-СЧ-001. Учебная оплата зарегистрирована.'},
   ]});
  insert('payments',{id:idOf('payment'),orderId:id,amount:paid,at:events.find(event=>event.description.startsWith('Имитирована')).at,actorId:director});
  events.forEach((event,index)=>insert('audit',{id:idOf('event-'+index),at:event.at,actorId:event.area==='engineering'?engineer:event.area==='sales'?manager:director,orderId:id,action:'demo-case',result:event.description}));
  for(const move of movements){
   insert('stock',{id:move.id,direction:move.quantity>0?'in':'out',date:date(move.at),warehouse:'ДЕМО · склад П1',
    sku:move.sku,item:move.item,unit:move.unit,quantity:Math.abs(move.quantity),counterparty:move.document===byPrefix('ПР').id?demoSupplier:demoWorkshop,
    document:move.document,orderId:move.orderId,note:move.description,enteredBy:director});
  }
  insert('supplyRequests',{id:'8d8a9626-b7b3-4ee9-8431-1b9f1bf6763f',orderId:id,authorId:engineer,authorName:'Учебный инженер',
   neededBy:date(vendor.at),comment:'Спецификация '+spec.id,items:spec.lines.map(line=>({name:line.item==='profile'?'Профиль ДЕМО':'Стеклопакет ДЕМО',
    article:'ДЕМО-ПАРТ-'+line.item,quantity:line.quantity,unit:'шт.'})),status:'received',decision:'Закупка по счёту '+vendor.id,
   revision:1,createdAt:spec.at,updatedAt:byPrefix('ПР').at,submittedAt:spec.at});
  for(const trip of [{kind:'warehouse',doc:byPrefix('ВЛ'),pickup:demoSupplier,destination:demoWorkshop,batchId:undefined},
   {kind:'site',doc:shipment,pickup:demoWorkshop,destination:address,batchId:idOf('shipment')}]){
   insert('trips',{id:idOf(trip.kind),kind:trip.kind,orderId:id,previousId:'',driverId:'',cargo:trip.doc.title+' '+trip.doc.id,
    pickup:trip.pickup,destination:trip.destination,deadline:trip.doc.at,note:trip.doc.description,status:'delivered',revision:1,
    routeAssignedAt:0,routeRecipient:'',releaseDispatch:trip.kind==='site',batchId:trip.batchId});
  }
  insert('installerProfiles',{id:profileId,name:demoCrew,phone:'',car:'Учебный фургон',legalStatus:'ООО',telegramActorId:'tg-90006',
   notes:'Учебная бригада · контакты отсутствуют',taxId:'',ogrnip:'',bankName:'',bik:'',account:'',correspondent:'',revision:1,createdAt:mount.at,updatedAt:mount.at});
  insert('installationVisits',{id:'dda18128-5169-4294-9c4a-0dcc9226313e',kind:'installation',profileId,orderId:id,start:mount.at,
   end:new Date(Date.parse(mount.at)+120*60000).toISOString(),address,instructions:mount.id+' · на выезде',
   status:'confirmed',confirmedAt:mount.at,confirmedBy:{id:director,name:demoCrew},revision:1,createdAt:mount.at,updatedAt:mount.at});
  db.exec('CREATE TABLE IF NOT EXISTS work_procurement_suppliers (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO work_procurement_suppliers VALUES (?,1,?)').run('9b024583-d821-430e-bf2b-b22bf079534a',JSON.stringify({
   name:demoSupplier,inn:'',account:'',registrationDate:'',contact:'',phone:'',email:'',messengers:'',note:id+' · '+vendor.id}));
  const accounting=db.prepare('INSERT OR IGNORE INTO work_accounting_records (id,identity_key,kind,payload,revision,updated_at) VALUES (?,?,?,?,1,?)');
  for(const [doc,underId,kind,counterparty,status] of [
   [byPrefix('ДГ'),'5997a4fb-a444-4558-8938-c8fc002c1113','contract',client,'signed'],
   [vendor,'d28baf60-d97d-4c86-9625-a3d3ddb093de','payable',demoSupplier,'paid'],
  ]){
   accounting.run(underId,idOf(doc.id),kind,JSON.stringify({id:underId,kind,number:doc.id,date:date(doc.at),counterparty,orderId:id,
    amount:(doc.totalMinor??0)/100,due:kind==='payable'?date(doc.at):'',description:doc.description,status,paymentReference:kind==='payable'?'Учебная оплата':'',
    paidAt:kind==='payable'?doc.at:'',revision:1,createdAt:doc.at,updatedAt:doc.at,updatedBy:director}),doc.at);
  }
  db.prepare('UPDATE work_records SET payload=?,version=version+1 WHERE id=?').run(JSON.stringify(crm),'p1');
  db.prepare('INSERT INTO work_partner_case VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,payload=excluded.payload')
   .run(id,partnerCaseVersion,JSON.stringify(dossier));
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
}
