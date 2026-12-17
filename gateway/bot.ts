/** Independent Telegram pilot transport. Does not change Sites authentication. */
export type PilotConfig = {ownerId:string; botUsername:string; crmUrl:string};
export type BotReply = {chat_id:number;text:string;reply_markup?:{inline_keyboard:{text:string;web_app:{url:string}}[][]}};
export function validateConfig(c:PilotConfig){
 if(!/^[1-9]\d{0,15}$/.test(c.ownerId)||!Number.isSafeInteger(Number(c.ownerId)))throw new Error('Invalid owner ID');
 if(c.botUsername!=='example_invalid_bot')throw new Error('Unexpected pilot bot');
 const u=new URL(c.crmUrl);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw new Error('Invalid CRM URL');
 return c;
}
export function planReply(update:unknown,c:PilotConfig):BotReply|null{
 validateConfig(c);const u=update as {update_id?:unknown;message?:{
  from?:{id?:unknown;is_bot?:unknown};chat?:{id?:unknown;type?:unknown};text?:unknown
 }}|null,m=u?.message;
 // No group replies, forwarded identity, business messages or callback-based impersonation.
 if(!Number.isSafeInteger(u?.update_id)||!m||m.chat?.type!=='private'||typeof m.from?.id!=='number'||!Number.isSafeInteger(m.from.id)||m.from?.is_bot||m.chat.id!==m.from.id)return null;
 if(typeof m.text!=='string'||m.text.length>4096)return null;
 const command=m.text.trim().split(/\s/)[0].toLowerCase();
 if(!/^\/(start|crm|help|status|id)(?:@[a-z0-9_]+)?$/.test(command))return null;
 const [verb,target]=command.split('@');if(target&&target!==c.botUsername)return null;
 if(String(m.from.id)!==c.ownerId){
  // No automatic enrollment or forwarding a stranger's message to the owner.
  return {chat_id:m.chat.id,text:verb==='/id'?`Ваш Telegram ID: ${m.from.id}. Доступ к CRM выдаёт руководитель.`:'P1 CONTROL — служебная CRM «Производство №1». Пилот пока доступен только руководителю. Подключение команды ещё не открыто.'};
 }
 if(verb==='/id')return {chat_id:m.chat.id,text:`Ваш Telegram ID: ${m.from.id}. Проверочный доступ руководителя.`};
 if(verb==='/status')return {chat_id:m.chat.id,text:'P1 CONTROL · проверочный режим. Кабинет содержит вымышленные данные и защищён входом через ChatGPT. Сотрудники, реальные заказы и автоматические напоминания ещё не подключены. График: пн–сб, 09:00–18:00 МСК.'};
 return {chat_id:m.chat.id,text:'P1 CONTROL · Производство №1\n\nВаш кабинет CRM: заказы, КП, задачи отделов, финансы и разрешения. Сейчас это закрытый прототип с вымышленными данными. Войдите через свой аккаунт ChatGPT.\n\n/start — открыть кабинет\n/status — этап подключения\n/id — ваш Telegram ID',reply_markup:{inline_keyboard:[[{text:'Открыть CRM · прототип',web_app:{url:c.crmUrl}}]]}};
}
export class TelegramError extends Error {
 code:number; retryAfter:number;
 constructor(code:number,retryAfter=0){super('Telegram API request failed');this.code=code;this.retryAfter=retryAfter;}
}
type BotResults={
 getMe:{id:number;username:string;is_bot:boolean};
 getWebhookInfo:{url:string};
 getUpdates:{update_id:number}[];
 sendMessage:{message_id:number};
 setMyCommands:boolean;setMyDescription:boolean;setMyShortDescription:boolean;setChatMenuButton:boolean;
};
export type BotMethod=keyof BotResults;
export async function botCall<M extends BotMethod>(token:string,method:M,body:unknown,fetcher:typeof fetch=fetch){
 if(!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)||!['getMe','getWebhookInfo','getUpdates','sendMessage','setMyCommands','setMyDescription','setMyShortDescription','setChatMenuButton'].includes(method))throw new Error('Invalid Telegram request');
 let r:Response;
 try{r=await fetcher(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(method==='getUpdates'?40000:15000)});}catch{throw new TelegramError(0);}
 type Envelope={ok:true;result:BotResults[M]}|{ok:false;error_code?:number;parameters?:{retry_after?:number}};
 let d:Envelope;
 try{
  const data:unknown=await r.json();
  if(!data||typeof data!=='object'||!('ok' in data)||typeof data.ok!=='boolean'||(data.ok&&!('result' in data)))throw new Error();
  d=data as Envelope;
 }catch{throw new TelegramError(0);}
 // Never surface upstream error descriptions: they can include request content.
 if(!d.ok)throw new TelegramError(Number(d.error_code)||r.status,Math.min(3600,Math.max(0,Number(d.parameters?.retry_after)||0)));
 if(!r.ok)throw new TelegramError(r.status);
 return d.result;
}
