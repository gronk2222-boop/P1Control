import PostalMime from 'postal-mime';
import {digest} from './api.ts';
import {incomingMail,type CorporateMailRuntime} from './corporate-mail.ts';
import type {InstallerFileRuntime} from './installer-files.ts';
import type {InquiryState} from './inquiries.ts';
import {Denied} from './model.ts';

const secret=(files:InstallerFileRuntime)=>crypto.subtle.importKey('raw',Uint8Array.from(atob(files.encryptionKey),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt','decrypt']);
const enc=new TextEncoder();
const filename=(v:string)=>v.replace(/[\x00-\x1f/\\\u202e]/g,'_').slice(0,180);
export async function importSalesMail(db:D1Database,mail:CorporateMailRuntime,files:InstallerFileRuntime){
 const bucket=files.bucket;
 if(!bucket)throw new Denied(503);
 const key=await secret(files);
 await db.prepare('CREATE TABLE IF NOT EXISTS work_sales_inbox(uid TEXT PRIMARY KEY)').run();
 const seen=new Set((await db.prepare('SELECT uid FROM work_sales_inbox').all<{uid:string}>()).results.map(r=>r.uid));
 const mark=async(uid:string)=>{await db.prepare('INSERT OR IGNORE INTO work_sales_inbox VALUES(?)').bind(uid).run()};
 let oversized=0,created=0,continued=0,attachments=0,ignored=0;
 await incomingMail(db,mail,{
  processed:async uid=>seen.has(uid),
  accepts:h=>!(Date.parse(h.match(/^Date:\s*(.*)$/im)?.[1]||'')<Date.parse('2026-12-13T00:00:00+03:00'))&&!/^List-Unsubscribe:|^Auto-Submitted:\s*auto-|^Precedence:\s*(bulk|list)/im.test(h),
  skip:mark,
  oversize:async uid=>{oversized++;await mark(uid)},
  async receive(uid,raw){
   const msg=await PostalMime.parse(raw);
   const from=msg.from?.address?.toLowerCase()||'';
   const subject=(msg.subject||'').trim();
   const body=(msg.text||msg.html?.replace(/<[^>]*>/g,' ')||'').trim();
   const skip=async()=>{ignored++;await mark(uid)};
   if(!from.includes('@')||/^(sender@example.invalid$|partner@example.invalid$|no-?reply@|mailer-daemon@)/i.test(from))return skip();
   const row=await db.prepare("SELECT payload,version FROM work_records WHERE id='p1'").first<{payload:string;version:number}>();
   if(!row)throw new Denied(503);
   const state:InquiryState=JSON.parse(row.payload);
   const items=state.inquiries??=[];
   const identity=await digest(from+'\n'+(msg.messageId||uid));
   if(items.some(i=>i.history.some(e=>e.mail?.hash===identity)))return mark(uid);
   const refs=[msg.inReplyTo,...(msg.references||'').split(/\s+/)].filter(Boolean);
   const topic=subject.replace(/^(?:(?:re|fw|fwd|ответ|пересылка):\s*)+/i,'').trim().toLowerCase();
   let item=items.find(i=>i.history.some(e=>e.mail?.from===from&&e.mail.mid&&refs.includes(e.mail.mid)));
   if(!item&&topic) item=items.find(i=>i.history.some(e=>e.mail?.from===from&&e.mail.topic===topic&&(!msg.messageId||!!refs.length||topic!==subject.toLowerCase()||/threads/i.test(topic))));
   const at=msg.date&&Number.isFinite(Date.parse(msg.date))?new Date(msg.date).toISOString():new Date().toISOString();
   if(!item){
    if(Date.parse(at)<Date.parse('2026-12-13T00:00:00+03:00'))return skip();
    const sample=subject+' '+body.slice(0,1800)+' '+msg.attachments.map(a=>a.filename).join(' ');
    if(!/threads|на расч[её]т|прошу (?:вас )?(?:рассчитать|подготовить кп)|заявка на (?:остекление|окна|двери)|запрос (?:на )?(?:кп|коммерческого предложения)/i.test(subject)&&
     !(/остекл|окн[аоуы]|витраж|портал|стеклопак|фасад|двер|зенитн|зимн.{1,6}сад|алюмини|спк/i.test(sample)&&/рассчит|посчит|расч[её]т|заявк|цен[ауые]|стоимост|нужн|хотим|прошу|запрос|заказ|проект|предложени[ея] по/i.test(sample)))return skip();
    if(items.length>=2000)throw new Denied(409);
    const id=crypto.randomUUID();
    item={id,client:from.slice(0,160),phone:'',source:/threads/i.test(subject)?'Threads · Почта':'Почта',subject:(subject||body||'Запрос расчёта').slice(0,500),status:'Новое',callback:'',managerId:'',createdBy:'sales-mail',createdAt:at,updatedAt:at,revision:0,creationKey:identity,history:[]};
    items.push(item);created++;
   }else continued++;
   if(item.history.length>=200)throw new Denied(409);
   const id=crypto.randomUUID(),iv=crypto.getRandomValues(new Uint8Array(12));
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(id)},key,new Uint8Array(raw));
   await bucket.put('sales-mail/'+id,await new Blob([iv,cipher]).arrayBuffer(),{httpMetadata:{contentType:'application/octet-stream'}});
   const names=msg.attachments.map((a,n)=>filename(a.filename||'file-'+(n+1)));
   attachments+=names.length;
   item.history.push({id,actorId:'sales-mail',actorName:from,at,text:(subject+'\n'+body).slice(0,3000),mail:{from,mid:msg.messageId||'',topic,hash:identity,names}});
   item.revision++;item.updatedAt=new Date().toISOString();
   const saved=await db.prepare("UPDATE work_records SET payload=?,version=version+1 WHERE id='p1' AND version=?").bind(JSON.stringify(state),row.version).run();
   if(!saved.meta.changes){await bucket.delete('sales-mail/'+id);throw new Denied(409)}
   await mark(uid);
  }
 });
 return {created,continued,attachments,ignored,...(oversized?{oversized}:{})};
}

