import {Denied} from './model.ts';
import {digest} from './api.ts';
import {equalVerifier} from './password-login.ts';
export type SmsRuntime={encryptionKey:string;fetch?:typeof fetch};
export async function smsTables(db:D1Database){
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS work_accountant_approvals (telegram_id TEXT PRIMARY KEY,phone TEXT NOT NULL UNIQUE)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_accountant_sessions (token_hash TEXT PRIMARY KEY REFERENCES work_sessions(token_hash) ON DELETE CASCADE,phone TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_sms_settings (id TEXT PRIMARY KEY,ciphertext TEXT NOT NULL,iv TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_phone_accounts (phone TEXT PRIMARY KEY,telegram_id TEXT NOT NULL UNIQUE)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_sms_challenges (id TEXT PRIMARY KEY,phone TEXT NOT NULL,member_id TEXT NOT NULL,purpose TEXT NOT NULL,code_hash TEXT NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_sms_limits (id TEXT PRIMARY KEY,n INTEGER NOT NULL,expires INTEGER NOT NULL)')
 ]);
}
export function smsPhone(value:unknown){
 if(typeof value!=='string'||value.length>30)throw new Denied(400,'Укажите мобильный номер');
 let phone=value.replace(/[\s()+-]/g,'');if(/^8\d{10}$/.test(phone))phone='7'+phone.slice(1);
 if(!/^79\d{9}$/.test(phone))throw new Denied(400,'Укажите мобильный номер РФ в формате +7');return phone;
}
async function secretKey(runtime?:SmsRuntime){
 const value=runtime?.encryptionKey;if(!value||!(/^[A-Za-z0-9+/]{43}=$/).test(value))throw new Denied(503,'Защита SMS-подключения не настроена');
 return crypto.subtle.importKey('raw',Uint8Array.from(atob(value),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt','decrypt']);
}
export async function apiKey(db:D1Database,runtime?:SmsRuntime){
 const row=await db.prepare("SELECT ciphertext,iv FROM work_sms_settings WHERE id='smsru'").first<{ciphertext:string;iv:string}>();
 if(!row)throw new Denied(503,'Вход по телефону ещё не подключён руководителем');
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:Uint8Array.from(atob(row.iv),c=>c.charCodeAt(0)),additionalData:new TextEncoder().encode('p1-smsru-v1')},await secretKey(runtime),Uint8Array.from(atob(row.ciphertext),c=>c.charCodeAt(0)));
 return new TextDecoder().decode(bytes);
}
export async function saveSmsSettings(db:D1Database,value:unknown,runtime?:SmsRuntime){
 if(typeof value!=='string'||!(/^[a-f0-9-]{20,100}$/i).test(value))throw new Denied(400,'Проверьте API ID SMS.RU');
 const iv=crypto.getRandomValues(new Uint8Array(12));const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('p1-smsru-v1')},await secretKey(runtime),new TextEncoder().encode(value));
 await db.prepare("INSERT INTO work_sms_settings(id,ciphertext,iv) VALUES('smsru',?,?) ON CONFLICT(id) DO UPDATE SET ciphertext=excluded.ciphertext,iv=excluded.iv").bind(btoa(String.fromCharCode(...new Uint8Array(bytes))),btoa(String.fromCharCode(...iv))).run();return {configured:true};
}
export async function consume(db:D1Database,id:string,max:number,period:number){
 const now=Date.now();const row=await db.prepare('INSERT INTO work_sms_limits(id,n,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET n=CASE WHEN expires<=? THEN 1 ELSE n+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING n').bind(id,now+period,now,now).first<{n:number}>();
 if(!row||row.n>max)throw new Denied(429,'Слишком много попыток входа. Попробуйте позже.');
}

type SmsChallenge = {id:string;phone:string;member_id:string;purpose:string;code_hash:string};
const smsLifetime=5*60_000;
const smsSessionSeconds=7*86400;

async function smsCodeHash(runtime:SmsRuntime|undefined,id:string,code:string){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(runtime?.encryptionKey||''),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(id+':'+code));
 return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

