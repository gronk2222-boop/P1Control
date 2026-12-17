import {hasBillingAccess} from "./work-roles.ts";
import {Denied,getOrder,type Actor,type State} from './model.ts';
import type {OperationsState} from './operations.ts';
import type {InstallersState} from './installers-shared.ts';
import {billInbox,billPartyFields,presidentParty,billText,type BillParty,type BillVat,type GeneratedBill,type BillLine,type BillMail} from './billing-shared.ts';

export type BillingState=State & {companyParty?:BillParty;companyRevision?:number;generatedBills?:GeneratedBill[];billParties?:Record<string,BillParty>;billMail?:BillMail[]};
const managers=['director','manager','accountant'];
export const canBill=(a:Actor)=>hasBillingAccess(a.role);
const text=(v:unknown,max:number,required=false)=>{if(typeof v!=='string'||v.length>max||required&&!v.trim())throw new Denied(400,'Заполните поля счёта');return v.trim();};
const email=(v:string)=>/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$/.test(v);
function party(value:unknown):BillParty{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Denied(400,'Заполните реквизиты исполнителя');
 const raw=value as Record<string,unknown>;
 const legalForm=text(raw.legalForm??'',20);if(!['Физлицо','Самозанятый','ИП','ООО'].includes(legalForm))throw new Denied(400);
 const p=Object.fromEntries(billPartyFields.map(([k])=>[k,text(raw[k],k==='address'?400:180,!['kpp','phone','email'].includes(k))])) as BillParty;
 if(/[\r\n\0]/.test(p.name))throw new Denied(400,'Проверьте наименование исполнителя');
 if(!/^(?:\d{10}|\d{12})$/.test(p.taxId)||p.kpp&&!/^\d{9}$/.test(p.kpp)||!/^\d{9}$/.test(p.bik)||!/^\d{20}$/.test(p.account)||!/^\d{20}$/.test(p.correspondent)||p.email&&!email(p.email))throw new Denied(400,'Проверьте ИНН, банковские реквизиты и почту');
 return {...p,legalForm};
}
export function billVisible(s:BillingState,a:Actor,b:GeneratedBill){
 if(!canBill(a))return false;
 if(['director','accountant'].includes(a.role))return true;
 if(a.role==='manager'&&b.orderId)return s.orders.some(o=>o.id===b.orderId&&o.managerId===a.id);
 return b.authorId===a.id;
}
export function billingOverview(s:BillingState&OperationsState&InstallersState,a:Actor){
 if(!canBill(a))throw new Denied();
 const bills=(s.generatedBills??[]).filter(b=>billVisible(s,a,b));
 // Internal staff may reuse the work supplier directory. Private contractor banking stays in finance roles.
 const sources:{id:string;name:string;party:BillParty}[]=['director','manager','accountant','engineer'].includes(a.role)?(s.directory??[]).filter(p=>!['dealer','installer'].includes(p.kind)).map(p=>({id:p.id,name:p.name,party:{legalForm:p.legalForm??'',name:p.name,taxId:p.taxId??'',kpp:p.kpp??'',address:p.pickupAddress??'',bank:p.bank??'',bik:p.bik??'',account:p.account??'',correspondent:p.correspondent??'',email:p.email,phone:p.phone}})):[];
 if(['director','accountant'].includes(a.role))for(const p of s.installerProfiles??[])sources.push({id:p.id,name:p.name,party:{legalForm:p.legalStatus,name:p.companyName||p.name,taxId:p.taxId??'',kpp:p.kpp??'',address:p.address??'',bank:p.bankName??'',bik:p.bik??'',account:p.account??'',correspondent:p.correspondent??'',email:p.email??'',phone:p.phone}});
 if(['director','accountant'].includes(a.role))for(const [id,p] of Object.entries(s.billParties??{}))if(id!==a.id)sources.push({id:'self:'+id,name:p.name||id,party:p});
 const profile=s.installerProfiles?.find(p=>p.telegramActorId===a.id);
 const driver=s.directory?.find(p=>p.kind==='driver'&&p.telegramActorId===a.id);
 const ownParty=s.billParties?.[a.id]??(profile?{legalForm:profile.legalStatus,name:profile.companyName||profile.name,taxId:profile.taxId,kpp:profile.kpp??'',address:profile.address??'',bank:profile.bankName,bik:profile.bik,account:profile.account,correspondent:profile.correspondent,email:profile.email??'',phone:profile.phone}:driver?{legalForm:driver.legalForm,name:driver.name,taxId:driver.taxId??'',kpp:driver.kpp??'',address:driver.pickupAddress??'',bank:driver.bank??'',bik:driver.bik??'',account:driver.account??'',correspondent:driver.correspondent??'',email:driver.email,phone:driver.phone}:null);
 return {canIssue:managers.includes(a.role),companyRevision:s.companyRevision??0,canEditCompany:['director','accountant'].includes(a.role),bills,buyer:s.companyParty??presidentParty,ownParty,sources,inbox:billInbox,mail:(s.billMail??[]).filter(m=>bills.some(b=>b.id===m.billId)).map(({id,billId,to,state,createdAt})=>({id,billId,to,state,createdAt}))};
}
export function createBill(s:BillingState,a:Actor,raw:Record<string,unknown>){
 if(!canBill(a))throw new Denied();
 const id=text(raw.id,36,true);if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))throw new Denied(400);
 s.generatedBills??=[];
 const direction=raw.direction??'incoming';if(!['incoming','outgoing'].includes(String(direction))||direction==='outgoing'&&!managers.includes(a.role))throw new Denied(403,'Выставлять счета от компании могут руководитель, менеджер и бухгалтер');
 const fingerprint=JSON.stringify([...(raw.direction?[raw.direction]:[]),raw.date,raw.due,raw.orderId??'',raw.seller,raw.lines,raw.note??'']);
 const old=s.generatedBills.find(b=>b.id===id);
 if(old){if(old.authorId!==a.id)throw new Denied();if(old.inputFingerprint!==fingerprint)throw new Denied(409,'Этот счёт уже сохранён. Создайте новый счёт для других данных.');return {id,number:old.number};}
 if(s.generatedBills.length>=3000)throw new Denied(409,'Достигнут лимит счетов');
 const date=text(raw.date,10,true),due=text(raw.due,10,true);
 for(const d of [date,due])if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw new Denied(400,'Проверьте дату счёта');
 if(due<date)throw new Denied(400,'Срок оплаты раньше даты счёта');
 const orderId=text(raw.orderId??'',80);
 if(orderId)getOrder(s,a,orderId);
 const counterparty=party(raw.seller),seller=direction==='outgoing'?party(s.companyParty??presidentParty):counterparty,buyer=direction==='outgoing'?counterparty:{...(s.companyParty??presidentParty)},vatRate='22' as BillVat;
 if(raw.vatRate!==undefined&&raw.vatRate!=='22')throw new Denied(400,'Выберите ставку НДС');
 if(!Array.isArray(raw.lines)||!raw.lines.length||raw.lines.length>30)throw new Denied(400,'Добавьте от 1 до 30 позиций');
 const lines:BillLine[]=raw.lines.map((v:unknown)=>{
  if(!v||typeof v!=='object'||Array.isArray(v))throw new Denied(400);
  const l=v as Record<string,unknown>,name=text(l.name,300,true),unit=text(l.unit,20,true),quantity=l.quantity,price=l.price;
  if(typeof quantity!=='number'||!Number.isFinite(quantity)||quantity<=0||quantity>1e6||Math.abs(quantity*1000-Math.round(quantity*1000))>1e-6||typeof price!=='number'||!Number.isFinite(price)||price<0||price>1e9||Math.abs(price*100-Math.round(price*100))>1e-6)throw new Denied(400,'Проверьте количество и цену');
  const kopecks=Math.round(price*100),sum=Math.round(kopecks*quantity);
  if(!Number.isSafeInteger(sum)||sum>1e11)throw new Denied(400,'Сумма позиции слишком большая');
  return {name,unit,quantity,price:kopecks,sum,vat:Math.round(sum*Number(vatRate)/(100+Number(vatRate)))};
 });
 const total=lines.reduce((n,l)=>n+l.sum,0),vat=lines.reduce((n,l)=>n+l.vat,0);
 if(total<=0||total>1e11)throw new Denied(400,'Проверьте итог счёта');
 const year=date.slice(0,4),sequence=s.generatedBills.filter(b=>b.date.startsWith(year)).length+1;
 const number='P1-'+year+'-'+String(sequence).padStart(5,'0');
 const bill:GeneratedBill={direction:direction as GeneratedBill['direction'],inputFingerprint:fingerprint,id,number,date,due,orderId,seller,buyer,vatRate,total,vat,lines,note:text(raw.note??'',1000),authorId:a.id,authorName:a.name,createdAt:new Date().toISOString()};
 s.generatedBills.unshift(bill);
 if(direction==='incoming'){s.billParties??={};s.billParties[a.id]=seller;}
 s.audit.push({id:crypto.randomUUID(),actorId:a.id,orderId:orderId||null,at:bill.createdAt,action:'bill-create',result:'Создан счёт '+number+' от '+seller.name});
 return {id,number};
}
export function queueBill(s:BillingState,a:Actor,b:Record<string,unknown>){
 const bill=s.generatedBills?.find(item=>item.id===b.id);
 if(!bill||!billVisible(s,a,bill))throw new Denied(404);
 const to=text(b.to,180,true);
 if(!email(to))throw new Denied(400,'Проверьте почту получателя');
 if(!managers.includes(a.role)&&to!==billInbox&&to!==presidentParty.email&&to!==bill.seller.email)throw new Denied(403,'Можно отправить счёт в компанию или на почту исполнителя');
 s.billMail??=[];
 const existing=s.billMail.find(m=>m.billId===bill.id&&m.to.toLowerCase()===to.toLowerCase());
 if(existing)return {id:existing.id,state:existing.state};
 const message:BillMail={id:crypto.randomUUID(),billId:bill.id,to,subject:'Счёт '+bill.number+' · '+bill.seller.name,body:billText(bill),actorId:a.id,state:'queued',createdAt:Date.now()};
 s.billMail.push(message);
 s.audit.push({id:crypto.randomUUID(),actorId:a.id,orderId:bill.orderId||null,at:new Date().toISOString(),action:'bill-mail-queue',result:'Счёт '+bill.number+' поставлен в очередь отправки'});
 return {id:message.id,state:message.state};
}

