import {workAccessRole} from './work-roles.ts';
import type {InstallationVisit} from './installers-shared.ts';
import type {CalendarState} from './calendar.ts';
import {tripKinds} from './operations-shared.ts';
import {Denied,type Actor,visible} from './model.ts';
import type {EngineeringState as InstallersState} from './engineering-shared.ts';
import type {OperationsState} from './operations.ts';
import {botCall,TelegramError} from '../gateway/bot.ts';
export type NotificationRuntime={encryptionKey:string;runnerKey:string;ownerId?:string;fetcher?:typeof fetch};
type Config={id:string;ciphertext:string;iv:string;enabled:number;enabled_at:number;last_run:number;last_result:string;bot_username:string};
type Delivery={id:string;kind:string;entity_id:string;recipient_id:string;due:number;state:string;attempts:number;next_at:number};
type Member={telegram_id:string;name:string;role:string;status:string};
type NotificationState=InstallersState & OperationsState & CalendarState;
type NotificationTask=NonNullable<InstallersState['tasks']>[number]&{assignedAt?:string};
const CRM_URL='https://p1-control-prototype.invalid/work';
const b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v));
const bytes=(v:string)=>Uint8Array.from(atob(v),c=>c.charCodeAt(0));
const iso=(at:number)=>new Date(at).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
const validId=(id:string)=>/^[1-9]\d{0,15}$/.test(id)&&Number.isSafeInteger(Number(id));
async function key(raw:string){if(!/^[A-Za-z0-9+/]{43}=$/.test(raw))throw new Denied(503,'Защищённое хранилище бота ещё не настроено');return crypto.subtle.importKey('raw',bytes(raw),'AES-GCM',false,['encrypt','decrypt']);}
export async function encrypt(token:string,secret:string,context="p1-notification-bot-v1"){const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(context)},await key(secret),new TextEncoder().encode(token));return {ciphertext:b64(new Uint8Array(cipher)),iv:b64(iv)};}
export async function decrypt(c:Pick<Config,"iv"|"ciphertext">,secret:string,context="p1-notification-bot-v1"){try{return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(c.iv),additionalData:new TextEncoder().encode(context)},await key(secret),bytes(c.ciphertext)))}catch{throw new Denied(503,'Не удалось открыть защищённые настройки бота');}}
const readConfig=(db:D1Database)=>db.prepare('SELECT * FROM work_notification_config WHERE id=?').bind('p1').first<Config>();
function exact(b:Record<string,unknown>,keys:string[]){if(Object.keys(b).some(k=>!keys.includes(k)))throw new Denied(400,'Недопустимые поля запроса');}
export async function notificationStatus(db:D1Database,runtime?:NotificationRuntime){
 const c=await readConfig(db),rows=await db.prepare('SELECT state,COUNT(*) AS n FROM work_notification_outbox GROUP BY state').all<{state:string;n:number}>();
 return {configured:!!c?.ciphertext,enabled:!!c?.enabled,secureStorage:!!runtime?.encryptionKey,runnerConfigured:!!runtime?.runnerKey,botUsername:c?.bot_username||'example_invalid_bot',lastRun:c?.last_run?new Date(c.last_run).toISOString():null,lastResult:c?.last_result||'',counts:Object.fromEntries(rows.results.map(r=>[r.state,r.n]))};
}
export async function visitDeliveryStates(db:D1Database,state:NotificationState,visits:Pick<InstallationVisit,'id'|'revision'|'profileId'>[]) {
 if(!visits.length)return {};
 const config=await readConfig(db),result:Record<string,string>={};
 const profiles=new Map((state.installerProfiles??[]).map(profile=>[profile.id,profile.telegramActorId]));
 const active=new Set(state.actors.filter(person=>person.active&&person.role==='installer').map(person=>person.id));
 const keys=new Map<string,string>();
 for(const visit of visits){
  if(!active.has(profiles.get(visit.profileId)??'')){result[visit.id]='unlinked';continue}
  result[visit.id]=config?.enabled?'not_queued':config?.ciphertext?'paused':'not_configured';
  keys.set('visit-update:'+visit.id+':'+visit.revision,visit.id);
 }
 const ids=[...keys.keys()];
 for(let offset=0;offset<ids.length;offset+=80){
  const batch=ids.slice(offset,offset+80),marks=batch.map(()=>'?').join(',');
  const rows=await db.prepare('SELECT id,state FROM work_notification_outbox WHERE id IN ('+marks+')').bind(...batch).all<{id:string;state:string}>();
  for(const row of rows.results){
   const id=keys.get(row.id);
   if(id&&(config?.enabled||['sent','failed','unknown','cancelled'].includes(row.state)))result[id]=row.state;
  }
 }
 return result;
}
export async function configureNotifications(db:D1Database,runtime:NotificationRuntime|undefined,botId:string,b:Record<string,unknown>){
 exact(b,['token','enabled']);if(typeof b.enabled!=='boolean')throw new Denied(400,'Укажите состояние уведомлений');
 if(!runtime?.encryptionKey)throw new Denied(503,'Защищённое хранилище бота ещё не настроено');
 const current=await readConfig(db);
 if(b.token!==undefined&&b.token!==''){
  if(typeof b.token!=='string'||b.token.length>200||!/^\d+:[A-Za-z0-9_-]{20,}$/.test(b.token)||b.token.split(':')[0]!==botId)throw new Denied(400,'Нужен токен служебного бота @example_invalid_bot');
  let me;try{me=await botCall(b.token,'getMe',{},runtime.fetcher)}catch{throw new Denied(400,'Telegram не подтвердил токен служебного бота');}
  if(String(me.id)!==botId||me.username!=='example_invalid_bot'||!me.is_bot)throw new Denied(400,'Этот токен принадлежит другому боту');
  const encrypted=await encrypt(b.token,runtime.encryptionKey),since=current?.enabled_at||Date.now();
  await db.prepare('INSERT INTO work_notification_config(id,ciphertext,iv,enabled,enabled_at,last_run,last_result,bot_username) VALUES(?,?,?,?,?,0,?,?) ON CONFLICT(id) DO UPDATE SET ciphertext=excluded.ciphertext,iv=excluded.iv,enabled=excluded.enabled,bot_username=excluded.bot_username').bind('p1',encrypted.ciphertext,encrypted.iv,b.enabled?1:0,since,'',me.username).run();
 }else{
  if(!current)throw new Denied(400,'Сначала подключите токен служебного бота');
  await db.prepare('UPDATE work_notification_config SET enabled=? WHERE id=?').bind(b.enabled?1:0,'p1').run();
 }
 return notificationStatus(db,runtime);
}
async function load(db:D1Database){
 const row=await db.prepare('SELECT payload FROM work_records WHERE id=?').bind('p1').first<{payload:string}>();
 const members=await db.prepare("SELECT * FROM work_members WHERE status='active'").all<Member>();
 const state:NotificationState=row?JSON.parse(row.payload):{orders:[],actors:[],grants:[],audit:[],notices:[]};
 state.actors=members.results.filter(m=>['deputy','marketing','lawyer','director','manager','engineer','production','installer','accountant','customer','partner'].includes(m.role)&&validId(m.telegram_id)).map(m=>({id:'tg-'+m.telegram_id,name:m.name,role:workAccessRole(m.role as Actor['role']),active:true,executionOnly:m.role==='engineer'}));return state;
}
async function enqueue(db:D1Database,d:{id:string;kind:string;entityId:string;recipientId:string;due:number},now:number){await db.prepare('INSERT OR IGNORE INTO work_notification_outbox(id,kind,entity_id,recipient_id,due,state,attempts,next_at,created_at,updated_at) VALUES(?,?,?,?,?,?,0,?,?,?)').bind(d.id,d.kind,d.entityId,d.recipientId,d.due,'pending',now,now,now).run();}
function taskRecipient(s:InstallersState,t:NotificationTask){const actor=s.actors.find(a=>a.id===t.assigneeId),order=s.orders.find(o=>o.id===t.orderId);return !!actor&&!!order&&visible(actor,order)&&t.status==='open';}
export async function planNotifications(db:D1Database,s:NotificationState,since:number,now=Date.now(),ownerId?:string){
 for(const t of s.departmentTasks??[]){if(['done','cancelled'].includes(t.status))continue;const changed=Date.parse(t.updatedAt);if(changed>=since&&changed>=now-7*86400000)await enqueue(db,{id:'department:'+t.id+':'+t.revision,kind:'department',entityId:t.id,recipientId:t.status==='review'?t.authorId:t.assigneeId,due:changed},now);const due=Date.parse(t.due)-3600000;if(due<=now&&due>=since&&due>=now-7*86400000)await enqueue(db,{id:'department-due:'+t.id+':'+t.revision,kind:'department-due',entityId:t.id,recipientId:t.assigneeId,due},now);}
 const owner=s.actors.find(a=>a.id==='tg-'+ownerId&&a.role==='director'&&a.active);
 if(owner)for(const r of s.supplyRequests||[]){
  const author=s.actors.find(a=>a.id===r.authorId&&a.active&&['engineer','director'].includes(a.role)),order=s.orders.find(o=>o.id===r.orderId),due=Date.parse(r.submittedAt);
  if(!author||!order||!visible(author,order)||!['submitted','approved','ordered','received'].includes(r.status)||!Number.isFinite(due))continue;
  await enqueue(db,{id:`supply:${r.id}:${due}`,kind:'supply-request',entityId:r.id,recipientId:owner.id,due},now);
 }
 for(const e of s.calendarEvents??[]){
  const actor=s.actors.find(a=>a.id===e.actorId&&a.active),start=Date.parse(e.start),due=Math.max(Date.parse(e.createdAt),start-e.remindMinutes*60000);
  if(e.remindMinutes===-1||!actor||e.status!=='open'||!Number.isFinite(due)||due>now||start<now-24*3600000||due<since)continue;
  await enqueue(db,{id:'calendar:'+e.id+':'+e.revision,kind:'calendar-reminder',entityId:e.id,recipientId:e.actorId,due},now);
 }
 for(const t of (s.tasks||[]) as NotificationTask[]){
  if(!taskRecipient(s,t))continue;
  const assigned=Date.parse(t.assignedAt||t.createdAt),due=Date.parse(t.due);
  if(assigned>=since&&assigned>=now-7*86400000)await enqueue(db,{id:`assigned:${t.id}:${t.assigneeId}:${assigned}`,kind:'assigned',entityId:t.id,recipientId:t.assigneeId,due:assigned},now);
  if(due<=now&&due>=since&&due>=now-7*86400000)await enqueue(db,{id:`task-due:${t.id}:${t.assigneeId}:${due}`,kind:'task-due',entityId:t.id,recipientId:t.assigneeId,due},now);
 }
 for(const v of s.installationVisits||[]){
  const p=s.installerProfiles?.find(p=>p.id===v.profileId),actor=s.actors.find(a=>a.id===p?.telegramActorId&&a.role==='installer'&&a.active),start=Date.parse(v.start),updated=Date.parse(v.updatedAt);
  if(!actor||!Number.isFinite(start))continue;
  if(updated>=since&&updated>=now-7*86400000||['planned','confirmed'].includes(v.status)&&start>now)await enqueue(db,{id:`visit-update:${v.id}:${v.revision}`,kind:'visit-update',entityId:v.id,recipientId:actor.id,due:start},now);
  if(['planned','confirmed'].includes(v.status))for(const [kind,lead] of [['visit-day',24*3600000],['visit-soon',2*3600000]] as const){if(updated<=start-lead&&start-lead<=now&&start>now&&start-lead>=since&&(kind!=='visit-day'||start-now>2*3600000))await enqueue(db,{id:`${kind}:${v.id}:${v.revision}`,kind,entityId:v.id,recipientId:actor.id,due:start},now);}
 }
 for(const row of [...(s.coating??[]),...(s.trips??[])]){
  const due=row.routeAssignedAt??0,recipient=row.routeRecipient??'';
  if(due<since||due<now-7*86400000||!recipient||!routeMessage(s,row.id,recipient,due))continue;
  await enqueue(db,{id:'coating-route:'+row.id+':'+due,kind:'coating-route',entityId:row.id,recipientId:recipient,due},now);
 }
 for(const i of s.inquiries||[]){
  if((i.createdBy==='sales-mail'||i.createdBy==='social-inbox')&&owner&&i.status==='Новое'&&!i.orderId){
   if(i.managerId&&i.managerId!==i.takenBy&&s.actors.some(a=>a.id===i.managerId&&a.active&&a.role==='manager')){
    await enqueue(db,{id:'mail-manager:'+i.id+':'+i.managerId,kind:'mail-manager',entityId:i.id,recipientId:i.managerId,due:Date.parse(i.createdAt)},now);
   }
   await enqueue(db,{id:'mail-owner:'+i.id,kind:'mail-owner',entityId:i.id,recipientId:owner.id,due:Date.parse(i.createdAt)},now);
  }
  if(i.createdBy!=='sales-mail'&&i.createdBy!=='social-inbox'&&i.autoRouted&&i.managerId&&Date.parse(i.createdAt)>=since&&!i.orderId&&i.status==='Новое'){
   await enqueue(db,{id:'new-lead:'+i.id+':'+i.managerId,kind:'new-lead',entityId:i.id,recipientId:i.managerId,due:Date.parse(i.createdAt)},now);
  }
  const actor=s.actors.find(a=>a.id===i.managerId),due=Date.parse(i.callback);
  if(!actor||!['director','manager'].includes(actor.role)||i.orderId||i.status==='Отказ'||!Number.isFinite(due)||due>now||due<since||due<now-7*86400000)continue;
  await enqueue(db,{id:`callback:${i.id}:${i.managerId}:${due}`,kind:'callback',entityId:i.id,recipientId:i.managerId,due},now);
 }
}
function routeMessage(s:NotificationState,id:string,recipient:string,due:number){
 const trip=s.trips?.find(row=>row.id===id);
 if(trip){
  const driver=s.directory?.find(p=>p.kind==='driver'&&p.id===trip.driverId);
  if(trip.status==='cancelled'||trip.routeAssignedAt!==due||trip.routeRecipient!==recipient||driver?.telegramActorId!==recipient||!s.actors.some(a=>a.active&&a.id===recipient&&['installer','production'].includes(a.role)))return null;
  return ['P1 CONTROL · '+tripKinds[trip.kind],'Объект: '+(trip.orderId||'без привязки'),'Забрать: '+trip.pickup,'Доставить: '+trip.destination,'Груз: '+trip.cargo,'Нужен к: '+trip.deadline,trip.note].filter(Boolean).join('\n');
 }
 const row=s.coating?.find(row=>row.id===id),driver=s.directory?.find(p=>p.id===row?.driverId&&p.kind==='driver');
 if(!row||!driver||row.routeAssignedAt!==due||row.routeRecipient!==recipient||driver.telegramActorId!==recipient||!s.actors.some(a=>a.active&&a.id===recipient&&['installer','production'].includes(a.role)))return null;
 return ['P1 CONTROL · перевозка профиля','Забрать: '+row.pickup,'Доставить: '+row.destination,'Груз: '+row.profile+' · '+row.quantity,'Нужен к: '+row.deadline].join('\n');
}
function message(s:NotificationState,d:Delivery,ownerId?:string){
 const actor=s.actors.find(a=>a.id===d.recipient_id);if(!actor||!validId(d.recipient_id.slice(3)))return null;
 if(d.kind==='mail-manager'||d.kind==='mail-late'||d.kind==='mail-failed'){
  const i=s.inquiries?.find(r=>r.id===d.entity_id&&(r.createdBy==='sales-mail'||r.createdBy==='social-inbox'));
  if(!i||i.orderId||i.status!=='Новое'||!i.managerId||i.takenBy===i.managerId||!d.id.endsWith(':'+i.managerId))return null;
  const manager=s.actors.find(a=>a.id===i.managerId&&a.active&&a.role==='manager');
  const title=i.subject.slice(0,180).replace(/[\r\n]/g,' ');
  if(d.kind==='mail-manager'){
   if(!manager||actor.id!==manager.id)return null;
   return ['P1 CONTROL · Новая заявка',title,'Продажи → Новая заявка','Нажмите «Взять в работу» в течение 5 минут.',title.startsWith('ТЕСТ ')?'Проверка CRM. Клиенту не звонить, расчёт не делать.':''].filter(Boolean).join('\n');
  }
  if(actor.role!=='director'||actor.id!=='tg-'+ownerId)return null;
  return ['P1 CONTROL · Контроль заявки',title,'Менеджер — '+(manager?.name.trim()||'отключён'),d.kind==='mail-late'?'Прошло 5 минут. Заявка не взята в работу.':'Telegram не подтвердил отправку менеджеру. Проверьте заявку.','Продажи → Новая заявка'].join('\n');
 }
 if(d.kind==='mail-owner'){
  const i=s.inquiries?.find(r=>r.id===d.entity_id&&(r.createdBy==='sales-mail'||r.createdBy==='social-inbox'));
  if(!i||i.orderId||i.status!=='Новое'||actor.role!=='director'||actor.id!=='tg-'+ownerId)return null;
  const manager=s.actors.find(a=>a.active&&a.role==='manager'&&a.id===i.managerId);
  return ['P1 CONTROL · Новая заявка · '+i.source,i.subject.slice(0,180).replace(/[\r\n]/g,' '),'Менеджер: '+(manager?.name.trim()||'не назначен'),'Вложений: '+i.history.reduce((n,e)=>n+(e.mail?.names.length||e.social?.names.length||0),0),'Продажи → Новая заявка'].join('\n');
 }
 if(d.kind==='new-lead'){
  const i=s.inquiries?.find(row=>row.id===d.entity_id);
  if(actor.role!=='manager'||!i||i.managerId!==actor.id||i.orderId||i.status!=='Новое')return null;
  return 'Новая заявка · '+i.source+'\nОткройте Telegram-чаты в P1 CONTROL. Срок первого ответа — 2 минуты.';
 }
 if(d.kind==='department'||d.kind==='department-due'){const t=s.departmentTasks?.find(t=>t.id===d.entity_id);if(!t||['done','cancelled'].includes(t.status)||!d.id.endsWith(':'+t.revision)||(d.kind==='department-due'?t.assigneeId:t.status==='review'?t.authorId:t.assigneeId)!==actor.id)return null;return ['P1 CONTROL · '+(d.kind==='department-due'?'Срок задачи':'Обновление задачи'),t.title,'Срок: '+iso(Date.parse(t.due)),t.status==='review'?'Отчёт на проверке':t.description,t.report].filter(Boolean).join('\n');}
 if(d.kind==='coating-route')return routeMessage(s,d.entity_id,actor.id,d.due);
 if(d.kind==='supply-request'){
  const r=s.supplyRequests?.find(r=>r.id===d.entity_id),order=s.orders.find(o=>o.id===r?.orderId),author=s.actors.find(a=>a.id===r?.authorId&&a.active&&['engineer','director'].includes(a.role));
  if(actor.id!=='tg-'+ownerId||actor.role!=='director'||!r||!order||!author||!visible(author,order)||!['submitted','approved','ordered','received'].includes(r.status)||Date.parse(r.submittedAt)!==d.due)return null;
  return `P1 CONTROL · заявка на материалы № ${r.id.slice(0,8)}\n\nИнженер: ${r.authorName}\nОбъект: ${order.id} · ${order.title}\nНужно к: ${r.neededBy.split('-').reverse().join('.')}\n\n${r.items.map((i,n)=>`${n+1}. ${i.name}${i.article?' · арт. '+i.article:''} — ${i.quantity} ${i.unit}`).join('\n')}\n${r.comment?'\nКомментарий: '+r.comment+'\n':''}\nРешение и статус — в CRM → Инженеры → Заявки на закупку.`;
 }
 if(d.kind.startsWith('visit-')){
  const v=s.installationVisits?.find(v=>v.id===d.entity_id),p=s.installerProfiles?.find(p=>p.id===v?.profileId);
  if(!v||!p||actor.role!=='installer'||p.telegramActorId!==actor.id||d.id!==`${d.kind}:${v.id}:${v.revision}`||Date.parse(v.start)!==d.due)return null;
  if(d.kind!=='visit-update'&&(!['planned','confirmed'].includes(v.status)||Date.parse(v.end)<=Date.now()))return null;
  const title=v.kind==='measurement'?(v.status==='cancelled'?'Замер отменён':v.status==='completed'?'Замер завершён':d.kind==='visit-day'||d.kind==='visit-soon'?'Напоминание о замере':'Назначение / изменение замера'):v.status==='cancelled'?'Выезд отменён':v.status==='completed'?'Монтаж завершён':d.kind==='visit-day'?'Напоминание о монтаже':d.kind==='visit-soon'?'Скоро выезд на монтаж':'Назначение / изменение монтажа';
  return `P1 CONTROL · ${title}\n\nОбъект: ${v.orderId}\nНачало: ${iso(Date.parse(v.start))} МСК\nОкончание: ${iso(Date.parse(v.end))} МСК\nАдрес: ${v.address}\n\nЗадание: ${v.instructions}\n\n${v.status==='planned'?'Откройте выезд кнопкой ниже и подтвердите его.':'Подробности доступны по кнопке ниже.'}`;
 }
 if(d.kind==='calendar-reminder'){
  const e=s.calendarEvents?.find(e=>e.id===d.entity_id);
  if(!e||e.remindMinutes===-1||e.actorId!==actor.id||e.status!=='open'||d.id!=='calendar:'+e.id+':'+e.revision||Date.parse(e.start)<Date.now()-24*3600000)return null;
  return ['P1 CONTROL · напоминание',e.title,'Начало: '+iso(Date.parse(e.start))+' МСК',e.note].filter(Boolean).join('\n\n');
 }
 if(d.kind==='test')return 'P1 CONTROL\n\nПроверка доставки: уведомления подключены. Откройте CRM для просмотра задач и обращений.';
 if(d.kind==='callback'){
  const i=s.inquiries?.find(i=>i.id===d.entity_id);if(!i||i.orderId||i.status==='Отказ'||i.managerId!==actor.id||!['director','manager'].includes(actor.role)||Date.parse(i.callback)!==d.due)return null;
  return `P1 CONTROL · пора перезвонить\n\nОбращение: ${i.id.slice(0,8)}\nСрок: ${iso(d.due)} МСК\n\nКонтакты и договорённости доступны в CRM → Обращения.`;
 }
 const t=(s.tasks as NotificationTask[]|undefined)?.find(t=>t.id===d.entity_id);if(!t||t.assigneeId!==actor.id||!taskRecipient(s,t))return null;
 if(d.kind==='task-due'&&Date.parse(t.due)!==d.due||d.kind==='assigned'&&Date.parse(t.assignedAt||t.createdAt)!==d.due)return null;
 return `P1 CONTROL · ${d.kind==='assigned'?'вам назначена задача':'наступил срок задачи'}\n\nОбъект: ${t.orderId}\nСрок: ${iso(Date.parse(t.due))} МСК\n\nОткройте CRM → Задачи для просмотра задания.`;
}
export async function queueNotificationTest(db:D1Database,recipientId:string,id:string,now=Date.now()){
 if(!validId(recipientId)||!/^[a-f0-9-]{36}$/i.test(id))throw new Denied(400,'Некорректный номер проверки');
 const key='test:'+recipientId+':'+id;await enqueue(db,{id:key,kind:'test',entityId:id,recipientId:'tg-'+recipientId,due:now},now);return key;
}
export async function runNotifications(db:D1Database,runtime:NotificationRuntime|undefined,options:{mailOnly?:boolean;max?:number;onlyId?:string;now?:number}={}){
 const now=options.now??Date.now(),c=await readConfig(db);
 if(!runtime?.encryptionKey||!c?.ciphertext)return {status:'not_configured',sent:0};
 if(!c.enabled)return {status:'paused',sent:0};
 const token=await decrypt(c,runtime.encryptionKey);
 // A lost acknowledgement cannot safely be retried: Telegram sendMessage has no idempotency key.
 await db.prepare("UPDATE work_notification_outbox SET state='unknown',updated_at=? WHERE state='sending' AND updated_at<?").bind(now,now-120000).run();
 await planNotifications(db,await load(db),c.enabled_at,now,runtime.ownerId);
 const queueChecks=async()=>{
  if(!runtime.ownerId)return;
  await db.prepare(`INSERT OR IGNORE INTO work_notification_outbox(id,kind,entity_id,recipient_id,due,state,attempts,next_at,created_at,updated_at)
   SELECT (CASE WHEN state='sent' THEN 'mail-late:' ELSE 'mail-failed:' END)||entity_id||':'||recipient_id,
   CASE WHEN state='sent' THEN 'mail-late' ELSE 'mail-failed' END,entity_id,?,updated_at+CASE WHEN state='sent' THEN 300000 ELSE 0 END,
   'pending',0,updated_at+CASE WHEN state='sent' THEN 300000 ELSE 0 END,?,? FROM work_notification_outbox
   WHERE kind='mail-manager' AND state IN ('sent','failed','unknown')`).bind('tg-'+runtime.ownerId,now,now).run();
 };
 await queueChecks();
 const candidates=await db.prepare("SELECT * FROM work_notification_outbox WHERE state IN ('pending','retry') AND next_at<=? "+
  (options.onlyId?"AND id=? ":"")+(options.mailOnly?"AND kind IN ('mail-owner','mail-manager','mail-late','mail-failed') ":"")+
  "ORDER BY CASE WHEN kind='test' THEN 0 ELSE 1 END,created_at LIMIT 20").bind(now,...(options.onlyId?[options.onlyId]:[])).all<Delivery>();
 let sent=0,failed=0,cancelled=0,unknown=0;
 for(const d of candidates.results.slice(0,Math.min(10,options.max??10))){
  const claimed=await db.prepare("UPDATE work_notification_outbox SET state='sending',attempts=attempts+1,updated_at=? WHERE id=? AND state IN ('pending','retry') AND next_at<=?").bind(now,d.id,now).run();if(claimed.meta.changes!==1)continue;
  // Recheck current role, assignment, cancellation and deadline immediately before delivery.
  const state=await load(db),text=message(state,d,runtime.ownerId),enabled=await readConfig(db);
  if(!text||!enabled?.enabled){await db.prepare("UPDATE work_notification_outbox SET state='cancelled',updated_at=? WHERE id=? AND state='sending'").bind(now,d.id).run();cancelled++;continue;}
  try{
   const visit=d.kind.startsWith('visit-')?state.installationVisits?.find(visit=>visit.id===d.entity_id):undefined;
   const url=d.kind==='supply-request'?CRM_URL+'?section=engineering&request='+encodeURIComponent(d.entity_id):
    d.kind==='calendar-reminder'?CRM_URL+'?section=calendar':
    d.kind==='coating-route'&&state.trips?.some(row=>row.id===d.entity_id)?CRM_URL+'?section=logistics':
    visit?CRM_URL+'?section=installers&visit='+encodeURIComponent(visit.id):CRM_URL;
   const button=visit?visit.status==='planned'?'Подтвердить выезд':'Открыть выезд':'Открыть CRM';
   const result=await botCall(token,'sendMessage',{chat_id:Number(d.recipient_id.slice(3)),text,
    protect_content:d.recipient_id!=='tg-'+runtime.ownerId,reply_markup:{inline_keyboard:[[{text:button,web_app:{url}}]]}},runtime.fetcher);

   // If this write fails, keep sending; recovery marks it unknown instead of resending.
   await db.prepare("UPDATE work_notification_outbox SET state='sent',message_id=?,error_code=NULL,updated_at=? WHERE id=? AND state='sending'").bind(result.message_id,options.now??Date.now(),d.id).run();sent++;
  }catch(e){
   const code=e instanceof TelegramError?e.code:0,retry=code===429&&d.attempts<4;
   const next=now+(e instanceof TelegramError?Math.max(1,e.retryAfter):60)*1000;
   const state=retry?'retry':[400,401,403,404].includes(code)?'failed':'unknown';
   await db.prepare('UPDATE work_notification_outbox SET state=?,next_at=?,error_code=?,updated_at=? WHERE id=? AND state=?').bind(state,next,code,now,d.id,'sending').run();
   if(state==='unknown')unknown++;else failed++;
   // Invalid bot authorization and rate limits apply to the batch; do not hammer Telegram.
   if(code===401||code===429)break;
  }
 }
 await queueChecks();
 const timer=await db.prepare("SELECT MIN(next_at) AS at FROM work_notification_outbox WHERE kind IN ('mail-manager','mail-late','mail-failed') AND state IN ('pending','retry')").first<{at:number|null}>();
 const result={status:'ready',sent,failed,cancelled,unknown,...(timer?.at?{checkAt:timer.at}:{})};
 await db.prepare('UPDATE work_notification_config SET last_run=?,last_result=? WHERE id=?').bind(now,JSON.stringify(result),'p1').run();return result;
}
export async function authorizedDispatch(req:Request,runtime?:NotificationRuntime){
 const provided=req.headers.get('X-P1-Dispatch-Key')||'',expected=runtime?.runnerKey||'';
 if(!expected||provided.length!==64||expected.length!==64)return false;
 const a=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(provided)),b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(expected));
 let diff=0;const aa=new Uint8Array(a),bb=new Uint8Array(b);for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];return diff===0;
}

