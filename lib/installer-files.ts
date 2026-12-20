import {Denied,type Actor} from './model.ts';
import {responseHeaders} from './api.ts';
import {installerProfile,installerFinance} from './installers.ts';
import {fileKinds,type InstallersState,type InstallerFile} from './installers-shared.ts';
export type InstallerFileRuntime={bucket?:R2Bucket;encryptionKey:string};
type Stored={id:string;profile_id:string;invoice_id:string;kind:string;name:string;mime:string;size:number;object_key:string;iv:string;created_at:string};
const MAX=10*1024*1024;
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(secret:string){if(!/^[A-Za-z0-9+/]{43}=$/.test(secret))throw new Denied(503,'Защищённое хранилище документов ещё не настроено');return crypto.subtle.importKey('raw',decode(secret),'AES-GCM',false,['encrypt','decrypt']);}
function canFile(s:InstallersState,a:Actor,f:Pick<Stored,'profile_id'|'invoice_id'|'kind'>){
 const profile=installerProfile(s,a,f.profile_id);
 if(installerFinance(a))return true;
 if(a.role!=='installer'||profile.telegramActorId!==a.id)return false;
 if(['passport','tax','bank','contract'].includes(f.kind))return true;
 return ['invoice','receipt','act'].includes(f.kind)&&!!s.installerInvoices?.some(i=>i.id===f.invoice_id&&i.profileId===f.profile_id);
}
const safe=(f:Stored):InstallerFile=>({id:f.id,profileId:f.profile_id,invoiceId:f.invoice_id,kind:f.kind,name:f.name,mime:f.mime,size:f.size,createdAt:f.created_at});
export async function installerFiles(db:D1Database,s:InstallersState,a:Actor){const rows=await db.prepare('SELECT * FROM work_installer_files ORDER BY created_at DESC').all<Stored>();return rows.results.filter(f=>{try{return canFile(s,a,f)}catch{return false}}).map(safe);}
export async function boundedForm(req:Request,maxBytes=MAX){if(!req.body)throw new Denied(400);const chunks:Uint8Array[]=[];let total=0;const reader=req.body.getReader();try{for(;;){const r=await reader.read();if(r.done)break;total+=r.value.byteLength;if(total>maxBytes+65536){await reader.cancel();throw new Denied(413,'Файл должен быть не больше '+maxBytes/(1024*1024)+' МБ');}chunks.push(r.value)}}finally{reader.releaseLock()};const data=new Uint8Array(total);let pos=0;for(const chunk of chunks){data.set(chunk,pos);pos+=chunk.length}try{return await new Response(data,{headers:{'Content-Type':req.headers.get('content-type')||''}}).formData()}catch{throw new Denied(400,'Не удалось прочитать файл')}}
export function mimeOf(b:Uint8Array){if(b.length>=5&&String.fromCharCode(...b.slice(0,5))==='%PDF-')return 'application/pdf';if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';if(b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png';if(b.length>=12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'image/webp';throw new Denied(415,'Поддерживаются PDF, JPG, PNG и WebP');}
export function attachmentMime(bytes:Uint8Array,name:string){
 try{return mimeOf(bytes);}
 catch(error){
  if(/\.(pdf|jpe?g|png|webp)$/i.test(name))throw error;
  return 'application/octet-stream';
 }
}
export async function uploadInstallerFile(req:Request,db:D1Database,s:InstallersState,a:Actor,runtime:InstallerFileRuntime|undefined){
 if(!installerFinance(a)&&a.role!=='installer')throw new Denied();if(!runtime?.bucket)throw new Denied(503,'Хранилище документов ещё не подключено');await key(runtime.encryptionKey);
 const form=await boundedForm(req);if([...form.keys()].some(k=>!['profileId','invoiceId','kind','file'].includes(k))||['profileId','kind','file'].some(k=>form.getAll(k).length!==1)||form.getAll('invoiceId').length>1)throw new Denied(400);
 const profileId=String(form.get('profileId')||''),invoiceId=String(form.get('invoiceId')||''),kind=String(form.get('kind')||'');installerProfile(s,a,profileId);
 if(!Object.hasOwn(fileKinds,kind)||!canFile(s,a,{profile_id:profileId,invoice_id:invoiceId,kind}))throw new Denied();
 if(['invoice','receipt','act'].includes(kind)&&!s.installerInvoices?.some(i=>i.id===invoiceId&&i.profileId===profileId))throw new Denied(400,'Сначала создайте счёт исполнителя');
 if(!['invoice','receipt','act'].includes(kind)&&invoiceId)throw new Denied(400);
 if(a.role==='installer'&&kind==='receipt')throw new Denied(403,'Подтверждение оплаты добавляет бухгалтер');
 const value=form.get('file');if(!value||typeof value==='string'||value.size===0||value.size>MAX)throw new Denied(413,'Выберите файл размером до 10 МБ');
 const count=await db.prepare('SELECT COUNT(*) AS n FROM work_installer_files WHERE profile_id=?').bind(profileId).first<{n:number}>();if((count?.n||0)>=100)throw new Denied(409,'Достигнут лимит: 100 файлов на монтажника');
 const data=new Uint8Array(await value.arrayBuffer()),mime=attachmentMime(data,value.name),id=crypto.randomUUID(),iv=crypto.getRandomValues(new Uint8Array(12)),objectKey='private/installers/'+id;
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(`p1-installer-doc-v1:${id}:${profileId}:${kind}`)},await key(runtime.encryptionKey),data);
 const name=value.name.replace(/[\u0000-\u001f\u007f/\\]/g,'_').slice(0,180)||'document',createdAt=new Date().toISOString();
 await runtime.bucket.put(objectKey,encrypted,{httpMetadata:{contentType:'application/octet-stream'}});
 try{await db.prepare('INSERT INTO work_installer_files(id,profile_id,invoice_id,kind,name,mime,size,object_key,iv,created_at,uploaded_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id,profileId,invoiceId,kind,name,mime,value.size,objectKey,btoa(String.fromCharCode(...iv)),createdAt,a.id).run()}catch{await runtime.bucket.delete(objectKey);throw new Denied(503,'Не удалось сохранить документ');}
 return {id};
}
export async function downloadInstallerFile(db:D1Database,s:InstallersState,a:Actor,id:string,runtime:InstallerFileRuntime|undefined){
 if(!installerFinance(a)&&a.role!=='installer')throw new Denied();const f=await db.prepare('SELECT * FROM work_installer_files WHERE id=?').bind(id).first<Stored>();if(!f||!canFile(s,a,f))throw new Denied(404,'Документ недоступен');return readInstallerUpload(db,id,runtime);
}
export async function readInstallerUpload(db:D1Database,id:string,runtime?:InstallerFileRuntime){
 const f=await db.prepare('SELECT * FROM work_installer_files WHERE id=?').bind(id).first<Stored>();
 if(!f)throw new Denied(404);
 if(!runtime?.bucket)throw new Denied(503);
 const object=await runtime.bucket.get(f.object_key);if(!object)throw new Denied(404,'Файл не найден');let plain:ArrayBuffer;
 try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(f.iv),additionalData:new TextEncoder().encode(`p1-installer-doc-v1:${f.id}:${f.profile_id}:${f.kind}`)},await key(runtime.encryptionKey),await object.arrayBuffer())}catch{throw new Denied(503,'Не удалось открыть защищённый документ');}
 return new Response(plain,{headers:{...responseHeaders,'Content-Type':f.mime,'Content-Disposition':`attachment; filename="document.${f.mime==='application/pdf'?'pdf':f.mime==='image/jpeg'?'jpg':f.mime==='image/png'?'png':'webp'}"; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}`,'Content-Security-Policy':"sandbox; default-src 'none'",'Vary':'Cookie, Authorization'}});
}