export async function downloadSalesMail(files:InstallerFileRuntime,id:string,part:string){
 const obj=await files.bucket?.get('sales-mail/'+id);
 if(!obj)throw new Denied(404);
 const data=new Uint8Array(await obj.arrayBuffer());
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:enc.encode(id)},await secret(files),data.slice(12));
 let name='letter.eml',bytes=raw;
 if(part!=='original'){
  const a=(await PostalMime.parse(raw)).attachments[Number(part)];
  if(!a||typeof a.content==='string')throw new Denied(404);
  name=filename(a.filename||'attachment');bytes=a.content;
 }
 return new Response(bytes,{headers:{'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(name).replaceAll("'","%27"),'Cache-Control':'private, no-store','Content-Type':'application/octet-stream','X-Content-Type-Options':'nosniff'}});
}

export async function routeSalesMail(db:D1Database){
 const row=await db.prepare("SELECT payload,version FROM work_records WHERE id='p1'").first<{payload:string;version:number}>();
 if(!row)return [];
 const state:InquiryState=JSON.parse(row.payload);
 const all=state.inquiries||[];
 const open=all.filter(i=>(i.createdBy==='sales-mail'||i.createdBy==='social-inbox')&&!i.orderId&&i.status==='Новое');
 if(!open.length)return [];
 const managers=(await db.prepare("SELECT telegram_id FROM work_members WHERE status='active' AND role='manager'").all<{telegram_id:string}>()).results.map(m=>'tg-'+m.telegram_id).sort();
 const load=(id:string)=>all.filter(i=>i.managerId===id&&!i.orderId&&i.status!=='Отказ').length;
 let changed=false;
 for(const i of open){
  if(managers.length&&!managers.includes(i.managerId)&&(!i.managerId||i.autoRouted)){
   delete i.takenBy;delete i.takenAt;i.managerId=managers.reduce((a,b)=>load(a)<=load(b)?a:b);
   i.autoRouted=true;i.revision++;i.updatedAt=new Date().toISOString();changed=true;
  }
 }
 if(changed){
  const saved=await db.prepare("UPDATE work_records SET payload=?,version=version+1 WHERE id='p1' AND version=?").bind(JSON.stringify(state),row.version).run();
  if(!saved.meta.changes)throw new Denied(409);
 }
 return open.map(i=>i.id);
}
