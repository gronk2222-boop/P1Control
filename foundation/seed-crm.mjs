import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {passwordVerifier} from '../lib/password-login.ts';
import {seedPartnerDemo} from '../lib/partner-demo-model.ts';
import {migratePartnerCase} from './seed-partner-case.mjs';

// Wrangler creates the empty D1 file on the initial request.
const root=resolve(process.argv[2]||'');
if(!root.startsWith(resolve('.wrangler/p1-pilot-')))throw new Error('Provide isolated Wrangler pilot state');
const partnerDemo=process.argv[3]==='--partner-demo';
if(partnerDemo&&root!==resolve('.wrangler/p1-pilot-partner-demo'))throw new Error('Invalid partner demo state directory');
const folder=join(root,'v3/d1/miniflare-D1DatabaseObject');
const files=readdirSync(folder).filter(name=>/^[a-f0-9]{64}\.sqlite$/.test(name));
if(files.length!==1)throw new Error('Expected exactly one pilot D1 file');
const db=new DatabaseSync(join(folder,files[0]));
try {
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='work_members'").get()){
    const initialized=partnerDemo&&
      db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE name IN ('work_password_accounts','work_partner_demo')").get().count===2&&
      db.prepare("SELECT 1 FROM work_password_accounts JOIN work_members USING (telegram_id) WHERE telegram_id='90001' AND role='director'").get()&&
      db.prepare('SELECT 1 FROM work_partner_demo WHERE id=1').get();
    if(!initialized)throw new Error('Pilot state must be empty');
  }else await seed();
  if(partnerDemo) migratePartnerCase(db);
} finally {
  db.close();
}

async function seed(){
  db.exec('BEGIN IMMEDIATE');
  for(const name of readdirSync('drizzle').filter(name=>/^\d+_.*\.sql$/.test(name)).sort()){
    if(name.startsWith('0008_')&&db.prepare("PRAGMA table_info('work_members')").all().some(col=>col.name==='requested_role'))continue;
    db.exec(readFileSync(join('drizzle',name),'utf8').replace(/CREATE TABLE (?!IF NOT EXISTS)/gi,'CREATE TABLE IF NOT EXISTS ').replace(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/gi,(_,unique)=>'CREATE '+(unique||'')+'INDEX IF NOT EXISTS '));
  }
  db.exec('CREATE TABLE IF NOT EXISTS work_password_accounts (telegram_id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, verifier TEXT NOT NULL, updated_at INTEGER NOT NULL)');
  const accounts={};
  for(const [id,role] of [['90001','director'],['90002','engineer'],['90003','manager']]){
    const demoDirector=partnerDemo&&role==='director';
    const login=demoDirector?'p1-demo':'pilot-'+role;
    const password=demoDirector?'P1-demo-2026!':randomBytes(24).toString('hex');
    const salt=randomBytes(24).toString('hex');
    db.prepare('INSERT INTO work_members(telegram_id,name,username,role,status,joined_at) VALUES(?,?,?,?,?,?)').run(id,demoDirector?'Учебный руководитель':login,'',role,'active',Date.now());
    db.prepare('INSERT INTO work_password_accounts VALUES(?,?,?,?,?)').run(id,login,salt,await passwordVerifier(password,salt),Date.now());
    accounts[role]={login,password};
  }
  if(partnerDemo){
    const fixture=JSON.parse(readFileSync('foundation/crm-fixture.json','utf8'));
    const at=new Date().toISOString();
    fixture.payload.inquiries.unshift({
      id:'86208c23-bad3-423a-b537-5a71ba31abe0',client:'ДЕМО · Окна у парка',phone:'',
      source:'ДЕМО',subject:'Окна для учебного шоурума',status:'Новое',callback:'',
      managerId:'tg-90003',createdBy:'telegram-secretary',createdAt:at,updatedAt:at,revision:1,
      creationKey:'partner-demo-inbox',history:[{id:'partner-demo-first-message',actorId:'demo',
        actorName:'Учебный клиент',at,text:'Нужно 3 окна для демонстрационного шоурума.',
        social:{hash:'partner-demo-inbox-message',names:[]}}],
    });
    db.prepare('INSERT INTO work_records (id,payload,version) VALUES (?,?,?)').run('p1',JSON.stringify(fixture.payload),fixture.version);
    db.exec('CREATE TABLE IF NOT EXISTS work_partner_demo (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, payload TEXT NOT NULL)');
    db.prepare('INSERT INTO work_partner_demo VALUES (1,1,?)').run(JSON.stringify(seedPartnerDemo()));
  }
  db.exec('COMMIT');
  if(!partnerDemo)console.log(JSON.stringify(accounts));
}
