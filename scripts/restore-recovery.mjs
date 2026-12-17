import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,mkdir,open,readFile,readdir,rename,rm} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createInterface} from 'node:readline';
import {DatabaseSync} from 'node:sqlite';
import {recoveryObjectKeys,recoveryTables,validObjectKey} from '../lib/recovery-snapshot.ts';
import {fileURLToPath} from 'node:url';

export async function restoreRecovery(input, destination){
 const output=resolve(destination),temp=output+'.partial-'+crypto.randomUUID();
 const exists=await lstat(output).catch(error=>{if(error.code!=='ENOENT')throw error});
 if(exists)throw Error('Restore destination must not exist');
 await mkdir(temp,{mode:0o700});
 const db=new DatabaseSync(join(temp,'crm.sqlite'));
 let handle, file;
 try{
  const migrations=fileURLToPath(new URL('../drizzle/',import.meta.url));
  for(const name of (await readdir(migrations)).filter(name=>/^\d+_.+\.sql$/.test(name)).sort()){
   db.exec(await readFile(join(migrations,name),'utf8'));
  }
  db.exec(await readFile(new URL('./recovery-schema.sql',import.meta.url),'utf8'));
  db.exec('BEGIN');
  const entries=createInterface({input:createReadStream(input),crlfDelay:Infinity});
  let header=false,inbox=false,complete=false,rows=0,files=0;
  const found=new Set(),expected=new Set();
  async function endFile(){
   if(!file)return;
   await handle.close();handle=undefined;
   if(file.bytes!==file.size||file.hash.digest('hex')!==file.sha256)throw new Error('Attachment checksum failed');
   found.add(file.key);files++;file=undefined;
  }
  for await(const line of entries){
   if(!line)continue;
   const record=JSON.parse(line);
   if(complete)throw new Error('Unexpected data after snapshot footer');
   if(!header){
    if(record.type!=='header'||record.format!=='p1-recovery-1')throw new Error('Invalid snapshot header');
    header=true;inbox=record.includesInbox===true;continue;
   }
   if(record.type!=='bytes')await endFile();
   if(record.type==='row'){
    if(!recoveryTables.includes(record.table)||!record.row||typeof record.row!=='object'||Array.isArray(record.row))throw new Error('Invalid snapshot row');
    const cols=Object.keys(record.row);
    if(!cols.length||cols.some(key=>!/^\w+$/.test(key)))throw new Error('Invalid column');
    db.prepare('INSERT INTO '+record.table+'('+cols.join(',')+') VALUES('+cols.map(()=>'?').join(',')+')').run(...Object.values(record.row));
    if(inbox||record.table!=="work_records")for(const key of recoveryObjectKeys(record.table,record.row))expected.add(key);
    rows++;
   }else if(record.type==='object'){
    if(typeof record.key!=='string'||!validObjectKey(record.key)||!expected.has(record.key)||found.has(record.key)||!Number.isSafeInteger(record.size)||record.size<0||!/^[0-9a-f]{64}$/.test(record.sha256))throw new Error('Invalid attachment entry');
    const path=join(temp,'bucket',record.key);
    await mkdir(dirname(path),{recursive:true});handle=await open(path,'wx',0o600);
    file={...record,bytes:0,hash:createHash('sha256')};
   }else if(record.type==='bytes'){
    if(!file||typeof record.data!=='string')throw new Error('Attachment chunk without header');
    const bytes=Buffer.from(record.data,'base64');
    if(bytes.toString('base64')!==record.data||bytes.length+file.bytes>file.size)throw new Error('Invalid attachment chunk');
    await handle.writeFile(bytes);file.hash.update(bytes);file.bytes+=bytes.length;
   }else if(record.type==='complete'){
    if(record.rowCount!==rows||record.fileCount!==files||[...expected].some(key=>!found.has(key)))throw new Error('Snapshot counts or attachments do not match');
    complete=true;
   }else throw new Error('Unexpected snapshot record');
  }
  if(!complete)throw new Error('Incomplete snapshot');
  db.exec('INSERT INTO work_knowledge_search(rowid,text) SELECT rowid,text FROM work_knowledge_pages');
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw Error('Invalid restored database');
  for(const row of db.prepare('SELECT payload FROM work_records').iterate())JSON.parse(row.payload);
  db.exec('COMMIT');db.close();
  await rename(temp,output);
  return {rows,files};
 }catch(error){
  await handle?.close().catch(()=>{});
  try{db.close();}catch{}
  await rm(temp,{recursive:true,force:true});
  throw error;
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [, ,input,destination]=process.argv;
 if(!input||!destination)throw new Error('Usage: node scripts/restore-recovery.mjs snapshot.ndjson temporary-restore-folder');
 console.log(await restoreRecovery(input,destination));
}