async function schedulerTable(db:D1Database){
 await db.prepare('CREATE TABLE IF NOT EXISTS work_scheduler_status (id INTEGER PRIMARY KEY, started INTEGER NOT NULL, result TEXT NOT NULL)').run();
}

export async function scheduledNotifications(db:D1Database,runtime?:NotificationRuntime){
 await schedulerTable(db);
 const started=Date.now();
 await db.prepare("INSERT INTO work_scheduler_status VALUES(1,?,'running') ON CONFLICT(id) DO UPDATE SET started=excluded.started,result=excluded.result").bind(started).run();
 let status='error';
 try{
  const result=await runNotifications(db,runtime);
  status=result.status;
  return result;
 }finally{
  await db.prepare('UPDATE work_scheduler_status SET result=? WHERE id=1 AND started=?').bind(status,started).run();
 }
}

export async function systemControl(db:D1Database,runtime:NotificationRuntime|undefined,botId:string){
 await schedulerTable(db);
 const config=await readConfig(db);
 let bot='Не настроен';
 if(config?.ciphertext&&runtime){
  try{
   const me=await botCall(await decrypt(config,runtime.encryptionKey),'getMe',{},runtime.fetcher);
   bot=me.is_bot&&String(me.id)===botId&&me.username===config.bot_username?'На связи':'Другой бот';
  }catch{bot='Проверка связи не прошла'}
 }
 const status=await notificationStatus(db,runtime);
 const scheduler=await db.prepare('SELECT started,result FROM work_scheduler_status WHERE id=1').first();
 const errors=await db.prepare("SELECT o.state,o.error_code,o.updated_at,m.name FROM work_notification_outbox o LEFT JOIN work_members m ON 'tg-'||m.telegram_id=o.recipient_id WHERE o.state IN ('failed','unknown','retry') ORDER BY o.updated_at DESC LIMIT 30").all();
 const members=await db.prepare("SELECT name,status FROM work_members WHERE status IN ('pending','revoked') AND role NOT IN ('customer','partner') ORDER BY name").all();
 const row=await db.prepare("SELECT payload FROM work_records WHERE id='p1'").first<{payload:string}>();
 const state=row?JSON.parse(row.payload) as NotificationState:null;
 const unlinked=(state?.installerProfiles??[]).filter(p=>!p.telegramActorId).map(p=>p.name);
 return {checked:Date.now(),bot,enabled:status.enabled,counts:status.counts,scheduler,errors:errors.results,members:members.results,unlinked};
}
