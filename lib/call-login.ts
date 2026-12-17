import {Denied} from './model.ts';
import {digest} from './api.ts';
import {smsTables,smsPhone,apiKey,consume,type SmsRuntime} from './sms-login.ts';

type CallChallenge = {
 id:string;
 phone:string;
 member_id:string;
 purpose:string;
 provider_id:string;
 expires:number;
};

async function callTables(db:D1Database){
 await smsTables(db);
 await db.prepare(`CREATE TABLE IF NOT EXISTS work_call_challenges (
  id TEXT PRIMARY KEY, phone TEXT NOT NULL, member_id TEXT NOT NULL,
  purpose TEXT NOT NULL, provider_id TEXT NOT NULL, expires INTEGER NOT NULL
 )`).run();
}

async function providerRequest(runtime:SmsRuntime|undefined,method:'add'|'status',body:URLSearchParams){
 let httpStatus=0;
 let serviceCode:number|null=null;
 let stage='network';
 try{
  const response=await (runtime?.fetch??fetch)('https://sms.ru/callcheck/'+method,{
   method:'POST',body,redirect:'manual',signal:AbortSignal.timeout(15000)
  });
  httpStatus=response.status;stage='http';
  if(!response.ok)throw new Error();
  stage='json';
  const result=await response.json() as Record<string,unknown>;
  serviceCode=Number.isFinite(Number(result.status_code))?Number(result.status_code):null;stage='service';
  if(result.status!=='OK'||serviceCode!==100)throw new Error();
  return result;
 }catch(error){
  const errorName=error instanceof Error?error.name:'unknown';
  console.warn('P1 call provider failure',JSON.stringify({method,httpStatus,serviceCode,stage,errorName}));
  throw new Denied(503,serviceCode?'SMS.RU отклонил запрос. Код сервиса '+serviceCode+'. Сообщите руководителю.':'SMS.RU не подтвердил запрос звонка. Повторите позже или сообщите руководителю.');
 }
}

export async function callStart(db:D1Database,phoneValue:unknown,ip:string,runtime:SmsRuntime|undefined,bindMember=''){
 await callTables(db);
 const phone=smsPhone(phoneValue);
 const key=await apiKey(db,runtime);
 const now=Date.now();
 await consume(db,'call-ip:'+await digest(ip),60,15*60000);
 await consume(db,'call-phone:'+phone,1,60000);
 await db.prepare('DELETE FROM work_call_challenges WHERE expires<=?').bind(now).run();
 await db.prepare('DELETE FROM work_sms_limits WHERE expires<=?').bind(now).run();
 const linked=await db.prepare('SELECT telegram_id FROM work_phone_accounts WHERE phone=?').bind(phone).first<{telegram_id:string}>();
 if(bindMember&&linked&&linked.telegram_id!==bindMember)throw new Denied(409,'Номер уже связан с другим сотрудником');
 const memberId=bindMember||linked?.telegram_id;
 const active=memberId?await db.prepare("SELECT telegram_id FROM work_members WHERE telegram_id=? AND status='active'").bind(memberId).first():null;
 if(!active)throw new Denied(401,'Номер не подключён к действующему аккаунту CRM. Подтвердите его в своём рабочем кабинете.');
 if(bindMember&&await db.prepare('SELECT phone FROM work_phone_accounts WHERE telegram_id=?').bind(bindMember).first())throw new Denied(409,'Номер уже подтверждён');
 await consume(db,'call-day:'+new Date().toISOString().slice(0,10),300,86400000);
 const result=await providerRequest(runtime,'add',new URLSearchParams({api_id:key,phone,ip,json:'1'}));
 const providerId=result.check_id;
 const callPhone=result.call_phone;
 if(typeof providerId!=='string'||!(/^[A-Za-z0-9_-]{1,100}$/).test(providerId)||typeof callPhone!=='string'||!(/^\+?[1-9]\d{6,14}$/).test(callPhone))throw new Denied(503,'SMS.RU вернул некорректные данные звонка');
 const challenge=crypto.randomUUID();
 const expires=now+300000;
 // Each challenge keeps the specific provider check and account. Provider IDs stay server-side.
 await db.prepare('INSERT INTO work_call_challenges(id,phone,member_id,purpose,provider_id,expires) VALUES(?,?,?,?,?,?)')
  .bind(challenge,phone,memberId,bindMember?'bind':'login',providerId,expires).run();
 return {challenge,callPhone:callPhone.startsWith('+')?callPhone:'+'+callPhone,expires};
}

