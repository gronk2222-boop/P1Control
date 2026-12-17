import {captureRows,fileKeys,snapshotResponse,type Snapshot} from './recovery-snapshot.ts';

const hour=3600000,day=24*hour;
const encoder=new TextEncoder();
type Run={started:number;state:string;updated:number;records:number;files:number;copied:number;tables_count:number;checked:number};
const root=(started:number)=>'p1-recovery/v1/'+started+'/';
type Audit={started:number;verified:number;finished:number;failed:number};
async function setup(db:D1Database){
 await db.prepare("CREATE TABLE IF NOT EXISTS work_backup_checks(started INTEGER PRIMARY KEY,verified INTEGER NOT NULL,finished INTEGER NOT NULL,failed INTEGER NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS work_backup_runs(started INTEGER PRIMARY KEY,state TEXT NOT NULL,updated INTEGER NOT NULL,records INTEGER NOT NULL,files INTEGER NOT NULL,copied INTEGER NOT NULL,tables_count INTEGER NOT NULL,checked INTEGER NOT NULL)").run();
}
async function latest(db:D1Database){
 return db.prepare('SELECT * FROM work_backup_runs ORDER BY started DESC LIMIT 1').first<Run>();
}
export async function backupPanel(db:D1Database){
 await setup(db);
 const copies=await db.prepare("SELECT * FROM work_backup_runs WHERE state='ready' ORDER BY started DESC LIMIT 7").all<Run>();
 const checks=await db.prepare("SELECT * FROM work_backup_checks ORDER BY started DESC LIMIT 7").all<Audit>();
 return {latest:await latest(db),copies:copies.results.map(copy=>({...copy,audit:checks.results.find(c=>c.started===copy.started)}))};
}
async function keyFor(raw:string,started:number){
 const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
 if(bytes.length!==32)throw Error('Backup key unavailable');
 const master=await crypto.subtle.importKey('raw',bytes,'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:encoder.encode(String(started)),info:encoder.encode('P1 CONTROL backup v1')},master,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function read(bucket:R2Bucket,key:CryptoKey,path:string){
 const object=await bucket.get(path);
 if(!object)throw Error('Missing backup object');
 const packed=await object.arrayBuffer();
 return crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(packed,0,12),additionalData:encoder.encode(path)},key,new Uint8Array(packed,12));
}
async function putChecked(bucket:R2Bucket,key:CryptoKey,path:string,bytes:ArrayBuffer){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(path)},key,bytes);
 await bucket.put(path,await new Blob([iv,cipher]).arrayBuffer());
 const restored=await read(bucket,key,path);
 const hash=async(data:ArrayBuffer)=>new Uint8Array(await crypto.subtle.digest('SHA-256',data));
 const a=await hash(bytes),b=await hash(restored);
 if(!a.every((byte,i)=>byte===b[i]))throw Error('Backup checksum mismatch');
 return restored;
}
function parse(bytes:ArrayBuffer,started:number){
 const snapshot=JSON.parse(new TextDecoder().decode(bytes)) as Snapshot;
 if(snapshot.createdAt!==new Date(started).toISOString()||!snapshot.tables.find(t=>t.table==='work_records')?.rows.some(r=>r.id==='p1')||
 !snapshot.tables.find(t=>t.table==='work_members')?.rows.length)throw Error('Incomplete CRM snapshot');
 return snapshot;
}

export async function savedArchive(db:D1Database,bucket:R2Bucket,secret:string,started:number){
 const run=await db.prepare("SELECT * FROM work_backup_runs WHERE started=? AND state='ready'").bind(started).first<Run>();
 if(!run)throw Error('No verified copy');
 if(await db.prepare('SELECT started FROM work_backup_checks WHERE started=? AND failed=1').bind(started).first())throw Error('Backup verification failed');
 return recoverStored(bucket,secret,started);
}

// Also works without any live SQL tables, from a read-only copy of the bucket.
async function openStored(bucket:R2Bucket,secret:string,started:number){
 if(!Number.isSafeInteger(started)||started<=0)throw Error('Invalid snapshot');
 const key=await keyFor(secret,started),path=root(started);
 const marker=JSON.parse(new TextDecoder().decode(await read(bucket,key,path+'complete')));
 const snapshot=parse(await read(bucket,key,path+'database'),started);
 const files=new Map(fileKeys(snapshot).map((name,index)=>[name,index]));
 if(files.size!==marker.files||marker.started!==started||marker.records!==snapshot.tables.reduce((n,t)=>n+t.rows.length,0))throw Error('Archive incomplete');
 return {snapshot,files,readFile:(index:number)=>read(bucket,key,path+'file-'+index)};
}
export async function recoverStored(bucket:R2Bucket,secret:string,started:number){
 const {snapshot,files,readFile}=await openStored(bucket,secret,started);
 return snapshotResponse(snapshot,name=>readFile(files.get(name)!));
}

