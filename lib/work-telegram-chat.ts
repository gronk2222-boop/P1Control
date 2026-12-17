import {commandReply} from './p1-assist.ts';
import {socialLead} from './social-sales.ts';
import type {InstallerFileRuntime} from './installer-files.ts';
import {telegramSalesLeads,type Lead} from './work-telegram-sales.ts';
import {digest,parseBody} from './api.ts';
import {Denied,type Actor} from './model.ts';

type Thread={chat_id:string;name:string;assignee:string|null;updated_at:number;worked:boolean};
type Message={id:string;body:string;sender:string;at:number;status:string};

async function tables(db:D1Database){
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS work_tg_threads(bot_id TEXT,chat_id TEXT,name TEXT,assignee TEXT,updated_at INTEGER,PRIMARY KEY(bot_id,chat_id))'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_tg_messages(bot_id TEXT,chat_id TEXT,id TEXT,body TEXT,sender TEXT,at INTEGER,status TEXT,PRIMARY KEY(bot_id,chat_id,id))'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_tg_completed(bot_id TEXT,chat_id TEXT,completed_at INTEGER,completed_by TEXT,PRIMARY KEY(bot_id,chat_id))'),
  db.prepare('CREATE INDEX IF NOT EXISTS work_tg_message_history ON work_tg_messages(bot_id,chat_id,at)'),
 ]);
}

export function chatBotId(token:string|undefined,staffBotId:string){
 if(!token||!/^\d{5,16}:[A-Za-z0-9_-]{20,150}$/.test(token))return '';
 const id=token.split(':')[0];
 return id===staffBotId?'':id;
}

async function bot(token:string,method:string,body:object){
 const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 const data=await response.json() as {ok:boolean;result?:{file_path?:string;file_size:number;username:string;url?:string;pending_update_count?:number;is_bot?:boolean;id:number;last_error_date?:number}};
 return {ok:response.ok&&data.ok===true,result:data.result};
}

const hookSecret=(token:string)=>digest('p1-customer-telegram:'+token);
const salesChatAccess=(actor:Actor)=>['director','deputy','manager'].includes(actor.role);

export async function receiveTelegramChat(req:Request,db:D1Database,token:string|undefined,staffBotId:string,files?:InstallerFileRuntime){
 const botId=chatBotId(token,staffBotId);
 if(!botId||!token||req.headers.get('X-Telegram-Bot-Api-Secret-Token')!==await hookSecret(token))throw new Denied(403);
 const update=await parseBody(req,100000) as {message?:{chat?:{id:number;type:string;first_name?:string;last_name?:string};message_id:number;text?:string;date:number;from?:{is_bot:boolean}}};
 const msg=update.message;
 if(msg?.chat?.type!=='private'||msg.from?.is_bot||!Number.isSafeInteger(msg.chat.id)||msg.chat.id<=0||!Number.isSafeInteger(msg.message_id))return {ok:true};
 const extra=msg as typeof msg & {caption?:string;document?:{file_id:string;file_name?:string};photo?:{file_id:string;file_name?:string}[]};
 const media=extra.document||extra.photo?.at(-1);
 let body=(msg.text||extra.caption||'').slice(0,4096);
 let file;
 if(media&&files?.bucket){
  let stage='metadata';
  try{
   const f=await bot(token,'getFile',{file_id:media.file_id});
   const path=f.result?.file_path;
   if(!f.ok||!path||typeof path!=='string'||path.includes('..')||(f.result?.file_size??0)>20*1024*1024)throw Error();
   stage='download';
   const r=await fetch('https://api.telegram.org/file/bot'+token+'/'+path.split('/').map(encodeURIComponent).join('/'),{redirect:'manual',signal:AbortSignal.timeout(15000)});
   if(!r.ok){stage='HTTP '+r.status;throw Error()}
   file={name:media.file_name||'photo.jpg',data:new Uint8Array(await r.arrayBuffer())};
  }catch{body+=' [Вложение доступно только в Telegram. Запросите файл на почту. Код '+(stage==='metadata'?'Т1':stage==='download'?'Т2':stage)+']'}
 }
 if(!body)body=media?'Вложение из Telegram':'[Сообщение Telegram]';
 const name=[msg.chat.first_name,msg.chat.last_name].filter(value=>typeof value==='string').join(' ').slice(0,160)||'Клиент Telegram';
 const at=Number.isSafeInteger(msg.date)?msg.date*1000:Date.now();
 const chat=String(msg.chat.id);
 await tables(db);
 const inserted=await db.batch([
  db.prepare('INSERT INTO work_tg_threads(bot_id,chat_id,name,updated_at) VALUES(?,?,?,?) ON CONFLICT(bot_id,chat_id) DO UPDATE SET name=excluded.name,updated_at=MAX(updated_at,excluded.updated_at)').bind(botId,chat,name,at),
  db.prepare("INSERT OR IGNORE INTO work_tg_messages VALUES(?,?,?,?,?,?,'received')").bind(botId,chat,'tg:'+msg.message_id,body,'',at),
 ]);
 const answer=!media&&commandReply(body.trim());
 if(answer){
  if(inserted[1].meta.changes){
   const result=await bot(token,'sendMessage',{chat_id:chat,text:answer}).catch(()=>null);
   await db.prepare('INSERT OR IGNORE INTO work_tg_messages VALUES(?,?,?,?,?,?,?)').bind(botId,chat,'assistant:'+msg.message_id,answer,'P1',Date.now(),result?.ok?'sent':'failed').run();
  }
  return {ok:true};
 }
 if(files&&body!=='/start'){
  const lead=await socialLead(db,{channel:'Telegram',chat,name,key:String(msg.message_id),text:body,at,file,botId},files);
  return {ok:true,lead:!!lead.id};
 }
 return {ok:true};
}

