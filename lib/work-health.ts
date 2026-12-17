import {botCall} from '../gateway/bot.ts';
import {decrypt,type NotificationRuntime} from './notifications.ts';
import {roles,type Role} from './model.ts';

const minute=60000;
export type Check={telegram_id:string;role:string;ok:boolean};
const labels={
 backup:'Не завершена проверка резервной копии CRM',
 inbox:'Два цикла подряд не обработана входящая почта',
 notifications:'Сбой обработки уведомлений',
 scheduler:'Планировщик уведомлений остановился или вернул ошибку',
 queue:'Есть зависшие или неподтверждённые отправки',
 accounts:'Не удалось сформировать один или несколько кабинетов',
 bot:'Бот недоступен или отключён',
 storage:'Не удалось прочитать данные CRM'
};
type Issue=keyof typeof labels;
type Snapshot={checked:number;issues:string;announced:string;delivery:string;checks:string};
async function tables(db:D1Database){
 await db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS work_health(id INTEGER PRIMARY KEY,checked INTEGER NOT NULL,issues TEXT NOT NULL,announced TEXT NOT NULL,delivery TEXT NOT NULL,checks TEXT NOT NULL)"),
  db.prepare("CREATE TABLE IF NOT EXISTS work_workspace_seen(telegram_id TEXT PRIMARY KEY,role TEXT NOT NULL,loaded INTEGER NOT NULL)"),
  db.prepare("CREATE TABLE IF NOT EXISTS work_workspace_screen(telegram_id TEXT PRIMARY KEY,role TEXT NOT NULL,narrow INTEGER,wide INTEGER)")
 ]);
}

export async function recordWorkspace(db:D1Database,id:string,role:string,screen?:'narrow'|'wide'){
 await tables(db);
 const now=Date.now();
 const writes=[db.prepare('INSERT INTO work_workspace_seen VALUES(?,?,?) ON CONFLICT(telegram_id) DO UPDATE SET loaded=excluded.loaded,role=excluded.role').bind(id,role,now)];
 if(screen)writes.push(db.prepare(`INSERT INTO work_workspace_screen(telegram_id,role,narrow,wide) VALUES(?,?,?,?)
  ON CONFLICT(telegram_id) DO UPDATE SET role=excluded.role,
  narrow=coalesce(excluded.narrow,CASE WHEN role=excluded.role THEN narrow END),
  wide=coalesce(excluded.wide,CASE WHEN role=excluded.role THEN wide END)`)
  .bind(id,role,screen==='narrow'?now:null,screen==='wide'?now:null));
 await db.batch(writes);
}

export async function healthSummary(db:D1Database){
 const read=()=>db.prepare('SELECT checked,delivery,issues FROM work_health WHERE id=1').first<Pick<Snapshot,'checked'|'delivery'|'issues'>>();
 const row=await read().catch(async error=>{
  if(!/no such table: work_health/i.test(String(error)))throw error;
  await tables(db);
  return read();
 });
 return {checked:row?.checked??0,delivery:row?.delivery??'',issues:row?.issues?row.issues.split(',').map(key=>labels[key as Issue]??'Требуется проверка CRM'):[]};
}

export async function healthPanel(db:D1Database){
 await tables(db);
 const row=await db.prepare('SELECT * FROM work_health WHERE id=1').first<Snapshot>();
 const checks:Check[]=row?JSON.parse(row.checks):[];
 const staff=await db.prepare(`SELECT m.name,m.telegram_id,m.role,v.loaded,w.narrow,w.wide,n.accepted,
 EXISTS(SELECT 1 FROM work_sessions s WHERE s.telegram_id=m.telegram_id AND s.expires>?) AS session
 FROM work_members m LEFT JOIN work_workspace_seen v ON v.telegram_id=m.telegram_id AND v.role=m.role
 LEFT JOIN work_workspace_screen w ON w.telegram_id=m.telegram_id AND w.role=m.role
 LEFT JOIN (SELECT recipient_id,max(updated_at) AS accepted FROM work_notification_outbox
  WHERE state='sent' AND message_id>0 GROUP BY recipient_id) n ON n.recipient_id='tg-'||m.telegram_id
 WHERE m.status='active' AND m.role NOT IN ('partner','customer') ORDER BY m.name`).bind(Date.now()).all<{name:string;telegram_id:string;role:Role;loaded:number|null;narrow:number|null;wide:number|null;accepted:number|null;session:number}>();
 return {checked:row?.checked??0,delivery:row?.delivery??'',issues:row?.issues?row.issues.split(',').map(code=>labels[code as Issue]):[],
  staff:staff.results.map(m=>({name:m.name,role:roles[m.role],session:!!m.session,loaded:m.loaded,narrow:m.narrow,wide:m.wide,accepted:m.accepted,
   ok:checks.find(item=>item.telegram_id===m.telegram_id&&item.role===m.role)?.ok??null}))};
}

