import {readdirSync,readFileSync,realpathSync,statSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const project=fileURLToPath(new URL('../',import.meta.url));
const root=path.join(project,'.wrangler','state','v3','d1','miniflare-D1DatabaseObject');
let candidates;
try{candidates=readdirSync(root).filter(name=>/^[a-f0-9]{64}\.sqlite$/.test(name)&&statSync(path.join(root,name)).isFile());}
catch{throw new Error('Start the local CRM once to create its local SQLite database.');}
if(candidates.length!==1)throw new Error('Expected exactly one local D1 database; no changes made.');
const dbPath=realpathSync(path.join(root,candidates[0]));
if(path.dirname(dbPath)!==realpathSync(root))throw new Error('Database outside local state; no changes made.');
const db=new DatabaseSync(dbPath);
try{
 db.exec('PRAGMA busy_timeout=5000');
 db.exec('BEGIN IMMEDIATE');
 try{
  for(const file of readdirSync(path.join(project,'drizzle')).filter(name=>/^\d+_.*\.sql$/.test(name)).sort()){
   if(file.startsWith('0008_')&&db.prepare("PRAGMA table_info('work_members')").all().some(column=>column.name==='requested_role'))continue;
   const sql=readFileSync(path.join(project,'drizzle',file),'utf8').replace(/CREATE TABLE (?!IF NOT EXISTS)/gi,'CREATE TABLE IF NOT EXISTS ').replace(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/gi,(_,unique)=>'CREATE '+(unique||'')+'INDEX IF NOT EXISTS ');
   db.exec(sql);
  }
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
 const names=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name);
 if(!['work_members','work_sessions','work_records'].every(name=>names.includes(name)))throw new Error('Local CRM schema is incomplete.');
 console.log('Local CRM database initialized; existing rows preserved.');
}finally{db.close();}
