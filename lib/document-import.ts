import {Denied,type Actor} from './model.ts';
import {saveRegisterDocument,type DocumentState} from './document-register.ts';
import {stockReceiptFiles,uploadAccountingFile,downloadAccountingFile} from './accounting-files.ts';
import type {InstallerFileRuntime} from './installer-files.ts';
const sha=async(b:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');
// Owner-authorized maintenance import. Uses the normal register and encrypted file store;
// never creates a login session or relaxes permissions on document downloads.
export async function importRegisterDocument(db:D1Database,ownerId:string,b:Record<string,unknown>,runtime?:InstallerFileRuntime){
 if(Object.keys(b).some(k=>!['document','file'].includes(k)))throw new Denied(400);
 const member=await db.prepare("SELECT name FROM work_members WHERE telegram_id=? AND role='director' AND status='active'").bind(ownerId).first<{name:string}>();if(!member)throw new Denied(403);
 const owner:Actor={id:'tg-'+ownerId,name:member.name,role:'director',active:true};
 const doc=b.document as Record<string,unknown>,file=b.file as Record<string,unknown>;
 if(!doc||typeof doc!=='object'||Array.isArray(doc)||!file||typeof file!=='object'||Array.isArray(file)||Object.keys(file).some(k=>!['name','base64','sha256'].includes(k))||typeof file.name!=='string'||!file.name||file.name.length>180||/[\x00-\x1f\x7f/\\]/.test(file.name)||typeof file.base64!=='string'||file.base64.length>13981016||(file.base64.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(file.base64))||typeof file.sha256!=='string'||!(/^[a-f0-9]{64}$/).test(file.sha256))throw new Denied(400,'Проверьте данные импорта');
 const decoded=atob(file.base64),bytes=new Uint8Array(decoded.length);for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);if(!bytes.length||bytes.length>10*1024*1024||await sha(bytes.buffer)!==file.sha256)throw new Denied(400,'Контрольная сумма файла не совпала');
 const row=await db.prepare('SELECT payload,version FROM work_records WHERE id=?').bind('p1').first<{payload:string;version:number}>();if(!row)throw new Denied(409,'Рабочая база ещё не создана');const state=JSON.parse(row.payload) as DocumentState,old=state.registerDocuments?.find(d=>d.id===doc.id);
 if(old){if(old.title!==doc.title||old.kind!==doc.kind||old.counterparty!==doc.counterparty)throw new Denied(409,'Идентификатор уже занят другой карточкой');}
 else{saveRegisterDocument(state,owner,doc);const result=await db.prepare('UPDATE work_records SET payload=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify(state),'p1',row.version).run();if(result.meta.changes!==1)throw new Denied(409,'База изменилась. Повторите импорт с тем же идентификатором');}
 const id=String(doc.id),ids=new Set([id]),existing=(await stockReceiptFiles(db,'register_document')).filter(f=>f.record_id===id);let fileId='';
 if(existing.length){if(existing.length!==1||existing[0].name!==file.name)throw new Denied(409,'В карточке уже есть другие вложения');fileId=existing[0].id;}
 else{const form=new FormData();form.set('kind','register_document');form.set('recordId',id);form.set('file',new File([bytes],file.name));const upload=await uploadAccountingFile(new Request('https://p1-control-prototype.invalid/api/work/register-file-upload',{method:'POST',body:form}),db,owner,runtime,ids,'register_document');fileId=upload.id;}
 const restored=await downloadAccountingFile(db,owner,fileId,runtime,true,'register_document',ids),plain=await restored.arrayBuffer(),storedHash=await sha(plain);if(storedHash!==file.sha256||plain.byteLength!==bytes.byteLength)throw new Denied(409,'Проверка сохранённого файла не пройдена');
 if(old&&['invoice','completion_act'].includes(old.kind)&&typeof doc.parentId==='string'&&doc.parentId&&old.parentId!==doc.parentId){
  const parent=state.registerDocuments?.find(d=>d.id===doc.parentId);
  if(old.parentId||!parent||parent.counterparty!==old.counterparty||!['supply_contract','installation_contract','montage_contract','subcontract','other_contract'].includes(parent.kind))throw new Denied(409,'Проверьте связанный договор');
  saveRegisterDocument(state,owner,{...old,parentId:parent.id});
  const result=await db.prepare('UPDATE work_records SET payload=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify(state),'p1',row.version).run();
  if(result.meta.changes!==1)throw new Denied(409,'База изменилась. Повторите импорт с тем же идентификатором');
 }
 return {id,fileId,name:file.name,size:plain.byteLength,sha256:storedHash,verified:true,parentId:state.registerDocuments?.find(d=>d.id===id)?.parentId??''};
}
