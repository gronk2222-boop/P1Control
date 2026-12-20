import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {buildPartnerCase,partnerCaseId,partnerCaseVersion} from '../lib/partner-case.ts';
import {createDemoLead,seedPartnerDemo} from '../lib/partner-demo-model.ts';
import {migratePartnerCase} from '../foundation/seed-partner-case.mjs';

test('completed case links its 19 documents and accounts for every purchased unit',()=>{
 const dossier=buildPartnerCase(seedPartnerDemo());
 const ids=new Set(dossier.documents.map(doc=>doc.id));
 assert.equal(ids.size,19);
 for(const doc of dossier.documents){
  assert.ok(doc.parties.length>=2&&doc.lines.length>0&&Number.isFinite(Date.parse(doc.at)));
  assert.ok(doc.related.every(id=>ids.has(id)));
 }
 assert.equal(dossier.documents.filter(doc=>doc.title==='Счёт-фактура клиента').length,1);
 const stock=dossier.movements.filter(m=>m.orderId===partnerCaseId);
 for(const sku of new Set(stock.map(m=>m.sku))){
  const moves=stock.filter(m=>m.sku===sku);
  assert.ok(moves.some(m=>m.quantity>0)&&moves.some(m=>m.quantity<0));
  assert.equal(moves.reduce((sum,m)=>sum+m.quantity,0),0);
 }
 assert.equal(dossier.movements.filter(m=>!m.orderId&&m.quantity>0).length,2);
});

test('versioned upgrade keeps an existing lead, session account and original ledger across reruns',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(`
   CREATE TABLE work_records(id TEXT PRIMARY KEY, version INTEGER, payload TEXT);
   CREATE TABLE work_partner_demo(id INTEGER PRIMARY KEY, version INTEGER, payload TEXT);
   CREATE TABLE work_members(telegram_id TEXT PRIMARY KEY,name TEXT,username TEXT,role TEXT,status TEXT,joined_at INTEGER);
   CREATE TABLE work_password_accounts(telegram_id TEXT PRIMARY KEY,login TEXT);
   INSERT INTO work_password_accounts VALUES ('90001','p1-demo');
  `);
  db.exec(readFileSync(new URL('../drizzle/0004_short_magdalene.sql',import.meta.url),'utf8'));
  const crm=JSON.parse(readFileSync(new URL('../foundation/crm-fixture.json',import.meta.url),'utf8')).payload;
  const previous=seedPartnerDemo();
  const custom=createDemoLead(previous,{customer:'Свой учебный клиент',project:'Своя заявка',quantity:1},'2026-12-20T12:00:00Z','Менеджер');
  const ledger=JSON.stringify(previous);
  db.prepare('INSERT INTO work_records VALUES (?,12,?)').run('p1',JSON.stringify(crm));
  db.prepare('INSERT INTO work_partner_demo VALUES (1,7,?)').run(ledger);
  migratePartnerCase(db);
  migratePartnerCase(db);
  const old=db.prepare('SELECT version,payload FROM work_partner_demo').get();
  assert.equal(old.payload,ledger);
  assert.equal(old.version,7);
  assert.ok(JSON.parse(old.payload).orders.some(row=>row.id===custom.id));
  assert.equal(db.prepare('SELECT login FROM work_password_accounts').get().login,'p1-demo');
  const blob=db.prepare('SELECT version,payload FROM work_records').get();
  assert.equal(blob.version,13);
  const state=JSON.parse(blob.payload);
  assert.equal(state.orders.length,crm.orders.length+1);
  assert.equal(state.inquiries.filter(row=>row.orderId===partnerCaseId).length,1);
  assert.equal(state.payments.filter(row=>row.orderId===partnerCaseId).length,1);
  assert.equal(state.installationVisits.filter(row=>row.orderId===partnerCaseId).length,1);
  assert.equal(state.trips.filter(row=>row.orderId===partnerCaseId).length,2);
  assert.equal(db.prepare('SELECT version FROM work_partner_case').get().version,partnerCaseVersion);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM work_accounting_records').get().count,2);
 }finally{db.close();}
});
