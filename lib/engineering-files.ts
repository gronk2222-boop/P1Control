import {trackedUpdate} from './change-history.ts';
import {expenseKinds,packKinds} from './order-pack.ts';
import {Denied,getOrder,type Actor} from './model.ts';
import {engineeringAccess,engineeringOrder} from './engineering.ts';
import {vidnalFolders,commercialDocument,engineeringKinds,type EngineeringFile,type EngineeringState} from './engineering-shared.ts';
import {boundedForm,type InstallerFileRuntime} from './installer-files.ts';
import {accountingMime} from './accounting-files.ts';
import {responseHeaders} from './api.ts';
type Row={uploaded_by:string;id:string;order_id:string;kind:EngineeringFile['kind'];title:string;version:number;name:string;size:number;mime:string;status:EngineeringFile['status'];created_at:string;released_at:string;revision:number;object_key:string;iv:string};
const decode=(v:string)=>Uint8Array.from(atob(v),c=>c.charCodeAt(0));
async function key(secret:string){if(!/^[A-Za-z0-9+/]{43}=$/.test(secret))throw new Denied(503,'Хранилище инженерных файлов ещё не настроено');return crypto.subtle.importKey('raw',decode(secret),'AES-GCM',false,['encrypt','decrypt']);}
const workingKind=(kind:string)=>['drawing','specification','cutting','object_attachment'].includes(kind);
const fileAccess=(a:Actor)=>{if(!['manager','accountant'].includes(a.role))engineeringAccess(a)};
const safe=(r:Row):EngineeringFile=>({id:r.id,orderId:r.order_id,kind:r.kind,title:r.title,version:r.version,name:r.name,size:r.size,mime:r.mime,status:r.status,createdAt:r.created_at,releasedAt:r.released_at,revision:r.revision});
export function engineeringMime(b:Uint8Array,name:string){const header=new TextDecoder().decode(b.slice(0,128));if(/\.dwg$/i.test(name)){if(!/^AC10\d{2}/.test(header))throw new Denied(415,'Проверьте DWG-файл');return 'application/acad'}if(/\.dxf$/i.test(name)){if(!header.startsWith('AutoCAD Binary DXF\r\n\x1a\x00')&&!/^\s*0\s*\r?\nSECTION\s*\r?\n\s*2\s*\r?\n(HEADER|ENTITIES|TABLES|BLOCKS|CLASSES|OBJECTS)\b/i.test(header))throw new Denied(415,'Проверьте DXF-файл');return 'application/dxf'}return accountingMime(b,name);}
export async function engineeringFiles(db:D1Database,s:EngineeringState,a:Actor){fileAccess(a);const rows=(await db.prepare('SELECT * FROM work_engineering_files ORDER BY created_at DESC').all<Row>()).results;return rows.filter(r=>{
 if(workingKind(r.kind)&&r.status==='withdrawn'&&a.role!=='director'&&r.uploaded_by!==a.id)return false;
 if(r.kind==='object_attachment'){
  if(!['director','manager','engineer'].includes(a.role))return false;
  try{engineeringOrder(s,a,r.order_id);return true}catch{return false}
 }
 if(a.role==='engineer'&&!workingKind(r.kind))return false;
 if(a.role==='accountant'&&['vidnal_invoice','vidnal_quote'].includes(r.kind)){try{getOrder(s,a,r.order_id);return true}catch{return false}}
 if(a.role==='accountant'&&r.kind!=='contract_draft'&&!Object.hasOwn(packKinds,r.kind)&&r.kind!=='supplier_receipt')return false;
 if(r.kind==='supplier_receipt'||Object.hasOwn(expenseKinds,r.kind)){try{getOrder(s,a,r.order_id);return ['director','accountant','manager','engineer'].includes(a.role)}catch{return false}}
 if(Object.hasOwn(vidnalFolders,r.kind)&&!['director','engineer'].includes(a.role))return false;if(commercialDocument(r.kind)&&!['director','manager','accountant'].includes(a.role)||a.role==='manager'&&r.kind!=='contract_appendix'&&!commercialDocument(r.kind)||a.role==='production'&&r.kind==='contract_appendix'||a.role==='engineer'&&r.kind==='contract_appendix'&&r.status!=='released')return false;try{if(workingKind(r.kind))engineeringOrder(s,a,r.order_id);else getOrder(s,a,r.order_id);return a.role!=='production'||r.status==='released'&&!rows.some(n=>n.order_id===r.order_id&&n.kind===r.kind&&n.title===r.title&&!!n.released_at&&n.version>r.version)}catch{return false}}).map(row=>({...safe(row),canChange:a.role==='director'||row.uploaded_by===a.id}));}
