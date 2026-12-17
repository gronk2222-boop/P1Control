import {Denied} from './model.ts';
type Source={telegram_id:string;name:string;role:string};
export type Signal={seenThrough:number;id:number;at:number;actor:string;name:string;role:string;reason:string;target:string};
async function prepare(db:D1Database){
 await db.prepare('CREATE TABLE IF NOT EXISTS p1_control_events(id INTEGER PRIMARY KEY AUTOINCREMENT,at INTEGER NOT NULL,actor TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL,reason TEXT NOT NULL,target TEXT NOT NULL)').run();
 await db.prepare('CREATE INDEX IF NOT EXISTS p1_control_actor_time ON p1_control_events(actor,at)').run();
}
export async function signal(db:D1Database,m:Source,reason:string,target:string){
 await prepare(db);
 await db.prepare('INSERT INTO p1_control_events(at,actor,name,role,reason,target) VALUES (?,?,?,?,?,?)').bind(Date.now(),m.telegram_id,m.name,m.role,reason,target.slice(0,90)).run();
}
export async function guard(db:D1Database,m:Source,owner:boolean,route:string,path:string[]){
 if(!owner&&['backup','saved-archive','recovery-snapshot','clients-export','customer-export'].includes(route)){
  await signal(db,m,'Выгрузка базы заблокирована',route);
  throw new Denied(403,'Недостаточно прав для выгрузки');
 }
 if(!owner&&['engineering-file','stock-file','accounting-file','installer-file'].includes(path[0])&&path.length===2){
  await signal(db,m,'file',path[1]);
  const row=await db.prepare("SELECT COUNT(DISTINCT target) AS n FROM p1_control_events WHERE actor=? AND at>=? AND reason='file'").bind(m.telegram_id,Date.now()-60000).first<{n:number}>();
  if((row?.n||0)>10){
   await signal(db,m,'Массовое скачивание заблокировано',path[1]);
   throw new Denied(429,'Более 10 разных файлов за минуту. Повторите позже.');
  }
 }
}
async function prepareReader(db:D1Database){
 await prepare(db);
 await db.prepare('CREATE TABLE IF NOT EXISTS p1_control_read(reader TEXT PRIMARY KEY, through_id INTEGER NOT NULL)').run();
}
export async function securityFeed(db:D1Database,reader:string){
 await prepareReader(db);
 return (await db.prepare(`SELECT e.*, COALESCE(r.through_id,0) AS seenThrough FROM p1_control_events e
  LEFT JOIN p1_control_read r ON r.reader=? WHERE e.reason!='file' ORDER BY e.id DESC LIMIT 50`).bind(reader).all<Signal>()).results;
}
export async function markSecurityRead(db:D1Database,reader:string,through:unknown){
 if(typeof through!=='number'||!Number.isSafeInteger(through)||through<1)throw new Denied(400,'Проверьте номер события');
 await prepareReader(db);
 const event=await db.prepare("SELECT id FROM p1_control_events WHERE id=? AND reason!='file'").bind(through).first();
 if(!event)throw new Denied(404,'Событие не найдено');
 // A stale tab must never undo a later acknowledgement or hide a more recent event.
 await db.prepare(`INSERT INTO p1_control_read(reader,through_id) VALUES(?,?)
  ON CONFLICT(reader) DO UPDATE SET through_id=MAX(through_id,excluded.through_id)`).bind(reader,through).run();
 return {through};
}
