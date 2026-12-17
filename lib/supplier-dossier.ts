import {Denied,type Actor} from './model.ts';
import {uploadAccountingFile,downloadAccountingFile} from './accounting-files.ts';
import type {InstallerFileRuntime} from './installer-files.ts';
import {bankFields} from './supplier-dossier-fields.ts';

export async function supplierDossier(req:Request,db:D1Database,actor:Actor,company:string,path:string[],runtime:InstallerFileRuntime|undefined,initial:Record<string,string>){
 await db.prepare('CREATE TABLE IF NOT EXISTS work_supplier_bank(company TEXT PRIMARY KEY,revision INTEGER NOT NULL,payload TEXT NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS work_supplier_documents(id TEXT PRIMARY KEY,kind TEXT,record_id TEXT,name TEXT,mime TEXT,size INTEGER,object_key TEXT,iv TEXT,created_at TEXT,uploaded_by TEXT)').run();
 const reply=(data:unknown)=>Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
 if(req.method==='GET'&&path.length===2){
  const saved=await db.prepare('SELECT revision,payload FROM work_supplier_bank WHERE company=?').bind(company).first<{revision:number;payload:string}>();
  const files=await db.prepare('SELECT id,name,record_id,created_at FROM work_supplier_documents WHERE record_id IN (?,?) ORDER BY created_at DESC').bind(company+'/contract',company+'/card').all();
  return reply({fields:saved?JSON.parse(saved.payload):initial,revision:saved?.revision??0,files:files.results});
 }
 if(req.method==='POST'&&path.length===3&&path[2]==='save'){
  const input=await req.json() as {fields:Record<string,string>;revision:number};
  if(!input?.fields||!Number.isSafeInteger(input.revision)||input.revision<0)throw new Denied(400);
  const fields:Record<string,string>={};
  for(const k of Object.keys(bankFields)){
   const v=input.fields[k]??'';
   if(typeof v!=='string'||v.length>1000)throw new Denied(400,'Проверьте реквизиты');
   fields[k]=v.trim();
  }
  const payload=JSON.stringify(fields);
  const r=input.revision===0?await db.prepare('INSERT OR IGNORE INTO work_supplier_bank VALUES(?,1,?)').bind(company,payload).run():await db.prepare('UPDATE work_supplier_bank SET payload=?,revision=revision+1 WHERE company=? AND revision=?').bind(payload,company,input.revision).run();
  if(!r.meta.changes)throw new Denied(409,'Реквизиты уже изменились. Откройте карточку заново.');
  return reply({fields,revision:input.revision+1});
 }
 // Reuse encrypted document storage, with an isolated index and company-scoped record IDs.
 const filesDb=new Proxy(db,{get(target,prop){
  if(prop==='prepare')return (sql:string)=>target.prepare(sql.replaceAll('work_accounting_files','work_supplier_documents'));
  const v=Reflect.get(target,prop,target);return typeof v==='function'?v.bind(target):v;
 }});
 const ids=new Set([company+'/contract',company+'/card']);
 if(req.method==='POST'&&path.length===3&&path[2]==='upload')return reply(await uploadAccountingFile(req,filesDb,actor,runtime,ids,'register_document'));
 if(req.method==='GET'&&path.length===4&&path[2]==='file')return downloadAccountingFile(filesDb,actor,path[3],runtime,true,'register_document',ids);
 throw new Denied(404);
}