// Run only from the authenticated inbox clock. Never create sessions or submit business operations.
export async function monitor(db:D1Database,runtime:NotificationRuntime,botId:string,probe:()=>Promise<Check[]>,now=Date.now(),backupOK=true){
 await tables(db);
 const old=await db.prepare('SELECT * FROM work_health WHERE id=1').first<Snapshot>();
 if(old&&old.checked>=now)return;
 const problems=new Set<Issue>();
 if(!backupOK)problems.add('backup');
 let checks:Check[]=[];
 try{
  checks=await probe();
  if(!checks.length||checks.some(x=>!x.ok))problems.add('accounts');
 }catch{problems.add('storage')}
 try{
  const clock=await db.prepare('SELECT routed,notices FROM work_inbox_clock_runs WHERE finished IS NOT NULL ORDER BY started DESC LIMIT 2').all<{routed:number;notices:number}>();
  if(clock.results.length===2&&clock.results.every(r=>r.routed<0))problems.add('inbox');
  if(!clock.results[0]?.notices)problems.add('notifications');
  const last=await db.prepare('SELECT started,result FROM work_scheduler_status WHERE id=1').first<{started:number;result:string}>();
  if(!last||now-last.started>90*minute||!['ready','running'].includes(last.result)||last.result==='running'&&now-last.started>15*minute)problems.add('scheduler');
  const blocked=await db.prepare(`SELECT 1 FROM work_notification_outbox WHERE
    (state IN ('failed','unknown') AND updated_at>?) OR (state='sending' AND updated_at<?)
    OR (state IN ('pending','retry') AND next_at<?) LIMIT 1`).bind(now-60*minute,now-10*minute,now-90*minute).first();
  if(blocked)problems.add('queue');
 }catch{problems.add('storage')}
 let token='';
 const owner=runtime.ownerId;
 try{
  const config=await db.prepare("SELECT ciphertext,iv,enabled FROM work_notification_config WHERE id='p1'").first<{ciphertext:string;iv:string;enabled:number}>();
  if(!config?.enabled)throw Error();
  const candidate=await decrypt(config,runtime.encryptionKey);
  const profile=await botCall(candidate,'getMe',{},runtime.fetcher);
  if(!profile.is_bot||String(profile.id)!==botId)throw Error();
  token=candidate;
 }catch{problems.add('bot')}
 const issues=[...problems].sort().join(',');
 const previous=old?.announced??'';
 const changed=previous!==issues;
 const claim=await db.prepare(`INSERT INTO work_health VALUES(1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
 checked=excluded.checked,issues=excluded.issues,delivery=excluded.delivery,checks=excluded.checks
 WHERE work_health.checked<excluded.checked`).bind(now,issues,previous,changed?'pending':issues?'sent':'ok',JSON.stringify(checks)).run();
 if(!claim.meta.changes||!changed)return;
 let delivered=false;
 try{
  if(!token||!owner||!/^\d+$/.test(owner)||!Number.isSafeInteger(Number(owner)))throw Error();
  const active=await db.prepare("SELECT 1 FROM work_members WHERE telegram_id=? AND role='director' AND status='active'").bind(owner).first();
  if(!active)throw Error();
  const description=issues?[...problems].map(key=>labels[key]).join('\n'):'Контрольные показатели снова в норме.';
  const text='P1 CONTROL · '+(issues?'Требуется проверка':'Восстановление')+' · '+new Date(now).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК\n'+description+'\nОткройте «Системный контроль» в кабинете руководителя.';
  const result=await botCall(token,'sendMessage',{chat_id:Number(owner),text,protect_content:true},runtime.fetcher);
  delivered=Number.isSafeInteger(result.message_id);
 }catch{/* The independent check reads delivery failures, without using Telegram. */}
 await db.prepare('UPDATE work_health SET announced=?,delivery=? WHERE id=1 AND checked=?').bind(delivered?issues:previous,delivered?'sent':'failed',now).run();
}