// Independently read the sealed archive without consulting the live records or original files.
async function auditCopy(db:D1Database,bucket:R2Bucket|undefined,secret:string,run:Run,now:number){
 const prior=await db.prepare('SELECT * FROM work_backup_checks WHERE started=?').bind(run.started).first<Audit>();
 if(prior?.finished)return true;
 const cursor=prior?.verified??0;
 let verified=cursor,failed=0;
 try{
  if(!bucket)throw Error('Storage unavailable');
  const {snapshot,files,readFile}=await openStored(bucket,secret,run.started);
  if(run.checked<run.started||run.copied!==files.size||run.files!==files.size||
     run.tables_count!==snapshot.tables.length||run.records!==snapshot.tables.reduce((sum,t)=>sum+t.rows.length,0)||
     cursor<0||cursor>files.size)throw Error('Backup metadata mismatch');
  let bytes=0;
  while(verified<files.size&&verified-cursor<32&&bytes<32000000){
   bytes+=(await readFile(verified)).byteLength;
   verified++;
  }
 }catch{failed=1}
 const finished=!failed&&verified===run.files?now:0;
 await db.prepare(`INSERT INTO work_backup_checks VALUES(?,?,?,?)
 ON CONFLICT(started) DO UPDATE SET verified=excluded.verified,finished=excluded.finished,failed=excluded.failed
 WHERE work_backup_checks.finished=0 AND work_backup_checks.verified=?`).bind(run.started,verified,finished,failed,cursor).run();
 return failed===0;
}

// Only delete objects inside an expired backup's own namespace, after seven newer successes.
async function rotate(db:D1Database,bucket:R2Bucket){
 const retained=await db.prepare("SELECT started FROM work_backup_runs WHERE state='ready' ORDER BY started DESC LIMIT 1 OFFSET 6").first<{started:number}>();
 if(!retained)return;
 const old=await db.prepare('SELECT * FROM work_backup_runs WHERE started<? ORDER BY started LIMIT 1').bind(retained.started).first<Run>();
 if(!old||!Number.isSafeInteger(old.started)||old.started<=0)return;
 const prefix=root(old.started);
 const page=await bucket.list({prefix,limit:100});
 const names=page.objects.map(o=>o.key).filter(name=>name.startsWith(prefix));
 if(names.length)await bucket.delete(names);
 if(!page.truncated)await db.batch([
  db.prepare('DELETE FROM work_backup_checks WHERE started=?').bind(old.started),
  db.prepare('DELETE FROM work_backup_runs WHERE started=?').bind(old.started)
 ]);
}

// Called by the authenticated clock only. Never repeat a business action here.
export async function backupTick(db:D1Database,bucket:R2Bucket|undefined,secret:string,now=Date.now()){
 await setup(db);
 const last=await latest(db);
 if(last?.state==='ready'&&now-last.started<day){
  const ok=await auditCopy(db,bucket,secret,last,now);
  if(ok&&bucket)await rotate(db,bucket);
  return ok;
 }
 if(last?.state==='running'&&now-last.updated<10*60000)return now-last.started<6*hour;
 const resume=!!last&&last.state!=='ready'&&now-last.started<day;
 const started=resume?last.started:now;
 const claim=resume?
  db.prepare("UPDATE work_backup_runs SET updated=?,state='running' WHERE started=? AND updated=? AND state=?").bind(now,started,last.updated,last.state):
  db.prepare("INSERT OR IGNORE INTO work_backup_runs SELECT ?,'running',?,0,0,0,0,0 WHERE NOT EXISTS(SELECT 1 FROM work_backup_runs WHERE started>?)").bind(started,now,now-day);
 if(!(await claim.run()).meta.changes)return true;
 try{
  if(!bucket)throw Error('Storage unavailable');
  const key=await keyFor(secret,started),path=root(started);
  const saved=resume&&last.tables_count>0;
  let snapshot:Snapshot;
  if(saved)snapshot=parse(await read(bucket,key,path+'database'),started);
  else{
   const rows=await captureRows(db,'work',started);
   const bytes=encoder.encode(JSON.stringify(rows));
   snapshot=parse(await putChecked(bucket,key,path+'database',bytes.buffer),started);
  }
  const files=fileKeys(snapshot),count=snapshot.tables.reduce((n,t)=>n+t.rows.length,0);
  let copied=saved?last.copied:0;
  if(!saved)await db.prepare('UPDATE work_backup_runs SET records=?,files=?,tables_count=? WHERE started=? AND updated=?').bind(count,files.length,snapshot.tables.length,started,now).run();
  let volume=0;
  for(let n=0;n<32&&copied<files.length&&volume<32000000;n++){
   const source=await bucket.get(files[copied]);
   if(!source)throw Error('Missing source attachment');
   const bytes=await source.arrayBuffer();
   await putChecked(bucket,key,path+'file-'+copied,bytes);
   volume+=bytes.byteLength;copied++;
  }
  const complete=copied===files.length;
  if(complete)await putChecked(bucket,key,path+'complete',encoder.encode(JSON.stringify({started,records:count,files:copied})).buffer);
  await db.prepare('UPDATE work_backup_runs SET state=?,copied=?,checked=? WHERE started=? AND updated=?').bind(complete?'ready':'copying',copied,complete?now:0,started,now).run();
  return complete||now-started<6*hour;
 }catch{
  await db.prepare("UPDATE work_backup_runs SET state='failed' WHERE started=? AND updated=?").bind(started,now).run();
  return false;
 }
}
