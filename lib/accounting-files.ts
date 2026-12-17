import {Denied,type Actor} from './model.ts';
import {responseHeaders} from './api.ts';
import {boundedForm,attachmentMime,type InstallerFileRuntime} from './installer-files.ts';
import {accountingAccess} from './accounting.ts';
import {accountingFolders,type AccountingFile} from './accounting-shared.ts';
type PrivateKind='stock_receipt'|'driver_document'|'coating_document'|'measurement_document'|'installation_before'|'installation_after'|'installation_act'|'party_document'|'department_document'|'register_document'|'processor_document'|'private_partner_document'|'procurement_supplier_document'|'procurement_buyer_document';
type Row={id:string;kind:AccountingFile['kind']|PrivateKind;record_id:string;name:string;mime:string;size:number;object_key:string;iv:string;created_at:string};
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(secret:string){if(!/^[A-Za-z0-9+/]{43}=$/.test(secret))throw new Denied(503,'Защищённое хранилище бухгалтерии ещё не настроено');return crypto.subtle.importKey('raw',decode(secret),'AES-GCM',false,['encrypt','decrypt']);}
const safe=(r:Row):AccountingFile=>({id:r.id,kind:r.kind as AccountingFile['kind'],recordId:r.record_id,name:r.name,mime:r.mime,size:r.size,createdAt:r.created_at});
export function accountingMime(b:Uint8Array,name:string){
 const type=name.toLowerCase().endsWith('.xlsx')?'xlsx':name.toLowerCase().endsWith('.docx')?'docx':'';
 if(!type)return attachmentMime(b,name);
 if(b[0]!==80||b[1]!==75||b[2]!==3||b[3]!==4)throw new Denied(415,'Проверьте исходный файл Office');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let e=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break}
 if(e<0||v.getUint16(e+4,true)||v.getUint16(e+6,true))throw new Denied(415,'Проверьте файл Office');const size=v.getUint32(e+12,true),offset=v.getUint32(e+16,true),entries=v.getUint16(e+10,true);if(entries<1||entries>5000||offset+size!==e)throw new Denied(415,'Проверьте структуру файла Office');
 let pos=offset,total=0;const names:string[]=[];for(let n=0;n<entries;n++){if(pos+46>e||v.getUint32(pos,true)!==0x02014b50||v.getUint16(pos+8,true)&1)throw new Denied(415,'Файл Office повреждён или защищён паролем');const len=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),next=pos+46+len+extra+comment;if(next>e)throw new Denied(415);names.push(new TextDecoder().decode(b.slice(pos+46,pos+46+len)));total+=v.getUint32(pos+24,true);pos=next;}
 if(pos!==e||total>50*1024*1024||!names.includes('[Content_Types].xml')||!names.includes(type==='xlsx'?'xl/workbook.xml':'word/document.xml')||names.some(n=>/vbaProject\.bin$/i.test(n)))throw new Denied(415,'Поддерживаются обычные DOCX/XLSX без макросов');
 return type==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
}
export async function accountingFiles(db:D1Database,a:Actor){await accountingAccess(db,a);return (await db.prepare("SELECT * FROM work_accounting_files WHERE kind NOT IN ('stock_receipt','driver_document','coating_document','measurement_document','installation_before','installation_after','installation_act','party_document','department_document','register_document','processor_document','private_partner_document','procurement_supplier_document','procurement_buyer_document') ORDER BY created_at DESC").all<Row>()).results.map(safe);}
export async function uploadAccountingFile(req:Request,db:D1Database,a:Actor,runtime?:InstallerFileRuntime,stockReceiptIds?:ReadonlySet<string>,privateKind:PrivateKind='stock_receipt'){
 if(!stockReceiptIds)await accountingAccess(db,a);if(!runtime?.bucket)throw new Denied(503,'Хранилище бухгалтерии ещё не подключено');await key(runtime.encryptionKey);
 const form=await boundedForm(req);
 const fields=['kind','recordId','file',...(['register_document','stock_receipt'].includes(privateKind)&&stockReceiptIds?['uploadId']:[])];
 if([...form.keys()].some(k=>!fields.includes(k))||form.getAll('kind').length!==1||form.getAll('file').length!==1||form.getAll('recordId').length>1||form.getAll('uploadId').length>1)throw new Denied(400);
 const kind=String(form.get('kind')||'') as Row['kind'],recordId=String(form.get('recordId')||'');
 if(stockReceiptIds?kind!==privateKind||!stockReceiptIds.has(recordId):!Object.hasOwn(accountingFolders,kind))throw new Denied(400,'Документ раздела не найден');
 if(recordId&&!stockReceiptIds){const record=await db.prepare('SELECT kind FROM work_accounting_records WHERE id=?').bind(recordId).first<{kind:string}>();if(!record||record.kind!==kind)throw new Denied(400,'Документ раздела не найден');}
 const uploadId=form.get('uploadId');
 if(uploadId!==null&&(typeof uploadId!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(uploadId)))throw new Denied(400,'Некорректный номер загрузки');
 const file=form.get('file');if(!file||typeof file==='string'||!file.size||file.size>10*1024*1024)throw new Denied(413,'Выберите файл размером до 10 МБ');
 const data=new Uint8Array(await file.arrayBuffer()),id=uploadId??crypto.randomUUID();
 const name=file.name.replace(/[\u0000-\u001f\u007f/\\]/g,'_').slice(0,180)||'document';
 async function alreadySaved(){
  if(!uploadId)return false;
  const row=await db.prepare('SELECT kind,record_id,name,size,uploaded_by FROM work_accounting_files WHERE id=?').bind(id).first<Pick<Row,'kind'|'record_id'|'name'|'size'>&{uploaded_by:string}>();
  if(!row)return false;
  if(row.kind!==kind||row.record_id!==recordId||row.name!==name||row.size!==fileSize||row.uploaded_by!==a.id)throw new Denied(409,'Номер загрузки уже использован');
  const response=await downloadAccountingFile(db,a,id,runtime,true,privateKind,stockReceiptIds);
  const stored=new Uint8Array(await response.arrayBuffer());
  if(stored.length!==data.length||stored.some((byte,index)=>byte!==data[index]))throw new Denied(409,'Номер загрузки уже использован для другого файла');
  return true;
 }
 const fileSize=file.size;
 if(await alreadySaved())return {id};
 const count=await db.prepare('SELECT COUNT(*) AS n FROM work_accounting_files').first<{n:number}>();if((count?.n||0)>=5000)throw new Denied(409,'Достигнут лимит файлов бухгалтерии');
 const mime=(kind==='coating_document'||kind==='measurement_document'||kind.startsWith('installation_')||kind==='party_document'||kind==='department_document'||kind==='register_document'||kind==='processor_document'||kind==='private_partner_document'||kind==='procurement_supplier_document'||kind==='procurement_buyer_document')?'application/octet-stream':accountingMime(data,name);
 const iv=crypto.getRandomValues(new Uint8Array(12)),objectKey='private/accounting/'+(uploadId?crypto.randomUUID():id);
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(`p1-accounting-doc-v1:${id}:${kind}:${recordId}`)},await key(runtime.encryptionKey),data);
 await runtime.bucket.put(objectKey,cipher,{httpMetadata:{contentType:'application/octet-stream'}});
 try{
  await db.prepare('INSERT INTO work_accounting_files(id,kind,record_id,name,mime,size,object_key,iv,created_at,uploaded_by) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(id,kind,recordId,name,mime,fileSize,objectKey,btoa(String.fromCharCode(...iv)),new Date().toISOString(),a.id).run();
 }catch{
  const committed=await db.prepare('SELECT object_key FROM work_accounting_files WHERE id=?').bind(id).first<{object_key:string}>();
  if(committed?.object_key===objectKey)return {id};
  await runtime.bucket.delete(objectKey);
  if(await alreadySaved())return {id};
  throw new Denied(503,'Не удалось сохранить файл бухгалтерии');
 }
 return {id};
}
export async function downloadAccountingFile(db:D1Database,a:Actor,id:string,runtime?:InstallerFileRuntime,stockReceipt=false,privateKind:PrivateKind='stock_receipt',allowedRecords?:ReadonlySet<string>){
 if(!stockReceipt)await accountingAccess(db,a);const r=await db.prepare('SELECT * FROM work_accounting_files WHERE id=?').bind(id).first<Row>();if(!r||(allowedRecords&&!allowedRecords.has(r.record_id))||(stockReceipt?r.kind!==privateKind:r.kind==='stock_receipt'||r.kind==='driver_document'||r.kind==='coating_document'||r.kind==='measurement_document'||r.kind.startsWith('installation_')||r.kind==='party_document'||r.kind==='department_document'||r.kind==='register_document'||r.kind==='processor_document'||r.kind==='private_partner_document'||r.kind==='procurement_supplier_document'||r.kind==='procurement_buyer_document'))throw new Denied(404);return readAccountingUpload(db,id,runtime);
}
export async function readAccountingUpload(db:D1Database,id:string,runtime?:InstallerFileRuntime){
 const r=await db.prepare('SELECT * FROM work_accounting_files WHERE id=?').bind(id).first<Row>();
 if(!r)throw new Denied(404);
 if(!runtime?.bucket)throw new Denied(503);const object=await runtime.bucket.get(r.object_key);if(!object)throw new Denied(404);
 let plain:ArrayBuffer;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(r.iv),additionalData:new TextEncoder().encode(`p1-accounting-doc-v1:${r.id}:${r.kind}:${r.record_id}`)},await key(runtime.encryptionKey),await object.arrayBuffer())}catch{throw new Denied(503,'Не удалось открыть защищённый документ');}
 return new Response(plain,{headers:{...responseHeaders,'Content-Type':r.mime,'Content-Disposition':`attachment; filename="accounting-document"; filename*=UTF-8''${encodeURIComponent(r.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}`,'Content-Security-Policy':"sandbox; default-src 'none'",Vary:'Cookie, Authorization'}});
}

export async function stockReceiptFiles(db:D1Database, kind:PrivateKind='stock_receipt') {
 return (await db.prepare("SELECT id, record_id, name FROM work_accounting_files WHERE kind=? ORDER BY created_at DESC").bind(kind).all<{id:string;record_id:string;name:string}>()).results;
}