export async function uploadEngineeringFile(req:Request,db:D1Database,s:EngineeringState,a:Actor,runtime?:InstallerFileRuntime,record?:{key:string;version:number}){
 fileAccess(a);if(a.role==='production')throw new Denied();if(!runtime?.bucket)throw new Denied(503,'Хранилище ещё не подключено');const k=await key(runtime.encryptionKey),form=await boundedForm(req);
 if([...form.keys()].some(k=>!['id','orderId','kind','title','file'].includes(k))||['id','orderId','kind','title','file'].some(k=>form.getAll(k).length!==1))throw new Denied(400);
 const id=String(form.get('id')),orderId=String(form.get('orderId')),kind=String(form.get('kind')) as EngineeringFile['kind'],title=kind==='contract_appendix'?'Приложение №1 к договору':String(form.get('title')).trim();if(a.role==='engineer'&&!workingKind(kind))throw new Denied();
 if(workingKind(kind))engineeringOrder(s,a,orderId);else getOrder(s,a,orderId);
 if(kind==='supplier_receipt'){
  if(!['director','accountant','manager','engineer'].includes(a.role))throw new Denied();
  const invoice=await db.prepare('SELECT kind FROM work_engineering_files WHERE order_id=? AND id=?').bind(orderId,title).first<{kind:string}>();
  if(!invoice||!(Object.hasOwn(expenseKinds,invoice.kind)||invoice.kind==='vidnal_invoice'&&getOrder(s,a,orderId).supplierExpenseKind?.[title]))throw new Denied(400,'Укажите счёт этого заказа');
 }
 if(a.role==='accountant'&&kind!=='contract_draft'&&kind!=='supplier_receipt'&&!Object.hasOwn(packKinds,kind))throw new Denied();
 if((kind==='supplier_receipt'||Object.hasOwn(expenseKinds,kind))?!['director','manager','engineer','accountant'].includes(a.role):kind==='contract_appendix'||commercialDocument(kind)?!['director','manager','accountant'].includes(a.role):a.role==='manager'&&kind!=='object_attachment')throw new Denied(403,'Исходную спецификацию загружает руководитель или менеджер');
 if(!/^[a-f0-9-]{36}$/i.test(id)||!Object.hasOwn(engineeringKinds,kind)||!title||title.length>120||/[\u0000-\u001f\u007f]/.test(title))throw new Denied(400,'Укажите тип и название документа');
 const file=form.get('file');if(!file||typeof file==='string'||!file.size||file.size>10*1024*1024)throw new Denied(413,'Выберите файл до 10 МБ');
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=engineeringMime(bytes,file.name),name=file.name.replace(/[\u0000-\u001f\u007f/\\]/g,'_').slice(0,180)||'document';
 const previous=await db.prepare('SELECT * FROM work_engineering_files WHERE id=?').bind(id).first<Row>();if(previous){if(previous.order_id===orderId&&previous.kind===kind&&previous.title===title&&previous.name===name&&previous.size===file.size){
   const stored=await runtime.bucket.get(previous.object_key);if(!stored)throw new Denied(503,'Не удалось проверить сохранённый файл');let original:ArrayBuffer;try{original=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(previous.iv),additionalData:new TextEncoder().encode(`p1-engineering-v1:${previous.id}:${previous.order_id}:${previous.kind}`)},k,await stored.arrayBuffer())}catch{throw new Denied(503,'Не удалось проверить защищённый файл');}
   const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',original),crypto.subtle.digest('SHA-256',bytes)]);if(new Uint8Array(a).every((v,i)=>v===new Uint8Array(b)[i]))return {id};
  }throw new Denied(409,'Этот файл уже загружен. Обновите список');}
 const count=await db.prepare('SELECT COUNT(*) AS n,MAX(version) AS version FROM work_engineering_files WHERE order_id=?').bind(orderId).first<{n:number;version:number}>();if((count?.n||0)>=300)throw new Denied(409,'Лимит: 300 файлов на объект');
 const latest=await db.prepare('SELECT MAX(version) AS version FROM work_engineering_files WHERE order_id=? AND kind=? AND title=?').bind(orderId,kind,title).first<{version:number}>(),version=(latest?.version||0)+1;
 const order=s.orders.find(item=>item.id===orderId);
 if(kind==='contract_appendix'&&(order?.shipment||order?.batches?.length))throw new Denied(409,'Отгрузка началась. Замена спецификации заблокирована');
 const iv=crypto.getRandomValues(new Uint8Array(12)),objectKey='private/engineering/'+crypto.randomUUID(),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(`p1-engineering-v1:${id}:${orderId}:${kind}`)},k,bytes);
 await runtime.bucket.put(objectKey,cipher,{httpMetadata:{contentType:'application/octet-stream'}});
 try{
  const replace=kind==='contract_appendix'&&version>1&&record;
  const released=kind==='contract_appendix'||commercialDocument(kind);
  const now=new Date().toISOString();
  const insert=db.prepare(`INSERT INTO work_engineering_files(id,order_id,kind,title,version,name,mime,size,status,created_at,released_at,revision,object_key,iv,uploaded_by)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,1,?,?,? ${replace?'WHERE EXISTS (SELECT 1 FROM work_records WHERE id=? AND version=?)':''}`)
   .bind(id,orderId,kind,title,version,name,mime,file.size,released?'released':'draft',now,released?now:'',objectKey,btoa(String.fromCharCode(...iv)),a.id,...(replace?[replace.key,replace.version]:[]));
  if(replace&&order){
   const index=s.orders.indexOf(order);
   const reset=db.prepare(`UPDATE work_records SET version=version+1,
    payload=json_set(payload,?,0,?,?) WHERE id=? AND version=?`)
    .bind(`$.orders[${index}].readiness`,`$.orders[${index}].revision`,order.revision+1,replace.key,replace.version);
   const [saved]=await db.batch([insert,reset]);
   if(!saved.meta.changes)throw new Error('Concurrent edit');
  }else await insert.run();
 }catch{await runtime.bucket.delete(objectKey);throw new Denied(409,'Файл уже изменён другим сотрудником. Обновите список и повторите');}return {id};
}
export async function engineeringFileStatus(db:D1Database,s:EngineeringState,a:Actor,b:Record<string,unknown>){fileAccess(a);if(a.role==='production')throw new Denied();if(Object.keys(b).some(k=>!['id','revision','status'].includes(k))||!['released','withdrawn','draft'].includes(String(b.status)))throw new Denied(400);const r=await db.prepare('SELECT * FROM work_engineering_files WHERE id=?').bind(String(b.id)).first<Row>();if(!r||a.role==='engineer'&&!workingKind(r.kind))throw new Denied(404);if(a.role==='accountant'||r.kind==='supplier_receipt'||Object.hasOwn(expenseKinds,r.kind))throw new Denied();if(a.role==='manager'&&r.kind!=='object_attachment')throw new Denied();
 if(r.kind==='contract_appendix'){
  const order=getOrder(s,a,r.order_id);
  if(order.shipment||order.batches?.length)throw new Denied(409,'Отгрузка началась. Изменение спецификации заблокировано');
 }
 if(r.kind==='object_attachment'&&b.status==='released')throw new Denied();
 if((r.kind==='contract_appendix'||commercialDocument(r.kind))&&a.role!=='director')throw new Denied();
 if(workingKind(r.kind)&&b.status!=='released')engineeringOrder(s,a,r.order_id);
 else getOrder(s,a,r.order_id);
 if(b.status==='draft'){
  if(!workingKind(r.kind)||r.status!=='withdrawn')throw new Denied(409);
 }else{
  if(r.status===b.status)return {id:r.id};
  if(r.status==='withdrawn'||r.status==='released'&&b.status!=='withdrawn')throw new Denied(409);
 }
 const detail=b.status==='released'?'Выпущен':b.status==='withdrawn'?'Снят с использования':'Восстановлен';
 const result=await trackedUpdate(db,'work_engineering_files',r.id,b.revision,a.name,'Документ',r.title,detail,db.prepare('UPDATE work_engineering_files SET status=?,released_at=?,revision=revision+1 WHERE id=? AND revision=?').bind(b.status,b.status==='released'?new Date().toISOString():r.released_at,r.id,b.revision));if(result.meta.changes!==1)throw new Denied(409,'Документ уже изменён. Обновите список');return {id:r.id};}
