import {trackedUpdate} from './change-history.ts';
import {accountingStatuses as statusNames} from './accounting-shared.ts';
import {digest} from './api.ts';
import {Denied,type Actor,type State} from './model.ts';
import {type AccountingStaff,type AccountingRecord} from './accounting-shared.ts';
type StaffRow={id:string;name:string;phone:string;position:string;duty:string;telegram_id:string|null;status:string;revision:number};
const safeStaff=(r:StaffRow):AccountingStaff=>({id:r.id,name:r.name,phone:r.phone,position:r.position,duty:r.duty as AccountingStaff['duty'],telegramId:r.telegram_id,status:r.status as AccountingStaff['status'],revision:r.revision});
export const accountingExact=(b:Record<string,unknown>,keys:string[])=>{if(Object.keys(b).some(k=>!keys.includes(k)))throw new Denied(400,'Недопустимые поля запроса');};
export function accountingText(v:unknown,max:number,required=false){if(typeof v!=='string'||v.length>max||required&&!v.trim())throw new Denied(400,'Проверьте поля записи');return v.trim();}
function uuid(v:unknown){const s=accountingText(v,36,true);if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s))throw new Denied(400,'Некорректный номер записи');return s;}
function date(v:unknown){const s=accountingText(v,10,true);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw new Denied(400,'Проверьте дату');return s;}
export async function accountingAccess(db:D1Database,a:Actor){
 if(a.role==='director')return null;if(a.role!=='accountant')throw new Denied();
 const staff=await db.prepare("SELECT * FROM work_accounting_staff WHERE telegram_id=? AND status='active'").bind(a.id.replace(/^tg-/, '')).first<StaffRow>();if(!staff)throw new Denied(403,'Руководитель ещё не связал ваш аккаунт с бухгалтерским рабочим местом');return safeStaff(staff);
}
export async function provisionAccountingStaff(db:D1Database,b:Record<string,unknown>){
 accountingExact(b,['contacts']);if(!Array.isArray(b.contacts)||b.contacts.length<1||b.contacts.length>20)throw new Denied(400);
 const contacts=b.contacts.map(value=>{if(!value||typeof value!=='object'||Array.isArray(value))throw new Denied(400);const v=value as Record<string,unknown>;accountingExact(v,['name','phone','position','duty']);const name=accountingText(v.name,160,true),position=accountingText(v.position,160,true),raw=accountingText(v.phone,30,true).replace(/[^\d+]/g,''),phone=raw.startsWith('8')&&raw.length===11?'+7'+raw.slice(1):raw.startsWith('+')?raw:'+'+raw;
 if(!/^\+[1-9]\d{9,14}$/.test(phone)||!['chief','deputy'].includes(String(v.duty)))throw new Denied(400,'Проверьте телефон и должность');return {name,phone,position,duty:String(v.duty)};});
 if(new Set(contacts.map(c=>c.phone)).size!==contacts.length)throw new Denied(400,'Номер телефона указан дважды');
 const existing=await db.prepare('SELECT * FROM work_accounting_staff').all<StaffRow>();for(const c of contacts){const old=existing.results.find(s=>s.phone===c.phone);if(old&&(old.name!==c.name||old.position!==c.position||old.duty!==c.duty))throw new Denied(409,'В справочнике уже есть другая карточка с этим телефоном');}
 const now=new Date().toISOString();await db.batch(contacts.map(c=>db.prepare("INSERT OR IGNORE INTO work_accounting_staff(id,name,phone,position,duty,telegram_id,status,revision,created_at,updated_at) VALUES(?,?,?,?,?,NULL,'pending',1,?,?)").bind(crypto.randomUUID(),c.name,c.phone,c.position,c.duty,now,now)));
 return {contacts:(await db.prepare('SELECT * FROM work_accounting_staff').all<StaffRow>()).results.filter(s=>contacts.some(c=>c.phone===s.phone)).map(safeStaff)};
}
export async function linkAccountingStaff(db:D1Database,b:Record<string,unknown>,ownerId:string){
 accountingExact(b,['staffId','telegramId','revision']);const id=uuid(b.staffId),telegramId=accountingText(b.telegramId,16,true);if(!/^[1-9]\d{0,15}$/.test(telegramId)||telegramId===ownerId)throw new Denied(400,'Выберите аккаунт сотрудника');
 const row=await db.prepare('SELECT * FROM work_accounting_staff WHERE id=?').bind(id).first<StaffRow>();if(!row)throw new Denied(404);if(row.revision!==b.revision)throw new Denied(409,'Карточка сотрудника изменилась');
 if(row.telegram_id&&row.telegram_id!==telegramId&&row.status==='active')throw new Denied(409,'Сначала отзовите доступ прежнего аккаунта');
 const target=await db.prepare('SELECT * FROM work_members WHERE telegram_id=?').bind(telegramId).first<{role:string;status:string}>();if(!target||target.status==='revoked'||target.role==='director')throw new Denied(400,'Сотрудник должен открыть CRM в Telegram и подать заявку');
 const used=await db.prepare('SELECT id FROM work_accounting_staff WHERE telegram_id=? AND id<>?').bind(telegramId,id).first();if(used)throw new Denied(409,'Аккаунт уже связан с другим сотрудником');
 const now=new Date().toISOString();
 const result=await db.batch([db.prepare("UPDATE work_accounting_staff SET telegram_id=?,status='active',revision=revision+1,updated_at=? WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM work_members WHERE telegram_id=? AND status<>'revoked' AND role<>'director')").bind(telegramId,now,id,b.revision,telegramId),db.prepare("UPDATE work_members SET role='accountant',status='active' WHERE telegram_id=? AND status<>'revoked' AND role<>'director' AND EXISTS(SELECT 1 FROM work_accounting_staff WHERE id=? AND telegram_id=? AND status='active' AND revision=?)").bind(telegramId,id,telegramId,Number(b.revision)+1)]);
 if(result[0].meta.changes!==1||result[1].meta.changes!==1)throw new Denied(409,'Доступ изменился. Обновите данные.');return {ok:true};
}
export async function revokeAccountingStaff(db:D1Database,b:Record<string,unknown>){
 accountingExact(b,['staffId','revision']);const id=uuid(b.staffId),row=await db.prepare('SELECT * FROM work_accounting_staff WHERE id=?').bind(id).first<StaffRow>();if(!row)throw new Denied(404);if(row.revision!==b.revision)throw new Denied(409);
 const commands=[db.prepare("UPDATE work_accounting_staff SET status='revoked',revision=revision+1,updated_at=? WHERE id=? AND revision=?").bind(new Date().toISOString(),id,b.revision)];
 if(row.telegram_id){commands.push(db.prepare("UPDATE work_members SET status='revoked' WHERE telegram_id=? AND EXISTS(SELECT 1 FROM work_accounting_staff WHERE id=? AND status='revoked' AND revision=?)").bind(row.telegram_id,id,row.revision+1));commands.push(db.prepare("DELETE FROM work_sessions WHERE telegram_id=? AND EXISTS(SELECT 1 FROM work_accounting_staff WHERE id=? AND status='revoked' AND revision=?)").bind(row.telegram_id,id,row.revision+1));}
 const result=await db.batch(commands);if(result[0].meta.changes!==1)throw new Denied(409);return {ok:true};
}
export async function accountingOverview(db:D1Database,s:State,a:Actor,isOwner:boolean){
 const me=await accountingAccess(db,a),staff=(await db.prepare('SELECT * FROM work_accounting_staff ORDER BY duty,name').all<StaffRow>()).results.map(safeStaff),records=(await db.prepare('SELECT payload FROM work_accounting_records ORDER BY updated_at DESC').all<{payload:string}>()).results.map(r=>JSON.parse(r.payload) as AccountingRecord);
 const orders=s.orders.map(o=>({id:o.id,title:o.title,client:o.client,contract:o.contract,paid:o.paid,balance:Math.max(0,o.contract-o.paid),revision:o.revision,stage:o.stage}));
 const candidates=isOwner?(await db.prepare("SELECT * FROM work_members WHERE status<>'revoked' ORDER BY joined_at DESC").all<{telegram_id:string;name:string;username:string;role:string;status:string}>()).results.filter(m=>m.role!=='director').map(m=>({telegramId:m.telegram_id,name:m.name,username:m.username,role:m.role,status:m.status})):[];
 return {staff,me,records,orders,candidates,isOwner};
}
export async function saveAccountingRecord(db:D1Database,s:State,a:Actor,b:Record<string,unknown>){
 await accountingAccess(db,a);accountingExact(b,['id','revision','kind','number','date','counterparty','orderId','amount','due','description']);
 const id=uuid(b.id),kind=accountingText(b.kind,20,true);if(!['act','contract','payable'].includes(kind))throw new Denied(400);const old=await db.prepare('SELECT payload,revision FROM work_accounting_records WHERE id=?').bind(id).first<{payload:string;revision:number}>(),record=old?JSON.parse(old.payload) as AccountingRecord:null;
 if(old?old.revision!==b.revision:b.revision!==0)throw new Denied(409,'Запись изменена. Обновите данные.');if(record&&(record.kind!==kind||!['draft','registered'].includes(record.status)))throw new Denied(409,'Подписанные, согласованные и оплаченные записи не редактируются');
 const number=accountingText(b.number,80,true),issued=date(b.date),counterparty=accountingText(b.counterparty,200,true),orderId=accountingText(b.orderId,40),description=accountingText(b.description,800),due=kind==='payable'?date(b.due):'',amount=b.amount;
 if(orderId&&!s.orders.some(o=>o.id===orderId))throw new Denied(400,'Объект не найден');if(typeof amount!=='number'||!Number.isFinite(amount)||amount<(kind==='payable'?0.01:0)||amount>100000000||due&&due<issued)throw new Denied(400,'Проверьте сумму и срок оплаты');
 const rows=(await db.prepare('SELECT payload FROM work_accounting_records WHERE kind=?').bind(kind).all<{payload:string}>()).results.map(r=>JSON.parse(r.payload) as AccountingRecord);if(rows.some(r=>r.id!==id&&r.number===number&&r.date===issued&&r.counterparty===counterparty))throw new Denied(409,'Документ с таким номером, датой и контрагентом уже сохранён');if(!old&&rows.length>=3000)throw new Denied(409,'Достигнут лимит документов раздела');
 const now=new Date().toISOString(),value:AccountingRecord={id,kind:kind as AccountingRecord['kind'],number,date:issued,counterparty,orderId,amount:Math.round(amount*100)/100,due,description,status:kind==='payable'?'registered':'draft',paymentReference:'',paidAt:'',revision:(old?.revision||0)+1,createdAt:record?.createdAt||now,updatedAt:now,updatedBy:a.id};
 const identityKey=await digest(JSON.stringify([kind,number.toLocaleLowerCase('ru-RU'),issued,counterparty.toLocaleLowerCase('ru-RU')]));let r;try{r=old?await trackedUpdate(db,'work_accounting_records',id,old.revision,a.name,'Бухгалтерия',number,'Изменена запись',db.prepare('UPDATE work_accounting_records SET identity_key=?,payload=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(identityKey,JSON.stringify(value),now,id,old.revision)):await db.prepare('INSERT OR IGNORE INTO work_accounting_records(id,identity_key,kind,payload,revision,updated_at) VALUES(?,?,?,?,?,?)').bind(id,identityKey,kind,JSON.stringify(value),1,now).run()}catch{throw new Denied(409,'Документ с такими реквизитами уже сохранён');}if(r.meta.changes!==1)throw new Denied(409,'Документ изменён другим бухгалтером');return {id};
}
export async function accountingRecordStatus(db:D1Database,a:Actor,b:Record<string,unknown>){
 await accountingAccess(db,a);accountingExact(b,['id','revision','status','paymentReference']);const id=uuid(b.id),row=await db.prepare('SELECT payload,revision FROM work_accounting_records WHERE id=?').bind(id).first<{payload:string;revision:number}>();if(!row)throw new Denied(404);if(b.revision!==row.revision)throw new Denied(409,'Документ изменён другим бухгалтером');const r=JSON.parse(row.payload) as AccountingRecord,status=accountingText(b.status,20,true),reference=accountingText(b.paymentReference??'',160);
 if(r.kind==='payable'){if(!['approved','paid','rejected'].includes(status)||r.status==='paid'||status==='paid'&&r.status!=='approved'||status!=='paid'&&r.status!=='registered')throw new Denied(409,'Проверьте последовательность согласования и оплаты');if(status==='paid'&&!reference)throw new Denied(400,'Укажите номер или основание платежа');}
 else if(status!=='signed'||r.status!=='draft')throw new Denied(409);
 r.status=status as AccountingRecord['status'];r.paymentReference=status==='paid'?reference:'';r.paidAt=status==='paid'?new Date().toISOString():'';r.updatedAt=new Date().toISOString();r.updatedBy=a.id;r.revision++;
 const changed=await trackedUpdate(db,'work_accounting_records',id,row.revision,a.name,'Бухгалтерия',r.number,statusNames[status]??status,db.prepare('UPDATE work_accounting_records SET payload=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(JSON.stringify(r),r.updatedAt,id,row.revision));if(changed.meta.changes!==1)throw new Denied(409,'Документ изменён другим бухгалтером');return {id};
}
