import {crmStore,type CrmStore,type CardMessage} from './crm-store.ts';
import {digest,parseBody} from './api.ts';
import {Denied,getOrder,type Actor} from './model.ts';
import {inquiryProjection,type InquiryState} from './inquiries.ts';
import {corporateMailSettings,sendCorporateMail,type CorporateMailRuntime} from './corporate-mail.ts';
import type {BillParty} from './billing-shared.ts';
import {chatBotId,telegramChat} from './work-telegram-chat.ts';
import type {WorkflowFields} from './workflow-shared.ts';

type Context={db:D1Database;state:InquiryState;actor:Actor;staff:Actor[];token?:string;staffBotId:string;bridgeKey?:string;mail?:CorporateMailRuntime;party:BillParty;companyRevision:number;readOnly:boolean;crm?:CrmStore};
type Channel='email'|'telegram'|'avito'|'max'|'note';
type Message={id:string;channel:string;text:string;at:number;direction:'in'|'out'|'note';status:string;sender:string};
const address=(v:string)=>/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i.test(v)&&v.length<=180;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function clientConversation(req:Request,kind:string,id:string,c:Context){
 const {db,state,actor}=c;
 if(!['director','manager'].includes(actor.role)||!['inquiry','order'].includes(kind))throw new Denied();
 const visible=inquiryProjection(state,actor);
 const order=kind==='order'?getOrder(state,actor,id) as ReturnType<typeof getOrder>&WorkflowFields:undefined;
 const linked=kind==="order"?visible.filter(i=>i.orderId===id):[];
 if(linked.length>1)throw new Denied(409,"Найдено несколько связанных обращений");
 const lead=kind==='inquiry'?visible.find(i=>i.id===id):linked[0];
 if(!order&&!lead)throw new Denied(404,'Карточка недоступна');
 // Keep the conversation attached to the original lead after conversion.
 const key=lead?'inquiry:'+lead.id:'order:'+id;
 const storePath='/cards/'+(lead?'inquiry':'order')+'/'+encodeURIComponent(lead?.id??id);
 const revision=lead?.revision??order?.revision;
 const emailEvent=[...(lead?.history||[])].reverse().find(e=>e.mail&&address(e.mail.from));
 const email=emailEvent?.mail?.from||(order?.email&&address(order.email)?order.email:'');
 const subject=(emailEvent?.mail?.topic||order?.title||lead?.subject||'Запрос').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,170);
 const mailReady=!c.crm&&!!email&&(await corporateMailSettings(db,c.mail)).connected;
 const botId=c.bridgeKey?'secretary-sales':chatBotId(c.token,c.staffBotId);
 let chat='';
 if(!c.crm&&botId&&lead){
  // Only an exact persisted lead/thread association is accepted. Never match by customer name or phone.
  const raw=state.inquiries?.find(i=>i.id===lead.id);
  const threads=await db.prepare('SELECT chat_id,assignee FROM work_tg_threads WHERE bot_id=? AND (?=1 OR assignee=?)').bind(botId,Number(actor.role==='director'),actor.id).all<{chat_id:string;assignee:string|null}>().catch(()=>({results:[]}));
  for(const thread of threads.results){
   if(c.bridgeKey?thread.chat_id===lead.id:raw?.creationKey===await digest(JSON.stringify(['Telegram',botId,thread.chat_id]))){chat=thread.chat_id;break}
  }
 }
 const channels=[{id:'email',label:'Почта',target:email,enabled:mailReady,reason:email?'Почтовый ящик не подключён':'Нет адреса клиента'}, {id:'telegram',label:'Telegram',target:chat?'Связанный диалог':'',enabled:!!chat&&!c.bridgeKey,reason:c.bridgeKey?'Для отправки через мост Telegram необходимо настроить его адрес':'Диалог Telegram не связан с карточкой'}, {id:'avito',label:'Авито',target:'',enabled:false,reason:'Требуется подключение Avito Messenger API'}, {id:'max',label:'MAX',target:'',enabled:false,reason:'Требуется подключение MAX'}, {id:'note',label:'Заметка',target:'Внутренняя запись · клиент её не получит',enabled:!c.readOnly,reason:'Режим просмотра'}];
 if(!c.crm)await db.prepare('CREATE TABLE IF NOT EXISTS work_client_messages (id TEXT PRIMARY KEY, conversation TEXT NOT NULL, channel TEXT NOT NULL, actor TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, target TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL)').run();
 if(req.method==='POST'){
  if(c.readOnly)throw new Denied(403,'Режим просмотра');
  const b=await parseBody(req,18000),channel=b.channel as Channel;
  if(Object.keys(b).some(k=>!['id','channel','text'].includes(k))||typeof b.id!=='string'||!uuid.test(b.id)||typeof b.text!=='string'||!b.text.trim()||b.text.length>4000)throw new Denied(400,'Проверьте текст сообщения');
  const chosen=channels.find(x=>x.id===channel);if(!chosen?.enabled)throw new Denied(409,chosen?.reason||'Канал недоступен');
  if(channel==='note'){
   const text=b.text.trim();
   if(c.crm)return crmStore(c.crm,storePath+'/notes','POST',{id:b.id,actor:actor.id,sender:actor.name,text,revision});
   await db.prepare("INSERT OR IGNORE INTO work_client_messages VALUES(?,?,?,?,?,?,?,?, 'saved')").bind(b.id,key,channel,actor.id,actor.name,text,'',Date.now()).run();
   const saved=await db.prepare('SELECT conversation,channel,actor,body FROM work_client_messages WHERE id=?').bind(b.id).first<{conversation:string;channel:string;actor:string;body:string}>();
   if(!saved||saved.conversation!==key||saved.channel!==channel||saved.actor!==actor.id||saved.body!==text)throw new Denied(409,'Номер сообщения уже используется');
   return {status:'saved'};
  }
  if(channel==='telegram'){
   const send=new Request(req.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat,id:'out:'+b.id,text:b.text})});
   return telegramChat(send,'telegram-chat-send',db,actor,c.staff,false,c.token,c.staffBotId,c.bridgeKey,c.readOnly);
  }
  if(channel!=='email')throw new Denied(409,'Канал не подключён');
  const text=b.text.trim();
  const prior=await db.prepare('SELECT conversation,channel,actor,body,target,status,at FROM work_client_messages WHERE id=?').bind(b.id).first<{conversation:string;channel:string;actor:string;body:string;target:string;status:string;at:number}>();
  if(prior){if(prior.conversation!==key||prior.actor!==actor.id||prior.channel!==channel||prior.body!==text||prior.target!==email)throw new Denied(409,'Номер сообщения уже используется');return {status:prior.status==='sending'&&Date.now()-prior.at>60000?'unknown':prior.status};}
  const claim=await db.prepare("INSERT OR IGNORE INTO work_client_messages VALUES(?,?,?,?,?,?,?,?, 'sending')").bind(b.id,key,channel,actor.id,actor.name,text,email,Date.now()).run();
  if(!claim.meta.changes)return {status:'sending'};
  const form=new FormData();for(const [k,v] of Object.entries({id:b.id,to:email,subject:'Re: '+subject,body:text,requisites:'no'}))form.append(k,v);
  try{
   const result=await sendCorporateMail(new Request(req.url,{method:'POST',body:form}),db,actor.id,c.party,c.companyRevision,c.mail);
   await db.prepare('UPDATE work_client_messages SET status=? WHERE id=?').bind(result.status,b.id).run();return result;
  }catch(error){await db.prepare('UPDATE work_client_messages SET status=? WHERE id=?').bind(error instanceof Denied?'failed':'unknown',b.id).run();throw error;}
 }
 if(req.method!=='GET')throw new Denied(405);
 const messages:Message[]=(lead?.history||[]).filter(e=>!chat||!e.social||lead?.source!=='Telegram').map(e=>({id:e.id,channel:e.mail?'email':e.social?(lead?.source==='Telegram'?'telegram':lead?.source==='Авито'?'avito':lead?.source||'other'):'note',text:e.text,at:Date.parse(e.at),direction:e.mail||e.social?'in':'note',status:e.mail||e.social?'received':'saved',sender:e.actorName}));
 const outgoing=c.crm?{results:await crmStore<CardMessage[]>(c.crm,storePath+'/messages?revision='+revision)}:await db.prepare('SELECT id,channel,body,at,status,sender FROM work_client_messages WHERE conversation=? ORDER BY at DESC LIMIT 200').bind(key).all<{id:string;channel:string;body:string;at:number;status:string;sender:string}>();
 messages.push(...outgoing.results.map(e=>({id:e.id,channel:e.channel,text:e.body,at:e.at,direction:e.channel==='note'?'note' as const:'out' as const,status:e.status==='sending'&&Date.now()-e.at>60000?'unknown':e.status,sender:e.sender})));
 if(chat){const u=new URL(req.url);u.searchParams.set('chat',chat);const thread=await telegramChat(new Request(u),'telegram-chat',db,actor,c.staff,false,c.token,c.staffBotId,c.bridgeKey,c.readOnly) as {messages:{id:string;body:string;sender:string;at:number;status:string}[]};messages.push(...thread.messages.map(e=>({id:e.id,channel:'telegram',text:e.body,at:e.at,direction:e.status==='received'?'in' as const:'out' as const,status:e.status,sender:e.sender})));}
 return {channels,messages:messages.sort((a,b)=>a.at-b.at),readOnly:c.readOnly};
}
