import {Denied,getOrder,type Actor,type Order} from './model.ts';
import {engineeringOrder} from './engineering.ts';
import {contractorKinds,type InstallersState,type InstallerProfile,type InstallationVisit,type InstallerInvoice,type InstallerRow} from './installers-shared.ts';
export const installerFinance=(a:Actor)=>['director','accountant'].includes(a.role);
export const installerManage=(a:Actor)=>['director','manager'].includes(a.role);
export function installerProfile(s:InstallersState,a:Actor,id:string){const p=s.installerProfiles?.find(p=>p.id===id);if(!p||!['director','accountant','manager'].includes(a.role)&&!(a.role==='installer'&&p.telegramActorId===a.id))throw new Denied(404,'Карточка монтажника недоступна');return p;}
const exact=(b:Record<string,unknown>,keys:string[])=>{if(Object.keys(b).some(k=>!keys.includes(k)))throw new Denied(400,'Недопустимые поля запроса');};
function text(v:unknown,max:number,required=false){if(typeof v!=='string'||v.length>max||required&&!v.trim())throw new Denied(400,'Проверьте поля карточки');return v.trim();}
function id(v:unknown){const value=text(v,36,true);if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value))throw new Denied(400,'Некорректный номер записи');return value;}
function date(v:unknown){const s=text(v,10,true);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw new Denied(400,'Проверьте дату');return s;}
function time(v:unknown){const s=text(v,30,true),m=s.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}):00\+03:00$/),d=new Date(s);if(!m||!Number.isFinite(d.getTime())||new Date(d.getTime()+3*3600000).toISOString().slice(0,16)!==m[1])throw new Denied(400,'Проверьте дату и время по Москве');return d.toISOString();}
function fresh(b:Record<string,unknown>,p:{revision:number}){if(b.revision!==p.revision)throw new Denied(409,'Запись изменена другим сотрудником. Обновите данные.');}
function audit(s:InstallersState,a:Actor,action:string,orderId:string|null){s.audit.push({id:crypto.randomUUID(),at:new Date().toISOString(),actorId:a.id,orderId,action,result:({ 'installer-save':'Обновлена карточка монтажника','installer-assign':'Назначена монтажная бригада','visit-save':'Обновлён график выездов','visit-result':'Сохранён результат замера','visit-confirm':'Монтажник подтвердил выезд','invoice-save':'Обновлён счёт исполнителя','invoice-status':'Обновлён статус счёта исполнителя'} as Record<string,string>)[action]});s.audit=s.audit.slice(-1000);}
export function activeOtherCrewVisits(s:InstallersState,orderId:string,profileId:string) {
 return (s.installationVisits??[]).filter(visit=>visit.orderId===orderId&&visit.kind!=='measurement'&&
  visit.profileId!==profileId&&['planned','confirmed'].includes(visit.status));
}

function applyCrew(s:InstallersState,o:Order,p:InstallerProfile,now:string) {
 const linked=p.telegramActorId&&s.actors.some(actor=>actor.id===p.telegramActorId&&actor.active&&actor.role==='installer')
  ? p.telegramActorId : '';
 const name=linked?'':p.name;
 if(o.installerProfileId===p.id&&o.installerId===linked&&o.installerName===name)return;
 const previous=o.installerId,next=linked||o.managerId;
 if(previous&&previous!==linked&&s.actors.some(actor=>actor.id===next&&actor.active))
  for(const task of s.tasks??[])if(task.orderId===o.id&&task.status==='open'&&task.assigneeId===previous){
   task.assigneeId=next;task.revision++;Object.assign(task,{assignedAt:now});
  }
 Object.assign(o,{installerProfileId:p.id,installerId:linked,installerName:name,revision:o.revision+1});
}

