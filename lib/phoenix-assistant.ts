import {ensurePartnerDeals} from './partner-pilot.ts';
import {Denied} from './model.ts';
import {encrypt,decrypt} from './notifications.ts';
import {chatBotId} from './work-telegram-chat.ts';
import {parseBody} from './api.ts';
import {spokenReminder} from './spoken-reminder.ts';

async function tables(db:D1Database){
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS phoenix_calendar(id TEXT PRIMARY KEY,deal TEXT,title TEXT,due TEXT)'),
  db.prepare('CREATE TABLE IF NOT EXISTS phoenix_bot(id INTEGER PRIMARY KEY,ciphertext TEXT,iv TEXT,username TEXT,secret TEXT)'),
  db.prepare('CREATE TABLE IF NOT EXISTS phoenix_messages(event INTEGER PRIMARY KEY,chat TEXT,body TEXT,at INTEGER)'),
 ]);
}
type Bot={ciphertext:string;iv:string;username:string;secret:string};
async function api(token:string,method:string,body:unknown={}){
 const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const result=await r.json() as {ok:boolean;result:{username:string;url?:string}};
 if(!r.ok||!result.ok)throw new Denied(502,'Telegram не подтвердил операцию');
 return result.result;
}
export async function phoenixWebhook(db:D1Database,req:Request){
 const secret=req.headers.get('X-Telegram-Bot-Api-Secret-Token');
 if(!secret)throw new Denied();
 await tables(db);
 const bot=await db.prepare('SELECT secret FROM phoenix_bot WHERE id=1').first<Bot>();
 if(!bot||bot.secret!==secret)throw new Denied();
 const update=await parseBody(req,100000),m=update.message as {chat?:{type:string;id:number};text?:string}|undefined;
 if(m?.chat?.type!=='private'||typeof m.text!=='string'||m.text.startsWith('/start')||!Number.isSafeInteger(update.update_id)||!Number.isSafeInteger(m.chat.id))return {ok:true};
 const chat=String(m.chat.id),text=m.text.slice(0,4000);
 await ensurePartnerDeals(db);
 // One open pilot conversation per chat. Delivery retries are harmless in both tables.
 await db.batch([
  db.prepare('INSERT OR IGNORE INTO phoenix_messages VALUES(?,?,?,?)').bind(update.update_id,chat,text,Date.now()),
  db.prepare("INSERT OR IGNORE INTO work_partner_pilot_deals VALUES('phoenix',?,?,?,1)").bind('tg-'+chat,text.slice(0,160),'Новая заявка')
 ]);
 return {ok:true};
}
export async function phoenixAssistant(db:D1Database,b:Record<string,unknown>|undefined,key:string,staff:string,main:string|undefined,origin:string){
 await tables(db);
 let bot=await db.prepare('SELECT * FROM phoenix_bot WHERE id=1').first<Bot>();
 if(b?.action==='connect'){
  const token=String(b.token||'').trim(),id=chatBotId(token,staff);
  if(!id||id===main?.split(':')[0]||!key)throw new Denied(400,'Нужен токен отдельного бота партнёра');
  const url=origin+'/api/work/phoenix-hook';
  const info=await api(token,'getWebhookInfo');
  if(info.url&&info.url!==url)throw new Denied(409,'Бот уже обслуживает другой адрес');
  const me=await api(token,'getMe');
  if(bot&&me.username!==bot.username)throw new Denied(409,'В кабинете уже настроен другой бот');
  const encrypted=await encrypt(token,key,'phoenix-bot');
  await db.prepare('INSERT OR IGNORE INTO phoenix_bot VALUES(1,?,?,?,?)').bind(encrypted.ciphertext,encrypted.iv,me.username,crypto.randomUUID()).run();
  bot=await db.prepare('SELECT * FROM phoenix_bot WHERE id=1').first<Bot>();
  if(!bot||bot.username!==me.username)throw new Denied(409);
  await api(token,'setWebhook',{url,secret_token:bot.secret,allowed_updates:['message']});
  await db.prepare('UPDATE phoenix_bot SET ciphertext=?,iv=? WHERE id=1').bind(encrypted.ciphertext,encrypted.iv).run();
 }else if(b?.action==='remind'){
  const item=spokenReminder(String(b.command||''));const deal=String(b.deal||'');
  if(!item?.due||!item.title)throw new Denied(400,'Укажите действие, дату и время, например «Напомни завтра в 10:00 позвонить клиенту»');
  if(!/^[a-f\d-]{36}$/i.test(String(b.id)))throw new Denied(400);
  if(deal&&!await db.prepare("SELECT id FROM work_partner_pilot_deals WHERE organization='phoenix' AND id=?").bind(deal).first())throw new Denied(404);
  await db.prepare('INSERT OR IGNORE INTO phoenix_calendar VALUES(?,?,?,?)').bind(b.id,deal,item.title,item.due).run();
 }else if(b?.action==='reply'){
  if(!bot||!key)throw new Denied(409);
  const chat=String(b.chat),body=String(b.text||'').trim();
  if(!body||body.length>4000||!await db.prepare('SELECT event FROM phoenix_messages WHERE chat=? LIMIT 1').bind(chat).first())throw new Denied(400);
  await api(await decrypt(bot,key,'phoenix-bot'),'sendMessage',{chat_id:chat,text:body});
 }else if(b)throw new Denied(400);
 return {username:bot?.username,events:(await db.prepare('SELECT * FROM phoenix_calendar ORDER BY due').all()).results,messages:(await db.prepare('SELECT * FROM phoenix_messages ORDER BY event DESC LIMIT 100').all()).results};
}