export async function downloadEngineeringFile(db:D1Database,s:EngineeringState,a:Actor,id:string,runtime?:InstallerFileRuntime){fileAccess(a);const allowed=await engineeringFiles(db,s,a);if(!allowed.some(f=>f.id===id))throw new Denied(404,'Документ недоступен');return readEngineeringUpload(db,id,runtime);
}
export async function readEngineeringUpload(db:D1Database,id:string,runtime?:InstallerFileRuntime){
 const r=await db.prepare('SELECT * FROM work_engineering_files WHERE id=?').bind(id).first<Row>();
 if(!r)throw new Denied(404);
 if(!runtime?.bucket)throw new Denied(503);const object=await runtime.bucket.get(r.object_key);if(!object)throw new Denied(404);let plain:ArrayBuffer;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(r.iv),additionalData:new TextEncoder().encode(`p1-engineering-v1:${r.id}:${r.order_id}:${r.kind}`)},await key(runtime.encryptionKey),await object.arrayBuffer())}catch{throw new Denied(503,'Не удалось открыть файл');}return new Response(plain,{headers:{...responseHeaders,'Content-Type':r.mime,'Content-Disposition':`attachment; filename="engineering-document"; filename*=UTF-8''${encodeURIComponent(r.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}`,'Content-Security-Policy':"sandbox; default-src 'none'",Vary:'Cookie, Authorization'}});}
