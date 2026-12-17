import {DatabaseSync} from 'node:sqlite';
export class GatewayStore {
 db:DatabaseSync;
 constructor(path:string){this.db=new DatabaseSync(path);this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS pilot_meta(key TEXT PRIMARY KEY,value INTEGER NOT NULL);
 INSERT OR IGNORE INTO pilot_meta VALUES('offset',0);
 CREATE TABLE IF NOT EXISTS pilot_updates(update_id INTEGER PRIMARY KEY,received_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS pilot_outbox(update_id INTEGER PRIMARY KEY,payload TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,retry_at INTEGER NOT NULL DEFAULT 0,message_id INTEGER);
 CREATE TABLE IF NOT EXISTS pilot_lease(id INTEGER PRIMARY KEY CHECK(id=1),owner TEXT NOT NULL,expires INTEGER NOT NULL);`);}
 acquire(owner:string,now=Date.now()){
  return this.db.prepare('INSERT INTO pilot_lease VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,expires=excluded.expires WHERE pilot_lease.expires<? OR pilot_lease.owner=?').run(owner,now+90000,now,owner).changes===1;
 }
 release(owner:string){this.db.prepare('DELETE FROM pilot_lease WHERE id=1 AND owner=?').run(owner);}
 offset(){return Number(this.db.prepare("SELECT value FROM pilot_meta WHERE key='offset'").get()!.value);}
 record(id:number,reply:unknown|null,now=Date.now()){
  if(!Number.isSafeInteger(id)||id<0)throw new Error('Invalid update ID');
  this.db.exec('BEGIN IMMEDIATE');try{
   const inserted=this.db.prepare('INSERT OR IGNORE INTO pilot_updates VALUES(?,?)').run(id,now).changes===1;
   if(inserted&&reply)this.db.prepare('INSERT INTO pilot_outbox(update_id,payload) VALUES(?,?)').run(id,JSON.stringify(reply));
   this.db.prepare("UPDATE pilot_meta SET value=MAX(value,?) WHERE key='offset'").run(id+1);this.db.exec('COMMIT');return inserted;
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 claim(now=Date.now()){
  return this.db.prepare("UPDATE pilot_outbox SET state='sending',attempts=attempts+1 WHERE update_id=(SELECT update_id FROM pilot_outbox WHERE state='pending' AND retry_at<=? ORDER BY update_id LIMIT 1) RETURNING *").get(now) as {update_id:number;payload:string;attempts:number}|undefined;
 }
 sent(id:number,messageId:number){this.db.prepare("UPDATE pilot_outbox SET state='sent',message_id=? WHERE update_id=? AND state='sending'").run(messageId,id);}
 fail(id:number,code:number,retryAfter:number,now=Date.now()){
  // Explicit 429 means not sent; network failures/crashes have an ambiguous result.
  // Never silently resend an ambiguous delivery. Operator inspects it before a retry.
  this.db.prepare("UPDATE pilot_outbox SET state=?,retry_at=? WHERE update_id=? AND state='sending'").run(code===429?'pending':code===0?'unknown':'failed',now+Math.max(1,retryAfter)*1000,id);
 }
 recover(){this.db.prepare("UPDATE pilot_outbox SET state='unknown' WHERE state='sending'").run();}
 close(){this.db.close();}
}