export async function startSms(db:D1Database,value:unknown,ip:string,runtime:SmsRuntime|undefined,bindMember=''){
 await smsTables(db);
 const phone=smsPhone(value),now=Date.now();
 await consume(db,'sms-ip:'+await digest(ip),20,15*60_000);
 const linked=await db.prepare('SELECT telegram_id FROM work_phone_accounts WHERE phone=?').bind(phone).first<{telegram_id:string}>();
 const memberId=bindMember||linked?.telegram_id;
 if(!memberId||!await db.prepare("SELECT 1 FROM work_members WHERE telegram_id=? AND status='active'").bind(memberId).first())throw new Denied(401,'Номер должен быть подтверждён в одобренном кабинете CRM');
 if(bindMember&&(linked||await db.prepare('SELECT 1 FROM work_phone_accounts WHERE telegram_id=?').bind(bindMember).first()))throw new Denied(409,'Номер или аккаунт уже привязан');
 const key=await apiKey(db,runtime);
 await consume(db,'sms-minute:'+phone,1,60_000);
 await consume(db,'sms-day:'+phone,5,86400_000);
 await consume(db,'sms-global',100,86400_000);
 const id=crypto.randomUUID();
 const random=crypto.getRandomValues(new Uint32Array(1));
 while(random[0]>=4294000000)crypto.getRandomValues(random);
 const code=String(random[0]%1000000).padStart(6,'0');
 const expires=now+smsLifetime;
 await db.batch([
  db.prepare('DELETE FROM work_sms_challenges WHERE expires<=? OR phone=? AND purpose=?').bind(now,phone,bindMember?'bind':'login'),
  db.prepare('INSERT INTO work_sms_challenges(id,phone,member_id,purpose,code_hash,expires) VALUES(?,?,?,?,?,?)').bind(id,phone,memberId,bindMember?'bind':'login',await smsCodeHash(runtime,id,code),expires)
 ]);
 try{
  const response=await (runtime?.fetch??fetch)('https://sms.ru/sms/send',{method:'POST',body:new URLSearchParams({api_id:key,to:phone,msg:'P1 CONTROL: код '+code+'. Никому его не сообщайте.',json:'1'}),redirect:'manual',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error();
  const result=await response.json() as {status_code?:number;sms?:Record<string,{status_code?:number}>};
  if(result.status_code!==100||result.sms?.[phone]?.status_code!==100)throw new Error();
 }catch{
  await db.prepare('DELETE FROM work_sms_challenges WHERE id=?').bind(id).run();
  throw new Denied(503,'Сервис не принял СМС. Повторите позже или сообщите руководителю.');
 }
 return {challenge:id,expires};
}

export async function finishSms(db:D1Database,id:unknown,code:unknown,runtime:SmsRuntime|undefined,bindMember=''){
 if(typeof id!=='string'||!(/^[a-f0-9-]{36}$/.test(id))||typeof code!=='string'||!(/^\d{6}$/.test(code)))throw new Denied(400,'Введите шесть цифр из СМС');
 await smsTables(db);
 const scope=bindMember?'bind':'login',now=Date.now();
 const challenge=await db.prepare("UPDATE work_sms_challenges SET attempts=attempts+1 WHERE id=? AND purpose=? AND (?='' OR member_id=?) AND expires>? AND attempts<5 RETURNING id,phone,member_id,purpose,code_hash").bind(id,scope,bindMember,bindMember,now).first<SmsChallenge>();
 if(!challenge||!equalVerifier(challenge.code_hash,await smsCodeHash(runtime,id,code)))throw new Denied(401,'Код неверен или истёк. При необходимости запросите новый.');
 if(!await db.prepare('DELETE FROM work_sms_challenges WHERE id=? AND expires>? RETURNING id').bind(id,Date.now()).first())throw new Denied(401,'Запросите новый код');
 if(bindMember){
  const linked=await db.prepare("INSERT OR IGNORE INTO work_phone_accounts(phone,telegram_id) SELECT ?,telegram_id FROM work_members WHERE telegram_id=? AND status='active'").bind(challenge.phone,bindMember).run();
  if(linked.meta.changes!==1)throw new Denied(409,'Номер уже привязан или доступ изменился');
  return {linked:true} as const;
 }
 const token=crypto.randomUUID()+crypto.randomUUID();
 const saved=await db.prepare("INSERT INTO work_sessions(token_hash,telegram_id,expires) SELECT ?,m.telegram_id,? FROM work_members m JOIN work_phone_accounts p ON p.telegram_id=m.telegram_id WHERE m.telegram_id=? AND p.phone=? AND m.status='active'").bind(await digest(token),now+smsSessionSeconds*1000,challenge.member_id,challenge.phone).run();
 if(saved.meta.changes!==1)throw new Denied(401,'Доступ изменился. Начните вход заново.');
 return {token,memberId:challenge.member_id,maxAge:smsSessionSeconds} as const;
}