export async function customerCheck(token:string|undefined,staffId:string,origin:string){
 if(!token||!chatBotId(token,staffId))return {configured:false};
 const profile=await bot(token,'getMe',{}),hook=await bot(token,'getWebhookInfo',{});
 return {configured:profile.ok,username:profile.result?.username,connected:hook.ok&&hook.result?.url===origin+'/api/work/telegram-chat-webhook',pending:hook.result?.pending_update_count,other:!!hook.result?.url&&hook.result.url!==origin+'/api/work/telegram-chat-webhook',lastErrorAt:hook.result?.last_error_date};
}

const salesBotId='secretary-sales';

async function syncSalesAssignments(db:D1Database){
 await db.prepare(`UPDATE work_tg_threads AS t SET assignee=NULLIF(json_extract(i.value,'$.managerId'),'')
  FROM work_records r,json_each(r.payload,'$.inquiries') i
  WHERE r.id='p1' AND t.bot_id='secretary-sales' AND json_extract(i.value,'$.autoRouted')=1
  AND json_extract(i.value,'$.id')=t.chat_id AND t.assignee IS NOT NULLIF(json_extract(i.value,'$.managerId'),'')`).run();
}

function updateInquiryManager(db:D1Database,chat:string,manager:string|null,onlyUnassigned:boolean){
 return db.prepare(`UPDATE work_records SET payload=json_set(payload,'$.inquiries['||i.key||'].managerId',?,
  '$.inquiries['||i.key||'].revision',json_extract(i.value,'$.revision')+1),version=version+1
  FROM (SELECT j.key,j.value FROM work_records r,json_each(r.payload,'$.inquiries') j WHERE r.id='p1'
  AND json_extract(j.value,'$.id')=? AND json_extract(j.value,'$.autoRouted')=1) i
  WHERE id='p1' AND (?=0 OR json_extract(i.value,'$.managerId')='')`).bind(manager??'',chat,Number(onlyUnassigned));
}

export async function importTelegramSalesChats(db:D1Database,leads:Lead[]){
 await tables(db);
 for(const lead of leads){
  if(!/^[a-f0-9-]{36}$/i.test(lead.id)||!Number.isFinite(Date.parse(lead.at)))continue;
  const at=Date.parse(lead.at);
  await db.batch([
   db.prepare('INSERT OR IGNORE INTO work_tg_threads(bot_id,chat_id,name,updated_at) VALUES(?,?,?,?)').bind(salesBotId,lead.id,[lead.name,lead.receipt].filter(Boolean).join(' · '),at),
   db.prepare("INSERT OR IGNORE INTO work_tg_messages VALUES(?,?,?,?,?,?,'received')").bind(salesBotId,lead.id,'lead:'+lead.id,lead.text||'Вложение из Telegram','',at),
  ]);
 }
 await syncSalesAssignments(db);
}

