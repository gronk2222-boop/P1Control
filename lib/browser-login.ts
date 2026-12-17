import {Denied} from './model.ts';
import {digest} from './api.ts';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const invalid=()=>new Denied(401,'Код недействителен, уже использован или истёк. Получите новый код в CRM внутри Telegram.');
export async function createBrowserCode(db:D1Database,telegramId:string,parentHash:string){
 const now=Date.now(),parent=await db.prepare('SELECT expires FROM work_sessions WHERE token_hash=? AND telegram_id=? AND expires>?').bind(parentHash,telegramId,now).first<{expires:number}>();if(!parent)throw invalid();
 const raw=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>alphabet[n&31]).join(''),codeHash=await digest('p1-browser-code-v1:'+raw),expires=Math.min(parent.expires,now+5*60000);
 await db.batch([db.prepare('DELETE FROM work_browser_codes WHERE telegram_id=? OR expires<=?').bind(telegramId,now),db.prepare('INSERT INTO work_browser_codes(code_hash,telegram_id,parent_hash,expires) VALUES(?,?,?,?)').bind(codeHash,telegramId,parentHash,expires)]);
 return {code:raw.match(/.{4}/g)!.join('-'),expires};
}
export async function redeemBrowserCode(db:D1Database,value:unknown){
 if(typeof value!=='string'||value.length>64)throw invalid();const raw=value.replace(/[\s-]/g,'').toUpperCase();if(!/^[A-HJ-NP-Z2-9]{16}$/.test(raw))throw invalid();
 const hash=await digest('p1-browser-code-v1:'+raw),now=Date.now(),token=crypto.randomUUID()+crypto.randomUUID(),tokenHash=await digest(token);
 // The transaction claims the code once and checks the still-live source session and current role.
 const results=await db.batch([
  db.prepare("INSERT INTO work_sessions(token_hash,telegram_id,expires) SELECT ?,c.telegram_id,p.expires FROM work_browser_codes c JOIN work_sessions p ON p.token_hash=c.parent_hash AND p.telegram_id=c.telegram_id JOIN work_members m ON m.telegram_id=c.telegram_id WHERE c.code_hash=? AND c.expires>? AND p.expires>? AND m.status='active' AND m.role IN ('director','deputy','marketing','lawyer','manager','engineer','production','installer','accountant','customer','partner')").bind(tokenHash,hash,now,now),
  db.prepare('DELETE FROM work_browser_codes WHERE code_hash=?').bind(hash)
 ]);
 if(results[0].meta.changes!==1)throw invalid();
 const session=await db.prepare('SELECT telegram_id,expires FROM work_sessions WHERE token_hash=?').bind(tokenHash).first<{telegram_id:string;expires:number}>();if(!session)throw invalid();
 const member=await db.prepare('SELECT * FROM work_members WHERE telegram_id=?').bind(session.telegram_id).first<{telegram_id:string;name:string;username:string;role:string;status:string;joined_at:number}>();if(!member||member.status!=='active')throw invalid();
 return {token,expires:session.expires,member};
}
