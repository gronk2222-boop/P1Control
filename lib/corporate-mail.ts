import type {MailImportConsumer} from './mail-inbox.ts';
import {parseBody} from './api.ts';
import {companyRequisitesText,corporateSender,type CorporateMailResult} from './corporate-mail-shared.ts';
import {SmtpFailure,type SmtpTransport} from './corporate-smtp.ts';
import type {BillParty} from './billing-shared.ts';
import {boundedForm} from './installer-files.ts';
import {Denied} from './model.ts';

export type CorporateMailRuntime={encryptionKey:string;transport:SmtpTransport;sender?:string;inbox?:(password:string,verifyOnly?:boolean,consumer?:MailImportConsumer)=>Promise<{from:string;subject:string;date:string}[]>};
type Credential={ciphertext:string;iv:string};
type Delivery={actor_id:string;status:CorporateMailResult['status'];created_at:number};
const encoder=new TextEncoder();
const sender=(runtime?:CorporateMailRuntime)=>runtime?.sender??corporateSender;
const context=(runtime?:CorporateMailRuntime)=>encoder.encode('p1-corporate-smtp-v1:'+sender(runtime));
const decode=(value:string)=>Uint8Array.from(atob(value),character=>character.charCodeAt(0));
const encode=(value:Uint8Array)=>btoa(String.fromCharCode(...value));
const validId=(value:string)=>/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const readDelivery=(db:D1Database,id:string)=>db.prepare('SELECT actor_id,status,created_at FROM work_corporate_mail_sent WHERE id=?').bind(id).first<Delivery>();
const configuredKey=(runtime?:CorporateMailRuntime)=>!!runtime&&/^[A-Za-z0-9+/]{43}=$/.test(runtime.encryptionKey);

async function tables(db:D1Database){
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS work_corporate_mail_settings (sender TEXT PRIMARY KEY, ciphertext TEXT NOT NULL, iv TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_catalog_letters (id TEXT PRIMARY KEY,recipient TEXT,subject TEXT,body TEXT,filename TEXT)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_order_supplier_mail (id TEXT PRIMARY KEY,order_id TEXT NOT NULL,category TEXT NOT NULL,recipient TEXT NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS work_corporate_mail_sent (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL)'),
 ]);
}
const credential=(db:D1Database,runtime?:CorporateMailRuntime)=>db.prepare('SELECT ciphertext,iv FROM work_corporate_mail_settings WHERE sender=?').bind(sender(runtime)).first<Credential>();
async function key(runtime?:CorporateMailRuntime){
 if(!runtime||!configuredKey(runtime))throw new Denied(503,'Защищённое хранилище почты недоступно.');
 return crypto.subtle.importKey('raw',decode(runtime.encryptionKey),'AES-GCM',false,['encrypt','decrypt']);
}

export async function corporateMailSettings(db:D1Database,runtime?:CorporateMailRuntime){
 await tables(db);
 const canConnect=configuredKey(runtime);
 return {sender:sender(runtime),connected:canConnect&&!!await credential(db,runtime),canConnect};
}

export async function connectCorporateMail(req:Request,db:D1Database,runtime?:CorporateMailRuntime){
 const input=await parseBody(req,1024);
 const password=typeof input.password==='string'?input.password.trim():'';
 if(Object.keys(input).length!==1||!password||password.length>200||/[\x00-\x1f\x7f]/.test(password))throw new Denied(400,'Введите пароль приложения Mail.');
 if(!runtime)throw new Denied(503,'Почтовое подключение недоступно.');
 const secretKey=await key(runtime);
 try{await runtime.transport(password);if(runtime.inbox)await runtime.inbox(password,true);}
 catch(error){
  if(runtime.sender?.endsWith('@gmail.com'))throw new Denied(error instanceof SmtpFailure&&error.kind==='credentials'?400:503,'Google не подтвердил подключение. Проверьте пароль приложения Gmail и повторите попытку.');
  if(error instanceof SmtpFailure&&error.kind==='credentials')throw new Denied(400,'Mail отклонила данные входа. Скопируйте пароль для внешнего приложения из настроек '+sender(runtime)+(runtime.inbox?' с доступом к чтению и отправке писем.':' с разрешением «Только отправка писем в Почте».'));
  if(error instanceof SmtpFailure&&error.kind==='rejected')throw new Denied(502,'Почтовый сервер Mail отклонил подключение. Попробуйте позже.');
  throw new Denied(503,'Не удалось связаться с почтой Mail. Проверьте доступ для почтовых программ и повторите попытку.');
 }
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(runtime)},secretKey,encoder.encode(password));
 await tables(db);
 await db.prepare('INSERT INTO work_corporate_mail_settings (sender,ciphertext,iv) VALUES (?,?,?) ON CONFLICT(sender) DO UPDATE SET ciphertext=excluded.ciphertext,iv=excluded.iv')
  .bind(sender(runtime),encode(new Uint8Array(ciphertext)),encode(iv)).run();
 return {sender:sender(runtime),connected:true,canConnect:true};
}

function lastStatus(row:Delivery):CorporateMailResult{
 return {status:row.status==='sending'&&row.created_at<Date.now()-60000?'unknown':row.status};
}

export async function corporateMailStatus(db:D1Database,actorId:string,id:string){
 if(!validId(id))throw new Denied(404,'Отправка не найдена.');
 await tables(db);
 const row=await readDelivery(db,id);
 if(!row||row.actor_id!==actorId)throw new Denied(404,'Отправка не найдена.');
 return lastStatus(row);
}

