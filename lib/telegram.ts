/** Portable Telegram transport contract. Not wired to the hosted demo's authentication.
 * Production adapter must use approved staff membership and a durable replay store. */
export type StaffMembership={telegramId:string;subjectId:string;organizationId:string;active:boolean};
export async function verifyTelegramInitData(raw:string,botToken:string,nowSeconds=Math.floor(Date.now()/1000)){
 if(!raw||raw.length>8192||!botToken)throw new Error('Invalid Telegram identity');
 const params=new URLSearchParams(raw);const keys=[...params.keys()];if(new Set(keys).size!==keys.length)throw new Error('Duplicate fields');
 const hash=params.get('hash');if(!hash||!/^[0-9a-f]{64}$/i.test(hash))throw new Error('Missing signature');
 const authDate=Number(params.get('auth_date'));if(!Number.isSafeInteger(authDate)||authDate>nowSeconds+30||nowSeconds-authDate>300)throw new Error('Expired identity');
 params.delete('hash');const data=[...params.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>`${k}=${v}`).join('\n');
 const enc=new TextEncoder();const master=await crypto.subtle.importKey('raw',enc.encode('WebAppData'),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const secret=await crypto.subtle.sign('HMAC',master,enc.encode(botToken));const key=await crypto.subtle.importKey('raw',secret,{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const sig=new Uint8Array(hash.match(/../g)!.map(x=>parseInt(x,16)));
 if(!await crypto.subtle.verify('HMAC',key,sig,enc.encode(data)))throw new Error('Invalid signature');
 let user;try{user=JSON.parse(params.get('user')||'null');}catch{throw new Error('Invalid user');}
 if(!user||!Number.isSafeInteger(user.id)||user.id<=0||user.is_bot===true)throw new Error('Invalid user');
 return {telegramId:String(user.id),authDate,replayKey:hash.toLowerCase()};
}
export async function authorizeTelegram(raw:string,botToken:string,lookup:(id:string)=>Promise<StaffMembership|null>,consumeOnce:(key:string,expires:number)=>Promise<boolean>,nowSeconds=Math.floor(Date.now()/1000)){
 const verified=await verifyTelegramInitData(raw,botToken,nowSeconds);const member=await lookup(verified.telegramId);
 if(!member?.active||member.telegramId!==verified.telegramId)throw new Error('Staff access denied');
 if(!await consumeOnce(verified.replayKey,verified.authDate+300))throw new Error('Identity already used');
 // Role and permissions are loaded by subjectId from the server on every subsequent request.
 return {subjectId:member.subjectId,organizationId:member.organizationId};
}
export function makeTelegramTaskButton(origin:string,orderId:string){const url=new URL(origin);if(url.protocol!=='https:')throw new Error('HTTPS required');url.pathname='/';url.search='';url.hash='';url.searchParams.set('order',orderId);return {text:'Открыть задание',web_app:{url:url.toString()}};}

// Telegram's published production key. It is public verification material, not
// the bot token. The HTTP adapter always uses this key, never a client key.
export const TELEGRAM_PUBLIC_KEY='e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
export class TelegramIdentityError extends Error {code:string;constructor(code:string){super(code);this.code=code;}}
export async function verifyTelegramPublicData(raw:string,botId:string,nowSeconds=Math.floor(Date.now()/1000),publicKey=TELEGRAM_PUBLIC_KEY,maxAgeSeconds=300){
 if(!raw)throw new TelegramIdentityError('missing_data');
 if(raw.length>16384||!/^\d{5,16}$/.test(botId)||!/^[0-9a-f]{64}$/.test(publicKey))throw new TelegramIdentityError('invalid_data');
 const params=new URLSearchParams(raw),keys=[...params.keys()];if(new Set(keys).size!==keys.length)throw new TelegramIdentityError('duplicate_fields');
 const authDate=Number(params.get('auth_date'));if(!params.has('auth_date')||!Number.isSafeInteger(authDate)||authDate<=0)throw new TelegramIdentityError('invalid_date');
 if(authDate>nowSeconds+30)throw new TelegramIdentityError('future_date');
 if(nowSeconds-authDate>maxAgeSeconds)throw new TelegramIdentityError('expired');
 const signature=params.get('signature')||'';if(!/^[A-Za-z0-9_-]{86}(==)?$/.test(signature))throw new TelegramIdentityError('missing_signature');
 params.delete('signature');params.delete('hash');
 const text=botId+':WebAppData\n'+[...params.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>`${k}=${v}`).join('\n');
 const bytes=Uint8Array.from(atob(signature.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-signature.length%4)%4)),c=>c.charCodeAt(0));
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(publicKey.match(/../g)!,x=>parseInt(x,16)),{name:'Ed25519'},false,['verify']);
 if(!await crypto.subtle.verify('Ed25519',key,bytes,new TextEncoder().encode(text)))throw new TelegramIdentityError('invalid_signature');
 let user;try{user=JSON.parse(params.get('user')||'null');}catch{throw new TelegramIdentityError('invalid_user');}
 if(!user||!Number.isSafeInteger(user.id)||user.id<=0||user.is_bot===true||typeof user.first_name!=='string')throw new TelegramIdentityError('invalid_user');
 return {telegramId:String(user.id),name:[user.first_name,user.last_name].filter(x=>typeof x==='string').join(' ').slice(0,120),username:typeof user.username==='string'?user.username.slice(0,64):'',authDate,replayKey:signature.replace(/=/g,'')};
}