export function saveOwnBillParty(s:BillingState,a:Actor,raw:Record<string,unknown>){
 if(!canBill(a))throw new Denied();
 const value=raw.party;
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Denied(400);
 const data=value as Record<string,unknown>;
 const own=Object.fromEntries(billPartyFields.map(([k])=>[k,text(data[k]??'',k==='address'?400:180)])) as BillParty;
 const legalForm=text(data.legalForm??'',20);if(legalForm&&!['Физлицо','Самозанятый','ИП','ООО'].includes(legalForm))throw new Denied(400);
 own.legalForm=legalForm;
 s.billParties??={};s.billParties[a.id]=own;
 s.audit.push({id:crypto.randomUUID(),actorId:a.id,orderId:null,at:new Date().toISOString(),action:'bill-party-save',result:'Обновлены собственные реквизиты исполнителя'});
 return {ok:true};
}

export function saveCompanyParty(s:BillingState,a:Actor,raw:Record<string,unknown>){
 if(!['director','accountant'].includes(a.role))throw new Denied();
 if(raw.revision!==(s.companyRevision??0))throw new Denied(409,'Карточка торгового дома изменилась. Обновите раздел.');
 const buyer=party(raw.party);
 if(buyer.taxId!=='0000000030')throw new Denied(400,'Карточка предназначена для ООО «ТОРГОВЫЙ ДОМ ПРЕЗИДЕНТ», ИНН 0000000030');
 s.companyParty=buyer;s.companyRevision=(s.companyRevision??0)+1;
 s.audit.push({id:crypto.randomUUID(),actorId:a.id,orderId:null,at:new Date().toISOString(),action:'company-party-save',result:'Обновлены реквизиты ООО «ТОРГОВЫЙ ДОМ ПРЕЗИДЕНТ»'});
 return {ok:true};
}
