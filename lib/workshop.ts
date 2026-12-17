import {engineeringOrder} from './engineering.ts';
import {Denied,type Actor} from './model.ts';
import type {InstallersState} from './installers-shared.ts';
export type WorkshopContact={id:string;name:string;position:string;phone:string;additionalPhone:string;email:string;active:boolean;revision:number};
export type WorkshopState=InstallersState&{workshopContacts?:WorkshopContact[];workshopRosterLinks?:Record<string,string>};
export const workshopAccess=(a:Actor)=>['director','accountant','engineer','production'].includes(a.role);
const workshopManagers=['director','accountant','engineer'];
const normalizedName=(value:string)=>value.trim().toLowerCase().replace(/ё/g,'е').split(/\s+/).sort().join(' ');
const directorPosition=(position:string)=>/^(?:генеральный\s+)?директор(?:\s|$)/i.test(position.trim());

export function workshopEmployees(state:WorkshopState,actor:Actor,excludeDirectors=false) {
 if(actor.role==='director'&&!excludeDirectors)return state.workshopContacts??[];
 const directors=new Set(state.actors.filter(person=>person.role==='director').map(person=>normalizedName(person.name)));
 return (state.workshopContacts??[]).filter(contact=>!directorPosition(contact.position)&&!directors.has(normalizedName(contact.name)));
}

export function importedWorkshopEmployee(state:WorkshopState,id:string|undefined,name:string) {
 const contacts=state.workshopContacts??[];
 const linkedId=id?state.workshopRosterLinks?.[id]:undefined;
 return contacts.find(contact=>contact.id===(linkedId??id))
  ??contacts.find(contact=>normalizedName(contact.name)===normalizedName(name));
}

export function mergeWorkshopRoster(state:WorkshopState,raw:string|undefined) {
 if(!raw)return;
 let parsed:unknown;
 try{parsed=JSON.parse(raw)}catch{return}
 if(!Array.isArray(parsed))return;
 const contacts=state.workshopContacts??=[];
 for(const item of parsed){
  if(!item||typeof item.id!=='string'||!/^[a-f0-9-]{36}$/i.test(item.id)||typeof item.name!=='string'||!item.name.trim()||typeof item.position!=='string'||directorPosition(item.position))continue;
  const existing=importedWorkshopEmployee(state,item.id,item.name);
  if(existing){
   if(existing.id!==item.id)(state.workshopRosterLinks??={})[item.id]=existing.id;
   continue;
  }
  contacts.push({id:item.id,name:item.name,position:item.position,phone:'',additionalPhone:'',email:'',active:true,revision:0});
 }
}

export function workshopOverview(s:WorkshopState,a:Actor){
 if(!workshopAccess(a))throw new Denied();const canManage=workshopManagers.includes(a.role);
 return {canManage,contacts:workshopEmployees(s,a).filter(c=>canManage||c.active)};
}
export function saveWorkshopContact(s:WorkshopState,a:Actor,b:Record<string,unknown>){
 if(!workshopManagers.includes(a.role))throw new Denied();
 if(Object.keys(b).some(k=>!['id','revision','name','position','phone','additionalPhone','email','active'].includes(k)))throw new Denied(400,'Недопустимые поля');
 const text=(key:string,max:number,required=false)=>{const v=b[key];if(typeof v!=='string'||v.length>max||required&&!v.trim())throw new Denied(400,'Проверьте контактные данные');return v.trim()};
 const id=text('id',36,true);if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw new Denied(400);
 const old=s.workshopContacts?.find(c=>c.id===id);if(old&&!workshopEmployees(s,a).includes(old))throw new Denied(404);if(b.revision!==(old?.revision||0))throw new Denied(409,'Контакт изменён. Обновите список.');
 const name=text('name',160,true),position=text('position',120),phone=text('phone',50),additionalPhone=text('additionalPhone',50),email=text('email',160);
 for(const value of [phone,additionalPhone])if(value&&(!/^[+\d\s().-]+$/.test(value)||!/^\d{7,15}$/.test(value.replace(/\D/g,''))))throw new Denied(400,'Проверьте телефон');
 if(email&&!/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$/.test(email)||typeof b.active!=='boolean')throw new Denied(400,'Проверьте почту и состояние сотрудника');
 if(s.workshopContacts?.some(contact=>contact.id!==id&&normalizedName(contact.name)===normalizedName(name)))
  throw new Denied(409,'Сотрудник с таким ФИО уже есть в справочнике. Откройте его карточку.');
 s.workshopContacts??=[];if(!old&&s.workshopContacts.length>=1000)throw new Denied(409,'Достигнут лимит контактов');
 const contact:WorkshopContact={id,name,position,phone,additionalPhone,email,active:b.active,revision:(old?.revision||0)+1};
 if(old)Object.assign(old,contact);else s.workshopContacts.push(contact);
 s.audit.push({id:crypto.randomUUID(),actorId:a.id,orderId:null,at:new Date().toISOString(),action:'workshop-contact-save',result:'Обновлён рабочий контакт цеха'});
 return {id};
}
export function openInstallation(s:InstallersState,o:InstallersState['orders'][number]){
 return o.installationMode==='with'&&o.stage!=='Завершён'&&!o.installerId&&!o.installerName&&
  !(s.installationVisits||[]).some(v=>v.orderId===o.id&&v.kind!=='measurement'&&v.status!=='cancelled');
}
export function installationObjects(s:InstallersState,a:Actor){
 if(a.role==='installer'){
  return {objects:s.orders.filter(o=>o.installationMode==='with'&&o.stage!=='Завершён'&&(openInstallation(s,o)||o.installerId===a.id)).map(o=>({
   id:o.id,title:o.address,address:o.address,area:o.area,due:o.due,installationFee:o.installationFee||0,
   available:openInstallation(s,o),interested:o.installationApplicants?.includes(a.id)||false,
   client:'',phone:'',email:'',visits:[],installerName:o.installerId===a.id?a.name:'',installation:''
  }))};
 }
 if(!['director','manager','engineer'].includes(a.role))throw new Denied();
 return {objects:s.orders.filter(o=>{if(o.installationMode==='without')return false;try{engineeringOrder(s,a,o.id);return true}catch{return false}}).map(o=>{
  const contacts=o as typeof o&{phone?:string;email?:string};
  return {area:o.area,installationFee:a.role==='engineer'?undefined:o.installationFee,applicants:['director','manager'].includes(a.role)?(o.installationApplicants||[]).map(id=>s.actors.find(a=>a.id===id)?.name).filter(Boolean):[],id:o.id,title:o.title,address:o.address,client:o.client,phone:contacts.phone||'',email:contacts.email||'',due:o.due,installation:o.installation,installerName:o.installerName||s.actors.find(x=>x.id===o.installerId)?.name||'',visits:(s.installationVisits||[]).filter(v=>v.orderId===o.id).map(v=>{
   const p=s.installerProfiles?.find(p=>p.id===v.profileId);return {...v,installerName:p?.name||'',installerPhone:p?.phone||''};
  })};
 })};
}