export async function callFinish(db:D1Database,body:Record<string,unknown>,runtime:SmsRuntime|undefined,bindMember=''){
 await callTables(db);
 if(typeof body.challenge!=='string'||!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i).test(body.challenge))throw new Denied(401,'Начните подтверждение номера заново');
 const row=await db.prepare('SELECT * FROM work_call_challenges WHERE id=? AND expires>?').bind(body.challenge,Date.now()).first<CallChallenge>();
 if(!row||row.purpose!==(bindMember?'bind':'login')||bindMember&&row.member_id!==bindMember)throw new Denied(401,'Подтверждение истекло или уже использовано');
 const member=await db.prepare("SELECT * FROM work_members WHERE telegram_id=? AND status='active'").bind(row.member_id).first<{telegram_id:string;name:string;username:string;role:string;status:string;joined_at:number;requested_role?:string|null}>();
 if(!member)throw new Denied(403,'Доступ отозван руководителем');
 await consume(db,'call-poll:'+row.id,180,300000);
 const result=await providerRequest(runtime,'status',new URLSearchParams({api_id:await apiKey(db,runtime),check_id:row.provider_id,json:'1'}));
 const status=Number(result.check_status);
 if(status===400)return {pending:true};
 if(status!==401){
  await db.prepare('DELETE FROM work_call_challenges WHERE id=?').bind(row.id).run();
  throw new Denied(401,'Звонок не подтверждён. Начните вход заново.');
 }
 // Consume once even when two tabs observe the same provider confirmation concurrently.
 const consumed=await db.prepare('DELETE FROM work_call_challenges WHERE id=? AND expires>? RETURNING id').bind(row.id,Date.now()).first();
 if(!consumed)throw new Denied(401,'Подтверждение уже использовано');
 if(bindMember){
  try{await db.prepare("INSERT INTO work_phone_accounts(phone,telegram_id) SELECT ?,telegram_id FROM work_members WHERE telegram_id=? AND status='active'").bind(row.phone,bindMember).run()}
  catch{throw new Denied(409,'Номер уже подключён. Обновите данные.')}
  const linked=await db.prepare('SELECT phone FROM work_phone_accounts WHERE telegram_id=? AND phone=?').bind(bindMember,row.phone).first();
  if(!linked)throw new Denied(403,'Доступ отозван');
  return {linked:true};
 }
 const token=crypto.randomUUID()+crypto.randomUUID();
 const saved=await db.prepare("INSERT INTO work_sessions(token_hash,telegram_id,expires) SELECT ?,m.telegram_id,? FROM work_members m JOIN work_phone_accounts p ON p.telegram_id=m.telegram_id WHERE m.telegram_id=? AND p.phone=? AND m.status='active'")
  .bind(await digest(token),Date.now()+7*86400000,member.telegram_id,row.phone).run();
 if(saved.meta.changes!==1)throw new Denied(401,'Доступ изменился. Начните вход заново.');
 if(member.role==='accountant'){
  const marked=await db.prepare('INSERT INTO work_accountant_sessions(token_hash,phone) SELECT ?,phone FROM work_accountant_approvals WHERE telegram_id=? AND phone=?').bind(await digest(token),member.telegram_id,row.phone).run();
  if(!marked.meta.changes)throw new Denied(403,'Руководитель должен подтвердить ваш номер и роль бухгалтера');
 }
 return {token,member};
}
