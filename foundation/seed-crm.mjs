import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {passwordVerifier} from '../lib/password-login.ts';

// Wrangler creates the empty D1 file on the initial request. Only use fresh pilot state.
const root=resolve(process.argv[2]||'');
if(!root.startsWith(resolve('.wrangler/p1-pilot-')))throw new Error('Provide isolated Wrangler pilot state');
const folder=join(root,'v3/d1/miniflare-D1DatabaseObject');
const files=readdirSync(folder).filter(name=>/^[a-f0-9]{64}\.sqlite$/.test(name));
if(files.length!==1)throw new Error('Expected exactly one pilot D1 file');
const db=new DatabaseSync(join(folder,files[0]));
try {
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='work_members'").get())throw new Error('Pilot state must be empty');
  db.exec('BEGIN IMMEDIATE');
  for(const name of readdirSync('drizzle').filter(name=>/^\d+_.*\.sql$/.test(name)).sort()){
    if(name.startsWith('0008_')&&db.prepare("PRAGMA table_info('work_members')").all().some(col=>col.name==='requested_role'))continue;
    db.exec(readFileSync(join('drizzle',name),'utf8').replace(/CREATE TABLE (?!IF NOT EXISTS)/gi,'CREATE TABLE IF NOT EXISTS ').replace(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/gi,(_,unique)=>'CREATE '+(unique||'')+'INDEX IF NOT EXISTS '));
  }
  db.exec('CREATE TABLE IF NOT EXISTS work_password_accounts (telegram_id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, verifier TEXT NOT NULL, updated_at INTEGER NOT NULL)');
  const accounts={};
  for(const [id,role] of [['90001','director'],['90002','engineer'],['90003','manager']]){
    const login='pilot-'+role, password=randomBytes(24).toString('hex'), salt=randomBytes(24).toString('hex');
    db.prepare('INSERT INTO work_members(telegram_id,name,username,role,status,joined_at) VALUES(?,?,?,?,?,?)').run(id,login,'',role,'active',Date.now());
    db.prepare('INSERT INTO work_password_accounts VALUES(?,?,?,?,?)').run(id,login,salt,await passwordVerifier(password,salt),Date.now());
    accounts[role]={login,password};
  }
  db.exec('COMMIT');
  console.log(JSON.stringify(accounts));
} finally {
  db.close();
}