export function assignInstallerCrew(s:InstallersState,a:Actor,b:Record<string,unknown>){
 if(!installerManage(a)&&a.role!=='engineer')throw new Denied();
 exact(b,['orderId','profileId','revision','cancelPreviousVisits']);
 const order=engineeringOrder(s,a,text(b.orderId,40,true));
 const profileId=id(b.profileId);
 const profile=s.installerProfiles?.find(profile=>profile.id===profileId);
 if(!profile)throw new Denied(404,'Бригада недоступна');
 if(order.installerProfileId===profile.id)return {id:order.id};
 fresh(b,order);
 const previous=activeOtherCrewVisits(s,order.id,profile.id);
 if(previous.length&&b.cancelPreviousVisits!==true)throw new Denied(409,'Подтвердите отмену запланированных выездов предыдущей бригады');
 const now=new Date().toISOString();
 for(const visit of previous){visit.status='cancelled';visit.updatedAt=now;visit.revision++;}
 applyCrew(s,order,profile,now);
 audit(s,a,'installer-assign',order.id);
 return {id:order.id};
}

export function installersProjection(s:InstallersState,a:Actor){
 if(!['director','manager','accountant','installer','engineer'].includes(a.role))throw new Denied();
 const finance=installerFinance(a),profiles=(s.installerProfiles||[]).filter(p=>a.role!=='installer'||p.telegramActorId===a.id).map(p=>{const common:InstallerRow={email:p.email,companyName:p.companyName,id:p.id,name:p.name,phone:p.phone,car:p.car,legalStatus:p.legalStatus,telegramActorId:p.telegramActorId,notes:p.notes,revision:p.revision,telegramConnected:s.actors.some(a=>a.id===p.telegramActorId&&a.role==='installer'&&a.active)};return finance||a.role==='installer'&&p.telegramActorId===a.id?{...p,...common}:common});
 const own=new Set(profiles.map(p=>p.id)),orders=new Set(s.orders.filter(o=>{try{engineeringOrder(s,a,o.id);return true}catch{return false}}).map(o=>o.id));
 const visits=(s.installationVisits||[]).filter(v=>a.role==='installer'?own.has(v.profileId):['manager','engineer'].includes(a.role)?orders.has(v.orderId):true);
 const invoices=(s.installerInvoices||[]).filter(i=>finance||a.role==='installer'&&own.has(i.profileId));
 return {actorId:a.id,profiles,visits,invoices,staff:finance?s.actors.filter(a=>a.active&&a.role==='installer').map(a=>({id:a.id,name:a.name})):[],canEditContacts:['director','manager','engineer','accountant'].includes(a.role),canManage:installerManage(a)||a.role==='engineer',canMeasure:installerManage(a)||a.role==='engineer',canFinance:finance};
}
export function executeInstaller(s:InstallersState,a:Actor,action:string,b:Record<string,unknown>){
 s.installerProfiles??=[];s.installationVisits??=[];s.installerInvoices??=[];const now=new Date().toISOString();
 if(action==='installer-contact-save'){
  if(!['director','manager','engineer','accountant'].includes(a.role))throw new Denied();
  exact(b,['id','revision','name','phone','email','car','legalStatus','companyName','notes']);
  const key=id(b.id),old=s.installerProfiles.find(p=>p.id===key);
  if(old)fresh(b,old);else if(b.revision!==0)throw new Denied(409);
  const name=text(b.name,160,true),phone=text(b.phone,50,true),email=text(b.email??old?.email??'',160),car=text(b.car,120),legalStatus=text(b.legalStatus,30,true),companyName=text(b.companyName??old?.companyName??'',180),notes=text(b.notes,600);
  if(old&&old.legalStatus!==legalStatus)throw new Denied(403,'Изменение формы работы выполняет исполнитель, руководитель или бухгалтер');
  if(!contractorKinds.includes(legalStatus as never)||!/^[+\d\s().-]+$/.test(phone)||!/^\d{7,15}$/.test(phone.replace(/\D/g,''))||email&&!/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(email))throw new Denied(400,'Проверьте контактные данные');
  if(!old&&s.installerProfiles.length>=1000)throw new Denied(409);
  if(old)Object.assign(old,{name,phone,email,car,companyName,notes,revision:old.revision+1,updatedAt:now});
  else s.installerProfiles.push({id:key,name,phone,email,car,legalStatus:legalStatus as InstallerProfile['legalStatus'],companyName,notes,telegramActorId:'',taxId:'',ogrnip:'',bankName:'',bik:'',account:'',correspondent:'',revision:1,createdAt:now,updatedAt:now});
  audit(s,a,'installer-save',null);return {id:key};
 }
 if(action==='installer-save'){
  if(!installerFinance(a)&&a.role!=='installer')throw new Denied();exact(b,['email','address','companyName','kpp','id','revision','name','phone','car','legalStatus','telegramActorId','notes','taxId','ogrnip','bankName','bik','account','correspondent']);
  const key=id(b.id),old=s.installerProfiles.find(p=>p.id===key);if(old)fresh(b,old);else if(b.revision!==0)throw new Denied(409,'Карточка не найдена');
  if(a.role==='installer'&&(b.telegramActorId!==a.id||old&&old.telegramActorId!==a.id))throw new Denied();
  if(!old&&s.installerProfiles.length>=1000)throw new Denied(409,'Достигнут лимит карточек монтажников');
  const name=text(b.name,160,true),phone=text(b.phone,50,true),car=text(b.car,120),legalStatus=text(b.legalStatus,30,true),telegramActorId=text(b.telegramActorId,40),notes=text(b.notes,600),taxId=text(b.taxId,12),ogrnip=text(b.ogrnip,15),bankName=text(b.bankName,160),bik=text(b.bik,9),account=text(b.account,20),correspondent=text(b.correspondent,20);
  if(!/^[+\d\s().-]+$/.test(phone)||!/^\d{7,15}$/.test(phone.replace(/\D/g,'')))throw new Denied(400,'Проверьте телефон монтажника');
  if(!contractorKinds.includes(legalStatus as never))throw new Denied(400,'Выберите статус исполнителя');
  for(const [v,len,label] of [[taxId,legalStatus==='ООО'?10:12,'ИНН'],[ogrnip,legalStatus==='ООО'?13:15,'ОГРН / ОГРНИП'],[bik,9,'БИК'],[account,20,'Расчётный счёт'],[correspondent,20,'Корреспондентский счёт']] as const)if(v&&!new RegExp('^\\d{'+len+'}$').test(v))throw new Denied(400,'Проверьте '+label);
  if(telegramActorId&&!s.actors.some(a=>a.id===telegramActorId&&a.active&&a.role==='installer'))throw new Denied(400,'Выберите подтверждённого монтажника из команды');
  if(telegramActorId&&s.installerProfiles.some(p=>p.id!==key&&p.telegramActorId===telegramActorId))throw new Denied(409,'Этот сотрудник уже связан с карточкой монтажника');
  if(old&&old.telegramActorId!==telegramActorId&&s.installationVisits.some(v=>v.profileId===key&&!['completed','cancelled'].includes(v.status)))throw new Denied(409,'Сначала завершите или отмените назначенные выезды');
  if(old?.telegramActorId&&old.telegramActorId!==telegramActorId&&(s.installationVisits.some(v=>v.profileId===key)||s.installerInvoices.some(i=>i.profileId===key)))throw new Denied(409,'У карточки уже есть история работ. Для другого сотрудника создайте отдельную карточку.');
  const email=text(b.email??old?.email??'',160),address=text(b.address??old?.address??'',400),companyName=text(b.companyName??old?.companyName??'',180),kpp=text(b.kpp??old?.kpp??'',9);
  if(email&&!/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(email)||kpp&&!/^\d{9}$/.test(kpp))throw new Denied(400,'Проверьте почту и КПП');
  const p:InstallerProfile={email,address,companyName,kpp,id:key,name,phone,car,legalStatus:legalStatus as InstallerProfile['legalStatus'],telegramActorId,notes,taxId,ogrnip,bankName,bik,account,correspondent,revision:(old?.revision||0)+1,createdAt:old?.createdAt||now,updatedAt:now};
  if(old)Object.assign(old,p);else s.installerProfiles.push(p);audit(s,a,action,null);return {id:key};
 }
 if(action==='visit-save'){
  if(!installerManage(a)&&a.role!=='engineer')throw new Denied();exact(b,['id','revision','profileId','orderId','start','end','address','instructions','status','kind']);
  const key=id(b.id),old=s.installationVisits.find(v=>v.id===key);if(old){engineeringOrder(s,a,old.orderId);fresh(b,old);}else if(b.revision!==0)throw new Denied(409);
  const kind=b.kind??old?.kind??'installation';
  if(kind!=='installation'&&kind!=='measurement')throw new Denied(400,'Выберите вид выезда');
  if(old&&kind!==(old.kind??'installation'))throw new Denied();
  const profileId=text(b.profileId,36,true),p=s.installerProfiles.find(p=>p.id===profileId);
  if(!p)throw new Denied(404,'Карточка исполнителя недоступна');
  const o=engineeringOrder(s,a,text(b.orderId,40,true));
  if(old&&(old.profileId!==p.id||old.orderId!==o.id))throw new Denied(409,'Для другой бригады или объекта создайте новый выезд');
  if(old?.status==='completed')throw new Denied(409,'Завершённый выезд не изменяется');
  const start=time(b.start),end=time(b.end),address=text(b.address,400,true),instructions=text(b.instructions,1000,true),status=text(b.status,20,true);
  if(!['planned','cancelled','completed'].includes(status)||!old&&status!=='planned')throw new Denied(400,'Недопустимый статус выезда');
  if(Date.parse(end)<=Date.parse(start)||Date.parse(end)-Date.parse(start)>48*3600000)throw new Denied(400,'Проверьте время начала и окончания работ');
  if(status!=='cancelled'&&s.installationVisits.some(v=>v.id!==key&&v.profileId===p.id&&!['completed','cancelled'].includes(v.status)&&v.start<end&&v.end>start))throw new Denied(409,'У монтажника уже есть выезд в это время');
  if(!old&&s.installationVisits.length>=2000)throw new Denied(409,'Достигнут лимит выездов');
  if(status==='planned'&&Date.parse(start)<=Date.now())throw new Denied(400,'Укажите будущее время выезда');
  if(status==='planned'&&kind==='installation'){
   if(activeOtherCrewVisits(s,o.id,p.id).length)throw new Denied(409,'На объект назначена другая бригада. Переназначьте бригаду или отмените её выезд.');
   applyCrew(s,o,p,now);
  }
  const v:InstallationVisit={id:key,profileId:p.id,orderId:o.id,kind,result:old?.result,resultRevision:old?.resultRevision,start,end,address,instructions,status:status as InstallationVisit['status'],revision:(old?.revision||0)+1,createdAt:old?.createdAt||now,updatedAt:now};
  if(old){
   const confirmation=status==='planned'?{confirmedAt:undefined,confirmedBy:undefined}:{};
   Object.assign(old,v,confirmation);
  }else s.installationVisits.push(v);
  audit(s,a,action,o.id);return {id:key};
 }
 if(action==='visit-result'){
  exact(b,['id','revision','result']);
  const v=s.installationVisits.find(v=>v.id===b.id);
  if(!v||v.kind!=='measurement'||v.status==='cancelled')throw new Denied(404,'Замер недоступен');
  if(a.role==='installer'){const p=installerProfile(s,a,v.profileId);if(p.telegramActorId!==a.id)throw new Denied();}
  else{if(!installerManage(a)&&a.role!=='engineer')throw new Denied();getOrder(s,a,v.orderId);}
  fresh(b,{revision:v.resultRevision??0});v.result=text(b.result,4000,true);v.resultRevision=(v.resultRevision??0)+1;
  audit(s,a,action,v.orderId);return {id:v.id};
 }
 if(action==='visit-confirm'){
  exact(b,['id','revision']);
  const v=s.installationVisits.find(v=>v.id===b.id);
  if(!v)throw new Denied(404);
  const p=installerProfile(s,a,v.profileId);
  if(a.role!=='installer'||p.telegramActorId!==a.id)throw new Denied();
  fresh(b,v);
  if(v.status==='confirmed'&&v.confirmedBy?.id===a.id)return {id:v.id};
  if(v.status!=='planned')throw new Denied(409,'Выезд уже изменён');
  // Confirmation is not a schedule change and does not send a new assignment.
  Object.assign(v,{status:'confirmed',confirmedAt:now,confirmedBy:{id:a.id,name:a.name}});
  audit(s,a,action,v.orderId);return {id:v.id};
 }
 if(action==='invoice-save'){
  exact(b,['id','revision','profileId','orderId','number','date','due','amount','description']);
  if(!installerFinance(a)&&a.role!=='installer')throw new Denied();const p=installerProfile(s,a,text(b.profileId,36,true)),key=id(b.id),orderId=text(b.orderId,40,true);
  const ownVisit=s.installationVisits.some(v=>v.profileId===p.id&&v.orderId===orderId&&v.status!=='cancelled');
  if(a.role==='installer'&&!ownVisit)throw new Denied();
  const o=a.role==='installer'?s.orders.find(o=>o.id===orderId):getOrder(s,a,orderId);if(!o)throw new Denied(404);
  const old=s.installerInvoices.find(i=>i.id===key);if(old){if(old.profileId!==p.id||old.orderId!==o.id)throw new Denied();fresh(b,old);if(old.status!=='submitted')throw new Denied(409,'Согласованный или оплаченный счёт не редактируется');}else if(b.revision!==0)throw new Denied(409);
  if(!old&&s.installerInvoices.length>=2000)throw new Denied(409,'Достигнут лимит счетов');
  const number=text(b.number,80,true),issued=date(b.date),due=date(b.due),description=text(b.description,600,true),amount=b.amount;
  if(typeof amount!=='number'||!Number.isFinite(amount)||amount<0.01||amount>100000000||due<issued)throw new Denied(400,'Проверьте сумму и срок оплаты');
  if(s.installerInvoices.some(i=>i.id!==key&&i.profileId===p.id&&i.number===number&&i.date===issued))throw new Denied(409,'Счёт с таким номером и датой уже сохранён');
  const i:InstallerInvoice={id:key,profileId:p.id,orderId:o.id,number,date:issued,due,amount:Math.round(amount*100)/100,description,status:'submitted',revision:(old?.revision||0)+1,createdAt:old?.createdAt||now,updatedAt:now,paymentReference:'',paidAt:''};if(old)Object.assign(old,i);else s.installerInvoices.push(i);audit(s,a,action,o.id);return {id:key};
 }
 if(action==='invoice-status'){
  if(!installerFinance(a))throw new Denied();exact(b,['id','revision','status','paymentReference']);const i=s.installerInvoices.find(i=>i.id===b.id);if(!i)throw new Denied(404);fresh(b,i);const status=text(b.status,20,true),paymentReference=text(b.paymentReference,160);
  if(i.status==='paid'||!['approved','paid','rejected'].includes(status)||status==='paid'&&i.status!=='approved')throw new Denied(409,'Сначала согласуйте счёт. Оплаченный счёт не изменяется.');
  if(status==='paid'&&!paymentReference)throw new Denied(400,'Укажите номер или основание платежа');i.status=status as InstallerInvoice['status'];i.paymentReference=status==='paid'?paymentReference:'';i.paidAt=status==='paid'?now:'';i.updatedAt=now;i.revision++;audit(s,a,action,i.orderId);return {id:i.id};
 }
 throw new Denied(404);
}