async function replyToSalesLead(key:string,id:string,text:string){
 const response=await fetch('https://proizvodstvo1-telegram.invalid/api/secretary/sales-feed',{
  method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify({id,text}),signal:AbortSignal.timeout(18000),redirect:'error',
 });
 if(response.status>=500)return 'unknown';
 return response.ok&&(await response.json() as {ok?:boolean}).ok===true?'sent':'failed';
}

export async function telegramChat(req:Request,route:string,db:D1Database,actor:Actor,staff:Actor[],owner:boolean,token:string|undefined,staffBotId:string,bridgeKey?:string,readOnly=false){
 if(!salesChatAccess(actor))throw new Denied();
 const botId=bridgeKey?salesBotId:chatBotId(token,staffBotId);
 const canAssign=actor.role==='director';
 const canClaim=actor.role==='manager';
 const assignees=canAssign?staff.filter(item=>item.role==='manager').map(({id,name})=>({id,name})):[];
 const url=new URL(req.url);
 if(route==='telegram-chats'&&req.method==='GET'){
  if(!botId)return {configured:false,threads:[],assignees};
  await tables(db);
  let syncWarning=false;
  if(bridgeKey&&!readOnly){
   try{await importTelegramSalesChats(db,await telegramSalesLeads(bridgeKey));}
   catch{syncWarning=true;}
  }
  if(bridgeKey)await syncSalesAssignments(db);
  const threads=await db.prepare("SELECT (SELECT MIN(at) FROM work_tg_messages x WHERE x.bot_id=t.bot_id AND x.chat_id=t.chat_id AND x.status='received') AS received,(SELECT MIN(at) FROM work_tg_messages x WHERE x.bot_id=t.bot_id AND x.chat_id=t.chat_id AND x.status='sent') AS responded,t.chat_id,t.name,t.assignee,t.updated_at,COALESCE(c.completed_at>=t.updated_at,0) AS worked FROM work_tg_threads t LEFT JOIN work_tg_completed c ON c.bot_id=t.bot_id AND c.chat_id=t.chat_id WHERE t.bot_id=? AND (?=1 OR t.assignee=? OR (?=1 AND t.assignee IS NULL)) ORDER BY t.updated_at DESC LIMIT 150").bind(botId,Number(canAssign),actor.id,Number(canClaim)).all<Thread>();
  return {configured:true,managed:Boolean(bridgeKey),syncWarning,threads:threads.results,assignees};
 }
 if(!botId||(!bridgeKey&&!token))throw new Denied(503,'Подключите клиентского бота Telegram');
 if(route==='telegram-chat-connect'&&req.method==='POST'){
  if(!owner||bridgeKey||!token)throw new Denied();
  const target=url.origin+'/api/work/telegram-chat-webhook';
  let username:string;
  try{
   const info=await bot(token,'getWebhookInfo',{});
   const profile=await bot(token,'getMe',{});
   if(!info.ok||!profile.ok||!profile.result?.is_bot||String(profile.result.id)!==botId)throw new Error();
   if(info.result?.url&&info.result.url!==target)throw new Denied(409,'У этого бота уже есть другой обработчик Telegram');
   if(!/^[A-Za-z0-9_]{5,32}$/.test(profile.result.username))throw new Error();
   const result=await bot(token,'setWebhook',{url:target,secret_token:await hookSecret(token),allowed_updates:['message']});
   if(!result.ok)throw new Error();
   username=profile.result.username;
  }catch(e){if(e instanceof Denied)throw e;throw new Denied(502,'Telegram не подтвердил подключение бота');}
  return {username};
 }
 if(!['GET','POST'].includes(req.method))throw new Denied(404);
 await tables(db);
 if(bridgeKey)await syncSalesAssignments(db);
 const body=req.method==='POST'?await parseBody(req,30000):{};
 const chat=req.method==='GET'?url.searchParams.get('chat'):body.chat;
 if(typeof chat!=='string'||!(bridgeKey?/^[a-f0-9-]{36}$/i:/^\d{1,16}$/).test(chat))throw new Denied(400);
 if(route==='telegram-chat-claim'&&req.method==='POST'){
  if(!canClaim)throw new Denied();
  const claim=db.prepare('UPDATE work_tg_threads SET assignee=? WHERE bot_id=? AND chat_id=? AND assignee IS NULL').bind(actor.id,botId,chat);
  const [result]=await db.batch(bridgeKey?[claim,updateInquiryManager(db,chat,actor.id,true)]:[claim]);
  if(!result.meta.changes)throw new Denied(409,'Диалог уже взял другой сотрудник');
  return {ok:true};
 }
 const thread=await db.prepare('SELECT * FROM work_tg_threads WHERE bot_id=? AND chat_id=? AND (?=1 OR assignee=? OR (?=1 AND assignee IS NULL))').bind(botId,chat,Number(canAssign),actor.id,Number(readOnly&&canClaim)).first<Thread>();
 if(!thread)throw new Denied(404);
 if(route==='telegram-chat'&&req.method==='GET'){
  const messages=await db.prepare('SELECT id,body,sender,at,status FROM work_tg_messages WHERE bot_id=? AND chat_id=? ORDER BY at DESC,id DESC LIMIT 100').bind(botId,chat).all<Message>();
  return {messages:messages.results.reverse()};
 }
 if(route==='telegram-chat-status'&&req.method==='POST'){
  if(typeof body.worked!=='boolean')throw new Denied(400);
  if(body.worked){
   if(!Number.isSafeInteger(body.updatedAt)||body.updatedAt!==thread.updated_at)throw new Denied(409,'В чате появилось новое сообщение. Обновите диалог.');
   await db.prepare('INSERT INTO work_tg_completed VALUES(?,?,?,?) ON CONFLICT(bot_id,chat_id) DO UPDATE SET completed_at=excluded.completed_at,completed_by=excluded.completed_by').bind(botId,chat,thread.updated_at,actor.id).run();
  }else await db.prepare('DELETE FROM work_tg_completed WHERE bot_id=? AND chat_id=?').bind(botId,chat).run();
  return {ok:true};
 }
 if(route==='telegram-chat-assign'&&req.method==='POST'){
  if(!canAssign)throw new Denied();
  const assignee=body.assignee;
  if(assignee!==null&&!assignees.some(item=>item.id===assignee))throw new Denied(400,'Выберите сотрудника');
  const change=db.prepare('UPDATE work_tg_threads SET assignee=? WHERE bot_id=? AND chat_id=?').bind(assignee,botId,chat);
  await db.batch(bridgeKey?[change,updateInquiryManager(db,chat,assignee as string|null,false)]:[change]);
  return {ok:true};
 }
 if(route!=='telegram-chat-send'||req.method!=='POST')throw new Denied(404);
 const {id,text}=body;
 if(typeof id!=='string'||!/^out:[0-9a-f-]{36}$/.test(id)||typeof text!=='string'||!text.trim()||text.length>(bridgeKey?4000:4096))throw new Denied(400,'Введите текст сообщения');
 const at=Date.now();
 const claimed=await db.prepare("INSERT OR IGNORE INTO work_tg_messages SELECT bot_id,chat_id,?,?,?,?,'sending' FROM work_tg_threads WHERE bot_id=? AND chat_id=? AND (?=1 OR assignee=?)").bind(id,text,actor.name,at,botId,chat,Number(canAssign),actor.id).run();
 if(!claimed.meta.changes){
  const previous=await db.prepare('SELECT id FROM work_tg_messages WHERE bot_id=? AND chat_id=? AND id=?').bind(botId,chat,id).first();
  if(!previous)throw new Denied(404);
  return {ok:true};
 }
 let status='unknown';
 try{if(bridgeKey)status=await replyToSalesLead(bridgeKey,chat,text);else if(token){const result=await bot(token,'sendMessage',{chat_id:chat,text});status=result.ok?'sent':'failed';}}catch{/* Telegram may have accepted the message before the connection failed. */}
 await db.batch([
  db.prepare('UPDATE work_tg_messages SET status=? WHERE bot_id=? AND chat_id=? AND id=?').bind(status,botId,chat,id),
  db.prepare('UPDATE work_tg_threads SET updated_at=MAX(updated_at,?) WHERE bot_id=? AND chat_id=?').bind(at,botId,chat),
 ]);
 if(status==='sent'&&!bridgeKey)await socialLead(db,{channel:'Telegram',chat,name:thread.name,key:id,text,at,botId,outgoing:true,agent:actor.id});
 return {ok:true};
}