export async function sendCorporateMail(req:Request,db:D1Database,actorId:string,party:BillParty,companyRevision:number,runtime?:CorporateMailRuntime,orderRequest?:{id:string;category:string}):Promise<CorporateMailResult>{
 const form=await boundedForm(req);
 const fields=['id','to','subject','body','requisites','revision','file','catalog'];
 if([...form.keys()].some(field=>!fields.includes(field)||form.getAll(field).length!==1))throw new Denied(400,'Проверьте поля письма.');
 const value=(name:string)=>{const field=form.get(name);return typeof field==='string'?field.trim():'';};
 const id=value('id').toLowerCase(),to=value('to'),subject=value('subject'),inputBody=value('body'),include=value('requisites');
 if(!validId(id))throw new Denied(400,'Обновите форму письма.');
 if(to.length>180||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i.test(to))throw new Denied(400,'Укажите один адрес электронной почты.');
 if(!subject||subject.length>180||/[\x00-\x1f\x7f]/.test(subject))throw new Denied(400,'Укажите тему письма.');
 if(inputBody.length>12000||include&&!['yes','no'].includes(include))throw new Denied(400,'Проверьте текст письма.');
 const body=[inputBody,include==='yes'?companyRequisitesText(party):''].filter(Boolean).join('\n\n');
 if(!body)throw new Denied(400,'Напишите сообщение или добавьте реквизиты.');
 const file=form.get('file');
 if(typeof file==='string'||file&&(!file.size||file.size>10*1024*1024))throw new Denied(400,'Выберите файл размером до 10 МБ.');
 await tables(db);
 const lookup=()=>readDelivery(db,id);
 function existing(row:Delivery){
  if(row.actor_id!==actorId)throw new Denied(409,'Обновите форму письма.');
  return lastStatus(row);
 }
 const prior=await lookup();
 if(prior)return existing(prior);
 if(include==='yes'&&value('revision')!==String(companyRevision))throw new Denied(409,'Реквизиты изменились. Откройте раздел заново и проверьте данные.');
 const saved=await credential(db,runtime);
 if(!runtime||!saved)throw new Denied(400,'Руководитель ещё не подключил почту Mail.');
 const secretKey=await key(runtime);
 let password:string;
 try{password=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(saved.iv),additionalData:context(runtime)},secretKey,decode(saved.ciphertext)));}
 catch{throw new Denied(503,'Почту нужно заново подключить в кабинете руководителя.');}
 const attachment=file?{
  name:Array.from(file.name.replace(/[\x00-\x1f\x7f/\\]/g,'_')).slice(0,120).join('')||'attachment',
  bytes:new Uint8Array(await file.arrayBuffer()),
 }:undefined;
 const now=Date.now();
 const insert=db.prepare("INSERT OR IGNORE INTO work_corporate_mail_sent (id,actor_id,status,created_at) VALUES (?,?,'sending',?)").bind(id,actorId,now);
 const inserted=orderRequest?(await db.batch([insert,db.prepare('INSERT OR IGNORE INTO work_order_supplier_mail (id,order_id,category,recipient) SELECT ?,?,?,? WHERE changes()=1').bind(id,orderRequest.id,orderRequest.category,to)]))[0]:value('catalog')==='yes'?(await db.batch([insert,db.prepare('INSERT OR IGNORE INTO work_catalog_letters(id,recipient,subject,body,filename) SELECT ?,?,?,?,? WHERE changes()=1').bind(id,to.toLowerCase(),subject,body,attachment?.name??'')]))[0]:await insert.run();
 if(!inserted.meta.changes){
  const previous=await lookup();
  if(previous)return existing(previous);
  throw new Denied(503,'Не удалось проверить состояние письма.');
 }
 let status:CorporateMailResult['status']='unknown';
 try{await runtime.transport(password,{id,to,subject,body,attachment});status='sent';}
 catch(error){if(error instanceof SmtpFailure&&error.kind!=='unknown')status='failed';}
 try{await db.prepare('UPDATE work_corporate_mail_sent SET status=? WHERE id=?').bind(status,id).run();}
 catch{if(status!=='sent')return {status:'unknown'};}
 return {status};
}

export async function incomingMail(db:D1Database,runtime?:CorporateMailRuntime,consumer?:MailImportConsumer){
 await tables(db);
 const saved=await credential(db,runtime);
 if(!runtime?.inbox||!saved)throw new Denied(409,'Подключите почтовый ящик.');
 const password=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(saved.iv),additionalData:context(runtime)},await key(runtime),decode(saved.ciphertext)));
 try{return await runtime.inbox(password,false,consumer)}catch{throw new Denied(502,'Не удалось получить входящие от Mail.')}
}

export async function supplierRequestHistory(db:D1Database){
 await tables(db);
 return (await db.prepare('SELECT o.order_id,o.category,o.recipient,m.status,m.created_at FROM work_order_supplier_mail o JOIN work_corporate_mail_sent m ON m.id=o.id ORDER BY m.created_at DESC').all<{order_id:string;category:string;recipient:string;status:string;created_at:number}>()).results;
}

export async function catalogLetters(db:D1Database,actor:string,email:string){
 await tables(db);
 return (await db.prepare('SELECT l.subject,l.body,l.filename,m.status,m.created_at FROM work_catalog_letters l JOIN work_corporate_mail_sent m ON m.id=l.id WHERE m.actor_id=? AND l.recipient=? ORDER BY m.created_at DESC').bind(actor,email.toLowerCase()).all()).results;
}
