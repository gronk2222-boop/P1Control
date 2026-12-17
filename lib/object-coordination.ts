import {Denied,type Actor,type Order} from './model.ts';
import {engineeringOrder} from './engineering.ts';
import {saveDepartmentTask,type DepartmentState} from './departments.ts';
import type {InstallersState} from './installers-shared.ts';

type CoordinationState=DepartmentState&InstallersState;
export type ObjectWorkKind='logistics'|'installation';
export type ObjectWork={orderId:string;kind:ObjectWorkKind;pickup:string;destination:string};

function field(value:unknown,max:number,required=false){
 if(typeof value!=='string'||value.length>max||required&&!value.trim())throw new Denied(400,'Заполните обязательные поля поручения');
 return value.trim();
}

function objectInstallers(state:CoordinationState,order:Order){
 const visits=(state.installationVisits??[]).filter(visit=>visit.orderId===order.id&&visit.kind!=='measurement'&&visit.status!=='cancelled');
 const visitIds=new Set(visits.map(visit=>visit.profileId));
 const profiles=state.installerProfiles??[];
 const manualName=order.installerName?.trim().toLowerCase();
 const named=manualName?profiles.filter(profile=>profile.name.trim().toLowerCase()===manualName):[];
 const contacts=profiles.filter(profile=>visitIds.has(profile.id)||profile.id===order.installerProfileId
  ||!!order.installerId&&profile.telegramActorId===order.installerId
  ||named.length===1&&named[0].id===profile.id);
 const result=contacts.map(profile=>{
  const member=state.actors.find(actor=>actor.id===profile.telegramActorId&&actor.active&&actor.role==='installer');
  return {id:profile.id,actorId:member?.id??'',name:profile.name,phone:profile.phone,email:profile.email??''};
 });
 const assigned=state.actors.find(actor=>actor.id===order.installerId&&actor.active&&actor.role==='installer');
 if(assigned&&!result.some(contact=>contact.actorId===assigned.id))result.push({id:assigned.id,actorId:assigned.id,name:assigned.name,phone:'',email:''});
 if(!result.length&&order.installerName)result.push({id:'manual',actorId:'',name:order.installerName,phone:'',email:''});
 return {contacts,installers:result,visits};
}

export function objectCoordination(state:CoordinationState,actor:Actor,orderId:string){
 if(!['engineer','director'].includes(actor.role))throw new Denied();
 const order=engineeringOrder(state,actor,orderId);
 const {installers,visits,contacts}=objectInstallers(state,order);
 return {
  installers,
  assignment:{profileId:order.installerProfileId||'',revision:order.revision},
  crewOptions:(state.installerProfiles??[]).map(({id,name,phone,companyName})=>({id,name,phone,companyName})),
  visits:visits.map(({id,profileId,start,end,address,status,confirmedAt,confirmedBy,revision})=>({
   id,profileId,start,end,address,status,revision,confirmedAt,confirmedByName:confirmedBy?.name,
   name:contacts.find(profile=>profile.id===profileId)?.name??'Монтажная бригада',
  })),
  logisticians:state.actors.filter(person=>person.active&&person.role==='logistician').map(({id,name})=>({id,name})),
  tasks:(state.departmentTasks??[]).filter(task=>task.objectWork?.orderId===order.id).map(task=>({
   id:task.id,title:task.title,due:task.due,status:task.status,report:task.report,revision:task.revision,canManage:actor.role==='director'||task.authorId===actor.id,
   description:task.description,assigneeName:state.actors.find(person=>person.id===task.assigneeId)?.name??'Сотрудник',
   work:task.objectWork!,
  })),
 };
}

export function createObjectWork(state:CoordinationState,actor:Actor,body:Record<string,unknown>){
 const keys=['id','orderId','kind','assigneeId','title','description','due','pickup','destination'];
 if(Object.keys(body).some(key=>!keys.includes(key)))throw new Denied(400);
 const orderId=field(body.orderId,80,true),view=objectCoordination(state,actor,orderId);
 const kind=body.kind;
 if(kind!=='logistics'&&kind!=='installation')throw new Denied(400,'Выберите вид задачи');
 const id=field(body.id,36,true),assigneeId=field(body.assigneeId,80,true);
 const allowed=kind==='logistics'?view.logisticians.some(person=>person.id===assigneeId):view.installers.some(person=>person.actorId===assigneeId);
 if(!allowed)throw new Denied(400,'Выберите подключённого исполнителя этого поручения');
 const work:ObjectWork={orderId,kind,pickup:kind==='logistics'?field(body.pickup,400,true):'',destination:field(body.destination,400,true)};
 const note=field(body.description??'',1800);
 const description=[
  'Объект '+orderId,
  ...(kind==='logistics'?['Забрать: '+work.pickup]:[]),
  'Адрес назначения: '+work.destination,
  note,
 ].filter(Boolean).join('\n');
 const title=field(body.title,200,true);
 const previous=state.departmentTasks?.find(task=>task.id===id);
 if(previous){
  if(previous.authorId===actor.id&&previous.assigneeId===assigneeId&&previous.title===title&&previous.description===description&&previous.due===body.due&&JSON.stringify(previous.objectWork)===JSON.stringify(work))return {id};
  throw new Denied(409,'Поручение уже существует');
 }
 return saveDepartmentTask(state,actor,{id,revision:0,department:'team',assigneeId,title,description,due:body.due,channel:kind==='logistics'?'Логистика':'Монтаж'},work);
}
