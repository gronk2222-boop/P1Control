import type {AccountingData} from '../lib/accounting-shared.ts';
type SalesView={orders:(Parameters<typeof salesCards>[0][number]&{area:number})[];inquiries:InquiryRow[];tasks:Parameters<typeof salesCards>[2]};
type TestMessage={chat_id:number;text:string;protect_content:boolean;reply_markup:{inline_keyboard:{text:string;web_app:{url:string}}[][]}};
import {testDatabase,type TestDB} from './test-db.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign} from 'node:crypto';
import {verifyTelegramPublicData,TELEGRAM_PUBLIC_KEY} from '../lib/telegram.ts';
import {handleWork,type WorkConfig} from '../lib/work-api.ts';
import {matchesCallbackPeriod,type InquiryRow} from '../lib/inquiries-shared.ts';
import {groupContractArchive} from '../lib/contract-archive.ts';
import {salesCards,filterSales} from '../lib/sales-board.ts';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const publicHex=publicKey.export({type:'spki',format:'der'}).subarray(-32).toString('hex');
function signed(id:string,changes:Record<string,string>={},botId='99999'){
 const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:crypto.randomUUID(),user:JSON.stringify({id:Number(id),first_name:'Staff '+id,username:'staff_'+id}),...changes});
 const text=botId+':WebAppData\n'+[...p].filter(([k])=>k!=='hash'&&k!=='signature').sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 p.set('signature',sign(null,Buffer.from(text),privateKey).toString('base64url'));p.set('hash','0'.repeat(64));return p.toString();
}
const config:WorkConfig={teamReview:false,botId:'99999',ownerId:'10001',verify:(raw,botId,age)=>verifyTelegramPublicData(raw,botId,undefined,publicHex,age)};
function database(afterRead?:(sql:string)=>Promise<void>){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../drizzle/0001_silent_maria_hill.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('../drizzle/0002_great_bullseye.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('../drizzle/0003_rich_kulan_gath.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('../drizzle/0004_short_magdalene.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('../drizzle/0005_useful_groot.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('../drizzle/0007_tidy_nextwave.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('../drizzle/0008_staff_role_requests.sql',import.meta.url),'utf8'));
 return testDatabase(sqlite,afterRead);
}
function req(path:string,body?:unknown,token='',origin='https://crm.test'){
 return new Request('https://crm.test/api/work/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
}
async function call(db:TestDB,path:string,body?:unknown,token='',cfg=config){return handleWork(req(path,body,token),path.split('/'),db,cfg);}
async function login(db:TestDB,id:string){const r=await call(db,'auth',{initData:signed(id)});assert.equal(r.status,200,await r.clone().text());const data=await r.json() as {session:string};assert.match(r.headers.get('set-cookie')!,/HttpOnly; SameSite=None; Secure/);assert.equal(data.session.length,72);return data.session as string;}
async function approve(db:TestDB,owner:string,id:string,role='manager'){const r=await call(db,'approve',{telegramId:id,role},owner);assert.equal(r.status,200,await r.clone().text());}
async function accountantSession(db:TestDB,owner:string,id:string,phone='79'+id.padStart(9,'0')){
 await login(db,id);
 const cfg={...config,sms:{encryptionKey:notificationKey,fetch:async(url:unknown)=>Response.json(String(url).endsWith('/add')?{status:'OK',status_code:100,check_id:crypto.randomUUID(),call_phone:'+78005000001'}:{status:'OK',status_code:100,check_status:'401'})}};
 const approval=await call(db,'approve',{telegramId:id,role:'accountant',phone},owner);
 assert.equal(approval.status,200,await approval.clone().text());
 assert.equal((await call(db,'sms-settings',{apiId:'a'.repeat(32)},owner,cfg)).status,200);
 const start=await (await call(db,'call-auth-start',{phone},'',cfg)).json() as {challenge:string};
 const finish=await call(db,'call-auth-finish',{challenge:start.challenge},'',cfg);
 assert.equal(finish.status,200,await finish.clone().text());
 return finish.headers.get('set-cookie')!.split(';')[0].split('=')[1];
}
const object={title:'Test object',client:'Test client',address:'Test address',system:'Test system',quantity:2,area:24,due:'2026-11-15'};
// Baseline for tests of already handed-off objects; the handoff transition is tested separately below.
function executionFixture(db:TestDB,id:string){const row=db.sqlite.prepare('SELECT payload FROM work_records WHERE id=?').get('p1')!;const state=JSON.parse(row.payload as string);Object.assign(state.orders.find((o:{id:string})=>o.id===id)!,{executionStage:'Проектирование',stage:'Производство'});db.sqlite.prepare('UPDATE work_records SET payload=? WHERE id=?').run(JSON.stringify(state),'p1');}

test('The local object photo route rejects a foreign origin before opening the photo store',async()=>{
 const db=database();
 try{
  const path=['demo-object-photos','ДЕМО-001'];
  const form=new FormData();
  form.set('file',new File(['test upload'],'photo.jpg',{type:'image/jpeg'}));
  const result=await handleWork(new Request('http://127.0.0.1/api/work/'+path.map(encodeURIComponent).join('/'),{
   method:'POST',headers:{Origin:'https://example.invalid'},body:form,
  }),path,db,{botId:'',ownerId:'90001',partnerDemo:true});
  assert.equal(result.status,403);
  assert.equal(db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='work_partner_object_photos'").get(),undefined);
 }finally{db.sqlite.close();}
});

test('Contract archive keeps one counterparty tile, separate numbers, and attachments inside the correct contract',()=>{
 const common={kind:'supply_contract',source:'register',title:'Договор',counterparty:'Феникс'};
 const documents=[
  {...common,id:'register:a',number:'Р1011/26'},
  {...common,id:'register:b',number:'№ P1011-2026',counterparty:'ООО «ФЕНИКС»'},
  {...common,id:'register:c',number:'Р1110/26'},
  {...common,id:'register:d',number:'Р1011/26',kind:'montage_contract'},
  {...common,id:'register:e',number:'',title:'Договор поставки дверей'},
  {...common,id:'register:f',number:'Р1011/26',counterparty:'Вектор'},
  {...common,id:'register:g',kind:'appendix',parentId:'a',counterparty:''},
  {...common,id:'register:h',kind:'appendix',number:'Р1110/26'},
  {...common,id:'register:i',kind:'template',counterparty:''},
 ];
 const archive=groupContractArchive(documents);
 assert.deepEqual(archive.map(p=>p.name),['Вектор','Феникс','Шаблоны']);
 const phoenix=archive[1].groups;
 assert.equal(phoenix.length,4);
 const supply=phoenix.find(g=>g.kind==='supply_contract'&&g.number==='Р1011/26');
 assert.deepEqual(supply?.documents.map(d=>d.id),['register:a','register:b']);
 assert.deepEqual(supply?.annexes.map(d=>d.id),['register:g']);
 assert.deepEqual(phoenix.find(g=>g.number==='Р1110/26')?.annexes.map(d=>d.id),['register:h']);
 const ids=archive.flatMap(p=>p.groups.flatMap(g=>[...g.documents,...g.annexes].map(d=>d.id))).sort();
 assert.deepEqual(ids,documents.map(d=>d.id).sort());
});

test('Contract archive keeps invoices and acts with their explicit parent and does not match their own numbers or other parties',()=>{
 const contract={id:'register:contract',kind:'montage_contract',source:'register',title:'Договор',counterparty:'',number:'Р03/11/26'};
 const invoice={...contract,id:'register:invoice',kind:'invoice',counterparty:'ООО «Феникс»',parentId:'contract',number:'Р03/11/26-1'};
 const act={...invoice,id:'register:act',kind:'completion_act',counterparty:'Феникс',number:''};
 const unlinked={...invoice,id:'register:unlinked',parentId:'',number:contract.number};
 const [party]=groupContractArchive([contract,invoice,act,unlinked]);
 assert.equal(party.name,'Феникс');
 assert.deepEqual(party.groups[0].invoices,[invoice]);
 assert.deepEqual(party.groups[0].acts,[act]);
 assert.deepEqual(party.groups[1].invoices,[unlinked]);
 const mismatched=groupContractArchive([{...contract,counterparty:'Вектор'},invoice]);
 assert.deepEqual(mismatched.find(p=>p.name==='Вектор')?.groups[0].invoices,[]);
 assert.deepEqual(mismatched.find(p=>p.name==='Феникс')?.groups[0].invoices,[invoice]);
});

test('Browser code requires an approved session, stores only a hash and transfers the exact account without extending its expiry',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),pending=await login(db,'10002');
  assert.equal((await call(db,'browser-code',{})).status,401);assert.equal((await call(db,'browser-code',{},pending)).status,403);
  assert.equal((await call(db,'browser-code',{telegramId:'10002'},owner)).status,400);
  const result=await (await call(db,'browser-code',{},owner)).json() as {code:string};assert.match(result.code,/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
  const saved=db.sqlite.prepare('SELECT * FROM work_browser_codes').get() as {telegram_id:string;expires:number};assert.equal(saved.telegram_id,'10001');assert.doesNotMatch(JSON.stringify(saved),new RegExp(result.code.replace(/-/g,'')));assert.ok(saved.expires<=Date.now()+300000);
  const parentExpires=db.sqlite.prepare('SELECT expires FROM work_sessions WHERE telegram_id=? ORDER BY expires DESC LIMIT 1').get('10001')!.expires;
  const response=await call(db,'browser-auth',{code:result.code.toLowerCase().replace(/-/g,' ')});assert.equal(response.status,200,await response.clone().text());const loginResult=await response.json() as {member:{telegramId:string};isOwner:boolean;session:string};assert.equal(loginResult.member.telegramId,'10001');assert.equal(loginResult.isOwner,true);assert.notEqual(loginResult.session,owner);const appCookie=response.headers.get('set-cookie')!;
  assert.match(appCookie,/^__Host-p1_app=[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=[1-9]\d*; Secure$/);
  const coldStart=new Request('https://crm.test/api/work/me',{headers:{cookie:appCookie.split(';')[0]+'; __Host-p1_work=old'}});
  const reopened=await handleWork(coldStart,['me'],db,config);
  assert.equal(reopened.status,200);
  assert.equal((await reopened.json() as {isOwner:boolean}).isOwner,true);
  assert.equal(db.sqlite.prepare('SELECT MAX(expires) AS expires FROM work_sessions WHERE telegram_id=?').get('10001')!.expires,parentExpires);
  assert.equal((await call(db,'browser-auth',{code:result.code})).status,401);assert.equal((await call(db,'overview',undefined,loginResult.session)).status,200);
 }finally{db.sqlite.close()}
});
test('New browser codes revoke older codes, expiry and source logout block redemption, and cross-origin requests do not consume a code',async()=>{
 const db=database();try{
  const owner=await login(db,'10001');const first=await (await call(db,'browser-code',{},owner)).json() as {code:string},second=await (await call(db,'browser-code',{},owner)).json() as {code:string};
  assert.equal((await call(db,'browser-auth',{code:first.code})).status,401);
  assert.equal((await handleWork(req('browser-auth',{code:second.code},'','https://evil.test'),['browser-auth'],db,config)).status,403);
  assert.equal((await call(db,'browser-auth',{code:second.code,role:'director'})).status,400);
  db.sqlite.prepare('UPDATE work_browser_codes SET expires=0').run();assert.equal((await call(db,'browser-auth',{code:second.code})).status,401);
  const fresh=await (await call(db,'browser-code',{},owner)).json() as {code:string};await call(db,'logout',{},owner);assert.equal((await call(db,'browser-auth',{code:fresh.code})).status,401);
 }finally{db.sqlite.close()}
});
test('Browser redemption checks the current role and revocation, never granting access from a phone or an old approval',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),employee=await login(db,'10002');await approve(db,owner,'10002','engineer');
  const code=await (await call(db,'browser-code',{},employee)).json() as {code:string};await approve(db,owner,'10002','manager');
  const r=await call(db,'browser-auth',{code:code.code});assert.equal(r.status,200);const web=await r.json() as {member:{role:string;telegramId:string};isOwner:boolean;session:string};assert.equal(web.member.role,'manager');assert.equal(web.member.telegramId,'10002');assert.equal(web.isOwner,false);
  const revoked=await (await call(db,'browser-code',{},employee)).json() as {code:string};await call(db,'revoke',{telegramId:'10002'},owner);assert.equal((await call(db,'browser-auth',{code:revoked.code})).status,401);assert.equal((await call(db,'overview',undefined,web.session)).status,401);
  assert.equal((await call(db,'browser-auth',{code:'79000000035'})).status,401);
 }finally{db.sqlite.close()}
});
test('Concurrent browser redemption consumes one code and creates exactly one additional session',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),code=await (await call(db,'browser-code',{},owner)).json() as {code:string};
  const responses=await Promise.all([call(db,'browser-auth',{code:code.code}),call(db,'browser-auth',{code:code.code})]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,401]);assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_sessions').get()!.n,2);assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_browser_codes').get()!.n,0);
 }finally{db.sqlite.close()}
});


test('Workshop contacts persist, respect revision conflicts and do not grant CRM access',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004'),manager=await login(db,'10002');await approve(db,owner,'10004','engineer');await approve(db,owner,'10002','manager');
  const contact={id:crypto.randomUUID(),revision:0,name:'Иванов Иван Иванович',position:'Сборщик',phone:'+79000000001',additionalPhone:'+79000000002',email:'worker@example.test',active:true};
  assert.equal((await call(db,'workshop-contact-save',contact,manager)).status,403);
  assert.equal((await call(db,'workshop',undefined,manager)).status,403);
  assert.equal((await call(db,'workshop-contact-save',{...contact,email:'bad'},owner)).status,400);
  assert.equal((await call(db,'workshop-contact-save',contact,engineer)).status,200);
  const list=await (await call(db,'workshop',undefined,engineer)).json() as {canManage:boolean;contacts:{phone:string;additionalPhone:string;email:string}[]};assert.equal(list.canManage,true);assert.equal(list.contacts[0].phone,contact.phone);assert.equal(list.contacts[0].additionalPhone,contact.additionalPhone);assert.equal(list.contacts[0].email,contact.email);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_members').get()!.n,3);
  assert.equal((await call(db,'workshop-contact-save',contact,owner)).status,409);
  assert.equal((await call(db,'workshop-contact-save',{...contact,revision:1,active:false},owner)).status,200);
  assert.equal((await (await call(db,'workshop',undefined,engineer)).json() as {contacts:{active:boolean}[]}).contacts[0].active,false);
  assert.equal((await (await call(db,'workshop',undefined,owner)).json() as {contacts:{active:boolean}[]}).contacts[0].active,false);
 }finally{db.sqlite.close();}
});
test('Engineering montage view joins only assigned objects and visits, without invoices, files or finance',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004');await approve(db,owner,'10004','engineer');
  const {id}=await (await call(db,'create',{...object,phone:'+79000000003',engineerId:'tg-10004'},owner)).json() as {id:string};executionFixture(db,id);
  await login(db,'10014');await approve(db,owner,'10014','engineer');
  const other=await (await call(db,'create',{...object,title:'Foreign object',phone:'+79000000004',engineerId:'tg-10014'},owner)).json() as {id:string};
  const row=db.sqlite.prepare('SELECT payload FROM work_records WHERE id=?').get('p1')!;const state=JSON.parse(row.payload as string);
  const profileId=crypto.randomUUID();state.installerProfiles=[{id:profileId,name:'Бригада',phone:'+79000000005',car:'Автомобиль',legalStatus:'ИП',telegramActorId:'',notes:'',revision:1,taxId:'SECRET_TAX',account:'SECRET_BANK'}];
  state.installationVisits=[id,other.id].map((orderId,i)=>({id:crypto.randomUUID(),profileId,orderId,start:'2026-11-16T09:00:00Z',end:'2026-11-16T10:00:00Z',address:i?'Foreign address':object.address,instructions:'Монтаж',status:'planned',revision:1}));
  state.installerInvoices=[{id:crypto.randomUUID(),profileId,orderId:id,amount:1234567}];db.sqlite.prepare('UPDATE work_records SET payload=? WHERE id=?').run(JSON.stringify(state),'p1');
  const montage=await (await call(db,'installation-objects',undefined,engineer)).json() as {objects:{id:string;phone:string;visits:{installerPhone:string}[]}[]};assert.equal(montage.objects.length,1);assert.equal(montage.objects[0].id,id);assert.equal(montage.objects[0].phone,'+79000000003');assert.equal(montage.objects[0].visits[0].installerPhone,'');assert.doesNotMatch(JSON.stringify(montage),/Foreign|SECRET_|1234567/);
  const installers=await (await call(db,'installation-work',undefined,engineer)).json() as {profiles:{phone:string}[];visits:unknown[];files:unknown[];invoices:unknown[];canManage:boolean;canFinance:boolean};assert.equal(installers.profiles[0].phone,'+79000000005');assert.equal(installers.visits.length,1);assert.deepEqual(installers.files,[]);assert.deepEqual(installers.invoices,[]);assert.equal(installers.canManage,true);assert.equal(installers.canFinance,false);assert.doesNotMatch(JSON.stringify(installers),/SECRET_|1234567|Foreign/);
  assert.equal((await call(db,'installer-save',{},engineer)).status,403);
  const visit={...visitInput(profileId,id),kind:'measurement'};

  assert.equal((await call(db,'visit-save',{...visit,orderId:other.id},engineer)).status,404);
  assert.equal((await call(db,'visit-save',visit,engineer)).status,200);
  assert.equal((await call(db,'visit-result',{id:visit.id,revision:0,result:'Проём 2100 × 1500'},engineer)).status,200);
  assert.equal((await call(db,'visit-result',{id:visit.id,revision:0,result:'Старая версия'},engineer)).status,409);
  const measured=await (await call(db,'installation-work',undefined,engineer)).json() as {visits:{id:string;result:string;revision:number}[]};
  const saved=measured.visits.find((v:{id:string})=>v.id===visit.id)!;
  assert.equal(saved.result,'Проём 2100 × 1500');assert.equal(saved.revision,1);
  const cfg={...config,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const report=await handleWork(accountingFileRequest(engineer,'measurement_document',visit.id,'measurements.xlsx','field notes'),['measurement-file-upload'],db,cfg);
  assert.equal(report.status,200,await report.clone().text());
  const {id:fileId}=await report.json() as {id:string};
  assert.equal(await (await call(db,'measurement-file/'+fileId,undefined,engineer,cfg)).text(),'field notes');
  assert.equal((await call(db,'revoke',{telegramId:'10004'},owner)).status,200);assert.equal((await call(db,'installation-objects',undefined,engineer)).status,401);
 }finally{db.sqlite.close();}
});

test('Ed25519 verifies the signed user and exact bot, rejecting tampering, duplicates, stale data and production-key substitution',async()=>{
 const raw=signed('10001');assert.equal((await verifyTelegramPublicData(raw,'99999',undefined,publicHex)).telegramId,'10001');
 await assert.rejects(()=>verifyTelegramPublicData(raw,'99998',undefined,publicHex));await assert.rejects(()=>verifyTelegramPublicData(raw,'99999',undefined,TELEGRAM_PUBLIC_KEY));
 await assert.rejects(()=>verifyTelegramPublicData(raw.replace('10001','10002'),'99999',undefined,publicHex));await assert.rejects(()=>verifyTelegramPublicData(raw+'&auth_date=1','99999',undefined,publicHex));
 await assert.rejects(()=>verifyTelegramPublicData(signed('10001',{auth_date:String(Math.floor(Date.now()/1000)-301)}),'99999',undefined,publicHex));
 await assert.rejects(()=>verifyTelegramPublicData(signed('10001',{auth_date:String(Math.floor(Date.now()/1000)+31)}),'99999',undefined,publicHex));
 const bad=new URLSearchParams(signed('10001'));bad.set('signature','bad');await assert.rejects(()=>verifyTelegramPublicData(bad.toString(),'99999',undefined,publicHex));
});
test('Production refuses preview login, unauthenticated access, missing config, forged cookie and cross-origin authentication',async()=>{
 const db=database();try{
  assert.equal((await call(db,'overview')).status,401);
  assert.equal((await call(db,'auth',{previewId:'owner'})).status,400);
  assert.equal((await call(db,'auth',{initData:signed('10001'),role:'director'})).status,400);
  assert.equal((await call(db,'auth',{initData:signed('10001')},'',{...config,ownerId:''})).status,503);
  assert.equal((await handleWork(req('auth',{initData:signed('10001')},'','https://evil.test'),['auth'],db,config)).status,403);
  const request=req('overview');request.headers.set('cookie','__Host-p1_work='+'a'.repeat(72));assert.equal((await handleWork(request,['overview'],db,config)).status,401);
  assert.equal((await call(db,'auth',{initData:'not-signed'})).status,401);
  assert.equal((await call(db,'open-session',{role:'director'})).status,400);
 }finally{db.sqlite.close();}
});
test('Open cabinets require an explicit flag, never grant isOwner, and keep role ACL read-only',async()=>{
 const db=database();const open={...config,openCabinets:true as const};try{
  assert.equal((await call(db,'open-session',{role:'director'})).status,400);
  assert.deepEqual(await (await call(db,'status')).json(),{configured:true,preview:false});
  const status=await (await call(db,'status',undefined,'',open)).json() as {configured:boolean;openCabinets:boolean;actors:{role:string}[]};
  assert.equal(status.configured,true);assert.equal(status.openCabinets,true);assert.ok(status.actors.some(actor=>actor.role==='installer'));
  assert.equal((await call(db,'overview',undefined,'',open)).status,401);
  assert.equal((await call(db,'open-session',{role:'unknown'},'',open)).status,400);
  const director=await call(db,'open-session',{role:'director'},'',open);assert.equal(director.status,200,await director.clone().text());
  const directorSession=(await director.json() as {session:string;member:{role:string;id:string};isOwner:boolean});
  assert.equal(directorSession.member.role,'director');assert.equal(directorSession.isOwner,false);assert.equal(directorSession.member.id,'tg-91001');assert.equal(directorSession.session.length,72);
  assert.equal((await call(db,'overview',undefined,directorSession.session,open)).status,200);
  assert.equal((await call(db,'team',undefined,directorSession.session,open)).status,403);
  assert.equal((await call(db,'foundation-session',undefined,directorSession.session,open)).status,403);
  assert.equal((await call(db,'foundation-session',undefined,directorSession.session)).status,403);
  assert.equal((await call(db,'approve',{telegramId:'10002',role:'manager'},directorSession.session,open)).status,403);
  const manager=await call(db,'open-session',{role:'manager'},'',open);assert.equal(manager.status,200);
  const managerSession=(await manager.json() as {session:string;member:{role:string};isOwner:boolean});
  assert.equal(managerSession.member.role,'manager');assert.equal(managerSession.isOwner,false);
  assert.equal((await call(db,'create',{title:'X',client:'Y',address:'Z',system:'S',quantity:1,area:1,due:'2026-11-15'},managerSession.session,open)).status,403);
  assert.equal((await call(db,'open-session',{role:'engineer'},'',{...config,preview:true})).status,400);
 }finally{db.sqlite.close();}
});
test('Signed identity is consumed exactly once and role does not come from username or body',async()=>{
 const db=database();try{
  const raw=signed('10002',{user:JSON.stringify({id:10002,first_name:'Director',username:'owner'})});
  const first=await call(db,'auth',{initData:raw});assert.equal(first.status,200);const data=await first.json() as {member:{role:string};isOwner:boolean;session:string};assert.equal(data.member.role,'pending');assert.equal(data.isOwner,false);
  assert.equal((await call(db,'auth',{initData:raw})).status,409);
  assert.equal((await call(db,'overview',undefined,data.session)).status,403);
  assert.equal((await call(db,'team',undefined,data.session)).status,403);
  assert.equal((await call(db,'approve',{telegramId:'10002',role:'director'},data.session)).status,403);
 }finally{db.sqlite.close();}
});
test('Only the configured owner approves roles; revoke takes effect on existing sessions and cannot be undone by re-login',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),employee=await login(db,'10002');await approve(db,owner,'10002');
  assert.equal((await call(db,'overview',undefined,employee)).status,200);
  assert.equal((await call(db,'approve',{telegramId:'10002',role:'director'},owner)).status,400);
  assert.equal((await call(db,'revoke',{telegramId:'10001'},owner)).status,400);
  assert.equal((await call(db,'revoke',{telegramId:'10002'},owner)).status,200);
  assert.equal((await call(db,'overview',undefined,employee)).status,401);
  assert.equal((await call(db,'auth',{initData:signed('10002')})).status,403);
 }finally{db.sqlite.close();}
});
test('Reload resumes only the same signed Telegram account and does not reuse a different account session',async()=>{
 const db=database();try{
  const raw=signed('10001');const first=await (await call(db,'auth',{initData:raw})).json() as {session:string};
  const same=await call(db,'auth',{initData:raw},first.session);assert.equal(same.status,200);assert.equal((await same.json() as {member:{telegramId:string}}).member.telegramId,'10001');
  const employee=await login(db,'10002');assert.equal((await call(db,'auth',{initData:raw},employee)).status,409);
  const next=await call(db,'auth',{initData:signed('10002')},first.session);assert.equal(next.status,200);const member=await next.json() as {member:{telegramId:string;status:string};isOwner:boolean};assert.equal(member.member.telegramId,'10002');assert.equal(member.isOwner,false);assert.equal(member.member.status,'pending');
 }finally{db.sqlite.close();}
});
test('Working database starts empty and shares assigned records across approved accounts without demo seed',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),m1=await login(db,'10002'),m2=await login(db,'10003');await approve(db,owner,'10002');await approve(db,owner,'10003');
  const initial=await (await call(db,'overview',undefined,owner)).json() as {orders:unknown[]};assert.deepEqual(initial.orders,[]);assert.doesNotMatch(JSON.stringify(initial),/D-1001|Сосны|Демо|Вымышлен/);
  const result=await call(db,'create',{...object,managerId:'tg-10002'},owner);assert.equal(result.status,200);const {id}=await result.json() as {id:string};
  const a=await (await call(db,'overview',undefined,m1)).json() as {orders:{id:string}[]},b=await (await call(db,'overview',undefined,m2)).json() as {orders:unknown[]};assert.equal(a.orders[0].id,id);assert.equal(b.orders.length,0);
  assert.equal((await call(db,'commercial',{orderId:id,quote:100,contract:100,revision:1},m2)).status,404);
  assert.equal((await call(db,'create',{...object,managerId:'tg-10003'},m1)).status,403);
  assert.equal((await call(db,'create',{...object,engineerId:'tg-10002'},owner)).status,400);
 }finally{db.sqlite.close();}
});
test('Assigned technical roles receive no client, payment, quote, cost or competing staff data',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004');await approve(db,owner,'10004','engineer');
  const {id}=await (await call(db,'create',{...object,engineerId:'tg-10004'},owner)).json() as {id:string};executionFixture(db,id);
  assert.equal((await call(db,'commercial',{orderId:id,quote:950000,contract:1000000,revision:1},owner)).status,200);
  const r=await call(db,'overview',undefined,engineer),data=await r.json() as {orders:{address:string}[];staff:unknown[];payments:unknown[]};assert.equal(data.orders.length,1);assert.deepEqual(data.staff,[]);assert.deepEqual(data.payments,[]);assert.equal(data.orders[0].address,object.address);
  assert.doesNotMatch(JSON.stringify(data),/950000|1000000|Test client|"cost"|"profit"|"contract"|"paid"|"quote"/);
  assert.equal((await call(db,'payment',{orderId:id,amount:1,requestId:crypto.randomUUID(),revision:2},engineer)).status,403);
  assert.equal((await call(db,'backup',undefined,engineer)).status,403);
  assert.equal((await call(db,'task',{orderId:id,text:'Check dimensions',revision:2},engineer)).status,200);
 }finally{db.sqlite.close();}
});
test('Payment ledger is idempotent and revision conflict prevents two simultaneous entries',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),accountant=await accountantSession(db,owner,'10005');
  const {id}=await (await call(db,'create',object,owner)).json() as {id:string};assert.equal((await call(db,'commercial',{orderId:id,quote:1000,contract:1000,revision:1},owner)).status,200);
  const body={orderId:id,amount:300,requestId:crypto.randomUUID(),revision:2};assert.equal((await call(db,'payment',body,accountant)).status,200);assert.equal((await call(db,'payment',body,accountant)).status,200);
  const data=await (await call(db,'overview',undefined,owner)).json() as {orders:{paid:number}[];payments:unknown[]};assert.equal(data.orders[0].paid,300);assert.equal(data.payments.length,1);
  const results=await Promise.all([call(db,'payment',{...body,amount:100,revision:3,requestId:crypto.randomUUID()},accountant),call(db,'payment',{...body,amount:200,revision:3,requestId:crypto.randomUUID()},accountant)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const current=await (await call(db,'overview',undefined,owner)).json() as {payments:{amount:number}[];orders:{paid:number}[];audit:{action:string;result:string}[]};assert.equal(current.payments.length,2);assert.equal(current.orders[0].paid,current.payments.reduce((s:number,x:{amount:number})=>s+x.amount,0));assert.doesNotMatch(JSON.stringify(current.audit.map((a:{action:string;result:string})=>({action:a.action,result:a.result}))),/300|1000|amount|contract|paid/);
 }finally{db.sqlite.close();}
});
test('Full handoff requires readiness and installation report; backup excludes sessions and login signatures',async()=>{
 const db=database();try{
  const owner=await login(db,'10001');const {id}=await (await call(db,'create',object,owner)).json() as {id:string};
  for(const [i,stage] of ['Подготовка КП','Согласование','Производство'].entries())assert.equal((await call(db,'status',{orderId:id,stage,revision:i+1},owner)).status,200);
  assert.equal((await call(db,'status',{orderId:id,stage:'Монтаж',revision:4},owner)).status,409);
  assert.equal((await call(db,'readiness',{orderId:id,value:100,revision:4},owner)).status,200);
  assert.equal((await call(db,'status',{orderId:id,stage:'Монтаж',revision:5},owner)).status,409);
  assert.equal((await call(db,'commercial',{orderId:id,quote:100,contract:100,revision:5},owner)).status,200);
  assert.equal((await call(db,'payment',{orderId:id,amount:100,requestId:crypto.randomUUID(),revision:6},owner)).status,200);
  await completePack(db,id,owner,7);
  assert.equal((await call(db,'shipment-release',{orderId:id,revision:11},owner)).status,200);
  assert.equal((await call(db,'status',{orderId:id,stage:'Монтаж',revision:12},owner)).status,200);
  assert.equal((await call(db,'status',{orderId:id,stage:'Завершён',revision:13},owner)).status,409);
  const backup=await call(db,'backup',undefined,owner);assert.equal(backup.status,200);assert.doesNotMatch(await backup.text(),/token_hash|signature_hash|replayKey|session/);
 }finally{db.sqlite.close();}
});
test('Working marketplace is empty, uses approved real profiles and shares one CRM handoff without demo content',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),customer=await login(db,'10006'),partner=await login(db,'10007');
  await approve(db,owner,'10002','manager');await approve(db,owner,'10006','customer');await approve(db,owner,'10007','partner');
  const empty=await (await call(db,'marketplace',undefined,owner)).json() as {requests:unknown[]};assert.deepEqual(empty.requests,[]);
  const created=await (await call(db,'market-create',{kind:'portal',region:'Москва',quantity:2,area:24,due:'2026-11-15'},customer)).json() as {id:string};
  assert.ok(created.id);assert.equal((await call(db,'marketplace',undefined,manager)).status,200);
  const result=await (await call(db,'market-respond',{requestId:created.id,amount:750000,days:10,revision:1},partner)).json() as {responses:{id:string}[]};assert.equal(result.responses.length,1);
  const chosen=await call(db,'market-select',{requestId:created.id,responseId:result.responses[0].id,revision:2},customer);assert.equal(chosen.status,200);
  const objects=await (await call(db,'overview',undefined,manager)).json() as {orders:{quote:number;client:string;address:string}[]};assert.equal(objects.orders.length,1);assert.equal(objects.orders[0].quote,750000);assert.equal(objects.orders[0].client,'Staff 10006');assert.equal(objects.orders[0].address,'Москва');
  assert.doesNotMatch(JSON.stringify(objects),/демо|demo|Вымышлен|Сосны|Тестовый|manager-a|installer-other/i);
  const outsider=await (await call(db,'overview',undefined,partner)).json() as {orders:unknown[];payments:unknown[]};assert.deepEqual(outsider.orders,[]);assert.deepEqual(outsider.payments,[]);
 }finally{db.sqlite.close();}
});
test('Logout invalidates the session and clears its browser cookie',async()=>{
 const db=database();try{const owner=await login(db,'10001');const r=await call(db,'logout',{},owner);assert.equal(r.status,200);assert.match(r.headers.get('set-cookie')!,/Max-Age=0/);assert.equal((await call(db,'overview',undefined,owner)).status,401);}finally{db.sqlite.close();}
});

test('A tab using a staff password cannot resume a different account and switching clears stale browser sessions',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),staff=await login(db,'10002');
  await approve(db,owner,'10002','manager');
  assert.equal((await call(db,'password-settings',{login:'example.manager',password:'synthetic-test-password'},staff)).status,200);
  const loginResponse=await call(db,'password-auth',{login:'example.manager',password:'synthetic-test-password'});
  assert.equal(loginResponse.status,200);
  const loginResult=await loginResponse.json() as {member:{id:string}};
  const staffCookie=loginResponse.headers.get('set-cookie')!.split(';')[0];
  const overview=(cookie:string)=>handleWork(new Request('https://crm.test/api/work/overview',{headers:{cookie,'X-P1-Expected-Member':loginResult.member.id}}),['overview'],db,config);
  assert.equal(((await (await overview(staffCookie)).json() as {actor:{role:string}})).actor.role,'manager');
  assert.equal((await overview('__Host-p1_work='+owner)).status,401);
  const roster=await (await call(db,'team',undefined,owner)).json() as {members:{id:string;hasPasswordLogin:boolean}[]};
  const staffRow=roster.members.find((row:{id:string})=>row.id===loginResult.member.id)!;
  assert.equal(staffRow.hasPasswordLogin,true);
  assert.doesNotMatch(JSON.stringify(roster),/example\.manager|synthetic-test-password/);
  const logout=req('logout',{},owner);logout.headers.set('cookie',staffCookie);
  assert.equal((await handleWork(logout,['logout'],db,config)).status,200);
  assert.equal((await overview(staffCookie)).status,401);
  assert.equal((await call(db,'me',undefined,owner)).status,401);
  assert.equal((await call(db,'logout',{},owner)).status,200);
 }finally{db.sqlite.close();}
});

test('New working CRM keeps sales and execution independent and creates real next actions without duplicate handoffs',async()=>{
 const db=database();try{
  const owner=await login(db,'10001');
  const created=await call(db,'create',{...object,phone:'+7 900 000-00-00',email:'client@example.test',source:'Сайт'},owner);assert.equal(created.status,200);const {id}=await created.json() as {id:string};
  let data=await (await call(db,'overview',undefined,owner)).json() as {orders:{salesStage:string;executionStage:string;phone:string;revision:number}[];tasks:unknown[];summary:{withoutTasks:number}};
  assert.equal(data.orders[0].salesStage,'Новая заявка');assert.equal(data.orders[0].executionStage,'Не запущено');assert.equal(data.orders[0].phone,'+7 900 000-00-00');assert.equal(data.tasks.length,1);assert.equal(data.summary.withoutTasks,0);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'sales',stage:'Выиграна',revision:1},owner)).status,409);
  assert.equal((await call(db,'commercial',{orderId:id,quote:500,contract:500,revision:1},owner)).status,200);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'sales',stage:'Выиграна',revision:2},owner)).status,200);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Проектирование',revision:3},owner)).status,200);
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:{salesStage:string;executionStage:string;phone:string;revision:number}[];tasks:unknown[];summary:{withoutTasks:number}};assert.equal(data.orders[0].salesStage,'Выиграна');assert.equal(data.orders[0].executionStage,'Проектирование');const n=data.tasks.length;
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Проектирование',revision:4},owner)).status,200);
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:{salesStage:string;executionStage:string;phone:string;revision:number}[];tasks:unknown[];summary:{withoutTasks:number}};assert.equal(data.tasks.length,n);assert.equal(data.orders[0].revision,4);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Доставка',revision:4},owner)).status,409);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'sales',stage:'КП отправлено',revision:1},owner)).status,409);
 }finally{db.sqlite.close()}
});

test('Task assignment obeys order membership, retries are idempotent and completion requires a result with a fresh revision',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),other=await login(db,'10003'),engineer=await login(db,'10004');
  await approve(db,owner,'10002');await approve(db,owner,'10003');await approve(db,owner,'10004','engineer');
  const {id}=await (await call(db,'create',{...object,managerId:'tg-10002',engineerId:'tg-10004'},owner)).json() as {id:string};executionFixture(db,id);
  const task={id:crypto.randomUUID(),orderId:id,title:'Проверить чертежи',due:'2026-10-26T10:00:00+03:00',assigneeId:'tg-10004',revision:1};
  assert.equal((await call(db,'task-create',{...task,assigneeId:'tg-10003'},manager)).status,403);
  assert.equal((await call(db,'task-create',task,other)).status,404);
  assert.equal((await call(db,'task-create',task,manager)).status,200);assert.equal((await call(db,'task-create',task,manager)).status,200);
  assert.equal((await call(db,'task-create',{...task,title:'Другой текст'},manager)).status,409);
  let data=await (await call(db,'overview',undefined,engineer)).json() as {tasks:{title:string;due:string;id:string;status:string;result:string}[];orders:{phone:string;contract:number}[];timeline:{action:string}[]};assert.equal(data.tasks.length,1);assert.equal(data.tasks[0].title,'Проверить чертежи');assert.equal(data.orders[0].phone,undefined);assert.equal(data.orders[0].contract,undefined);
  assert.equal((await call(db,'task-create',{...task,id:crypto.randomUUID(),revision:2,assigneeId:'tg-10002'},engineer)).status,403);
  assert.equal((await call(db,'task-complete',{orderId:id,taskId:task.id,taskRevision:1,revision:2,result:''},engineer)).status,400);
  const reschedule={orderId:id,taskId:task.id,taskRevision:1,revision:2,due:'2026-10-27T11:30:00+03:00'};
  assert.equal((await call(db,'task-reschedule',reschedule,other)).status,404);
  assert.equal((await call(db,'task-reschedule',{...reschedule,due:'invalid'},engineer)).status,400);
  assert.equal((await call(db,'task-reschedule',reschedule,engineer)).status,200);
  assert.equal((await call(db,'task-reschedule',reschedule,engineer)).status,409);
  data=await (await call(db,'overview',undefined,engineer)).json() as {tasks:{title:string;due:string;id:string;status:string;result:string}[];orders:{phone:string;contract:number}[];timeline:{action:string}[]};
  assert.equal(data.tasks[0].due,'2026-10-27T08:30:00.000Z');
  assert.equal(data.timeline[0].action,'task-reschedule');
  const complete={orderId:id,taskId:task.id,taskRevision:2,revision:3,result:'Геометрия проверена, чертежи согласованы'};
  assert.equal((await call(db,'task-complete',complete,engineer)).status,200);assert.equal((await call(db,'task-complete',complete,engineer)).status,409);
  data=await (await call(db,'overview',undefined,manager)).json() as {tasks:{title:string;due:string;id:string;status:string;result:string}[];orders:{phone:string;contract:number}[];timeline:{action:string}[]};assert.equal(data.tasks.filter((t:{id:string})=>t.id===task.id).length,1);assert.equal(data.tasks.find((t:{id:string})=>t.id===task.id)!.status,'done');assert.match(data.tasks.find((t:{id:string})=>t.id===task.id)!.result,/Геометрия/);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'sales',stage:'Договор',revision:4},engineer)).status,403);
 }finally{db.sqlite.close()}
});

test('Task dates, contact updates and timeline are validated; legacy records keep their original data',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),other=await login(db,'10003');await approve(db,owner,'10003');
  const {id}=await (await call(db,'create',object,owner)).json() as {id:string};
  assert.equal((await call(db,'details',{orderId:id,email:'not-an-email',revision:1},owner)).status,400);
  assert.equal((await call(db,'task-create',{orderId:id,id:crypto.randomUUID(),title:'Срок',due:'yesterday',assigneeId:'tg-10001',revision:1},owner)).status,400);
  assert.equal((await call(db,'note',{orderId:id,text:'Обратная связь клиента',revision:1},other)).status,404);
  assert.equal((await call(db,'note',{orderId:id,text:'Замер согласован на вторник',revision:1},owner)).status,200);
  assert.equal((await call(db,'details',{orderId:id,email:'client@example.test',priority:'high',revision:2},owner)).status,200);
  let data=await (await call(db,'overview',undefined,owner)).json() as {orders:{email:string;priority:string;salesStage:string;client:string}[];timeline:{result:string}[];summary:{withoutTasks:number};tasks:unknown[]};assert.equal(data.orders[0].email,'client@example.test');assert.equal(data.orders[0].priority,'high');assert.ok(data.timeline.some((e:{result:string})=>e.result==='Замер согласован на вторник'));
  const row=db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!,stored=JSON.parse(row.payload as string);delete stored.orders[0].salesStage;delete stored.orders[0].executionStage;delete stored.tasks;
  db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify(stored));
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:{email:string;priority:string;salesStage:string;client:string}[];timeline:{result:string}[];summary:{withoutTasks:number};tasks:unknown[]};assert.equal(data.orders[0].salesStage,'Новая заявка');assert.equal(data.orders[0].client,object.client);assert.equal(data.summary.withoutTasks,1);assert.deepEqual(data.tasks,[]);
  const backup=await (await call(db,'backup',undefined,owner)).json() as {records:{orders:{email:string;title:string}[]}};assert.equal(backup.records.orders[0].email,'client@example.test');assert.equal(backup.records.orders[0].title,object.title);
 }finally{db.sqlite.close()}
});

test('Responsibility transfer moves open tasks and director can close a supply order with an acceptance report',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),m1=await login(db,'10002'),m2=await login(db,'10003');await approve(db,owner,'10002');await approve(db,owner,'10003');
  const {id}=await (await call(db,'create',{...object,managerId:'tg-10002'},owner)).json() as {id:string};
  assert.equal((await call(db,'assign',{orderId:id,managerId:'tg-10003',revision:1},owner)).status,200);
  const old=await (await call(db,'overview',undefined,m1)).json() as {orders:unknown[];tasks:unknown[]},next=await (await call(db,'overview',undefined,m2)).json() as {tasks:{assigneeId:string}[]};
  assert.equal(old.orders.length,0);assert.equal(old.tasks.length,0);assert.equal(next.tasks[0].assigneeId,'tg-10003');
  assert.equal((await call(db,'acceptance',{orderId:id,text:'Поставка принята заказчиком',revision:2},m2)).status,403);
  assert.equal((await call(db,'readiness',{orderId:id,value:100,revision:2},owner)).status,200);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Завершено',revision:3},owner)).status,409);
  assert.equal((await call(db,'acceptance',{orderId:id,text:'Поставка принята заказчиком, монтаж выполняет заказчик',revision:3},owner)).status,200);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Завершено',revision:4},owner)).status,409);
  assert.equal((await call(db,'commercial',{orderId:id,quote:100,contract:100,revision:4},owner)).status,200);
  assert.equal((await call(db,'payment',{orderId:id,amount:100,requestId:crypto.randomUUID(),revision:5},owner)).status,200);
  await completePack(db,id,owner,6);
  assert.equal((await call(db,'shipment-release',{orderId:id,revision:10},owner)).status,200);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Завершено',revision:11},owner)).status,409);
  const accounting=await(await call(db,'accounting',undefined,owner)).json() as {objects:{fingerprint:string}[]};
  await call(db,'accounting-writeoff',{orderId:id,revision:11,fingerprint:accounting.objects[0].fingerprint},owner);
  const act={...accountingDoc('act'),orderId:id};
  await call(db,'accounting-record-save',act,owner);
  const cfg={...config,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  await handleWork(accountingFileRequest(owner,'act',act.id),['accounting-file-upload'],db,cfg);
  await call(db,'accounting-record-status',{id:act.id,revision:1,status:'signed'},owner);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Завершено',revision:12},owner)).status,200);
  const data=await (await call(db,'overview',undefined,owner)).json() as {orders:{executionStage:string}[];summary:{active:number}};assert.equal(data.orders[0].executionStage,'Завершено');assert.equal(data.summary.active,0);
 }finally{db.sqlite.close()}
});

test('Manual responsible names survive reload without creating members or access, and legacy names default to empty',async()=>{
 const db=database();try{
  const owner=await login(db,'10001');const {id}=await (await call(db,'create',object,owner)).json() as {id:string};
  const stored=JSON.parse((db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!).payload as string);
  stored.orders[0].engineerName=null;delete stored.orders[0].productionName;delete stored.orders[0].installerName;
  db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify(stored));
  let data=await (await call(db,'overview',undefined,owner)).json() as {orders:(Record<string,unknown>&{managerId:string;revision:number})[];timeline:{action:string;result:string}[];tasks:{title:string;assigneeId:string}[]};
  for(const key of ['engineerName','productionName','installerName'])assert.equal(data.orders[0][key],'');
  const members=db.sqlite.prepare('SELECT * FROM work_members ORDER BY telegram_id').all();
  const assigned=await call(db,'assign',{orderId:id,managerId:'tg-10001',engineerId:'',engineerName:'  Иван Петров  ',productionId:'',productionName:'  Цех №2  ',installerId:'',installerName:'  Бригада Сергея  ',revision:1},owner);
  assert.equal(assigned.status,200,await assigned.clone().text());
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:(Record<string,unknown>&{managerId:string;revision:number})[];timeline:{action:string;result:string}[];tasks:{title:string;assigneeId:string}[]};
  const order=data.orders[0];assert.equal(order.managerId,'tg-10001');assert.equal(order.revision,2);
  assert.equal(order.engineerName,'Иван Петров');assert.equal(order.productionName,'Цех №2');assert.equal(order.installerName,'Бригада Сергея');
  for(const key of ['engineerId','productionId','installerId'])assert.equal(order[key],'');
  const backup=await (await call(db,'backup',undefined,owner)).json() as {records:{orders:{engineerName:string;installerName:string}[];grants:unknown[];actors:unknown[]}};
  assert.equal(backup.records.orders[0].engineerName,'Иван Петров');assert.equal(backup.records.orders[0].installerName,'Бригада Сергея');
  assert.deepEqual(backup.records.grants,[]);assert.deepEqual(backup.records.actors,[]);
  assert.match(data.timeline.find((e:{action:string})=>e.action==='assign')!.result,/Инженер: Иван Петров \(вручную\).*Монтажная бригада: Бригада Сергея \(вручную\)/);
  assert.deepEqual(db.sqlite.prepare('SELECT * FROM work_members ORDER BY telegram_id').all(),members);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Проектирование',revision:2},owner)).status,200);
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:(Record<string,unknown>&{managerId:string;revision:number})[];timeline:{action:string;result:string}[];tasks:{title:string;assigneeId:string}[]};
  assert.ok(data.tasks.some((t:{title:string})=>t.title.startsWith('Подготовить и проверить рабочие чертежи')));
  assert.ok(data.tasks.every((t:{assigneeId:string})=>t.assigneeId==='tg-10001'));
 }finally{db.sqlite.close()}
});

test('Switching between registered staff, manual names and unassigned clears the other value and moves open tasks safely',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004');await approve(db,owner,'10004','engineer');
  const {id}=await (await call(db,'create',{...object,engineerId:'tg-10004'},owner)).json() as {id:string};executionFixture(db,id);
  const taskId=crypto.randomUUID();
  assert.equal((await call(db,'task-create',{orderId:id,id:taskId,title:'Проверить чертежи',due:'2026-11-16T10:00:00+03:00',assigneeId:'tg-10004',revision:1},owner)).status,200);
  assert.equal((await call(db,'assign',{orderId:id,engineerId:'',engineerName:'Внешний инженер',revision:2},owner)).status,200);
  let data=await (await call(db,'overview',undefined,owner)).json() as {orders:{engineerId:string;engineerName:string}[];tasks:{id:string;assigneeId:string}[]};
  assert.equal(data.orders[0].engineerId,'');assert.equal(data.orders[0].engineerName,'Внешний инженер');
  assert.equal(data.tasks.find((t:{id:string})=>t.id===taskId)!.assigneeId,'tg-10001');
  assert.deepEqual((await (await call(db,'overview',undefined,engineer)).json() as {orders:unknown[]}).orders,[]);
  assert.equal((await call(db,'assign',{orderId:id,engineerId:'tg-10004',engineerName:'',revision:3},owner)).status,200);
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:{engineerId:string;engineerName:string}[];tasks:{id:string;assigneeId:string}[]};assert.equal(data.orders[0].engineerId,'tg-10004');assert.equal(data.orders[0].engineerName,'');
  assert.equal((await call(db,'assign',{orderId:id,engineerId:'',engineerName:'',revision:4},owner)).status,200);
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:{engineerId:string;engineerName:string}[];tasks:{id:string;assigneeId:string}[]};assert.equal(data.orders[0].engineerId,'');assert.equal(data.orders[0].engineerName,'');
  assert.equal((await call(db,'assign',{orderId:id,engineerName:'Инженер по договору',revision:5},owner)).status,200);
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:{engineerId:string;engineerName:string}[];tasks:{id:string;assigneeId:string}[]};assert.equal(data.orders[0].engineerId,'');assert.equal(data.orders[0].engineerName,'Инженер по договору');
  assert.equal((await call(db,'assign',{orderId:id,engineerId:'tg-10004',revision:6},owner)).status,200);
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:{engineerId:string;engineerName:string}[];tasks:{id:string;assigneeId:string}[]};assert.equal(data.orders[0].engineerId,'tg-10004');assert.equal(data.orders[0].engineerName,'');
  assert.equal((await call(db,'assign',{orderId:id,engineerId:'',revision:7},owner)).status,200);
  data=await (await call(db,'overview',undefined,owner)).json() as {orders:{engineerId:string;engineerName:string}[];tasks:{id:string;assigneeId:string}[]};assert.equal(data.orders[0].engineerId,'');assert.equal(data.orders[0].engineerName,'');
 }finally{db.sqlite.close()}
});

test('Invalid or ambiguous responsible names and stale revisions leave the complete working record unchanged',async()=>{
 const db=database();try{
  const owner=await login(db,'10001');await login(db,'10004');await approve(db,owner,'10004','engineer');
  const {id}=await (await call(db,'create',object,owner)).json() as {id:string};
  const before=db.sqlite.prepare("SELECT payload,version FROM work_records WHERE id='p1'").get()!;
  const invalid=[
   {engineerName:null},{engineerName:123},{engineerName:['Иван']},{engineerName:'  \n '},{engineerName:'Я'.repeat(121)},
   {engineerId:'tg-10004',engineerName:'Иван'},
   {engineerName:'Корректное имя',productionName:' '.repeat(3)},
   {engineerName:'Корректное имя',installerId:'tg-10004'},
   {engineerId:'tg-10001',engineerName:''},{engineerId:'tg-99999'},{engineerId:null},{managerId:''}
  ];
  for(const fields of invalid){
   const r=await call(db,'assign',{orderId:id,...fields,revision:1},owner);assert.equal(r.status,400,JSON.stringify(fields));
   assert.deepEqual(db.sqlite.prepare("SELECT payload,version FROM work_records WHERE id='p1'").get()!,before);
  }
  assert.equal((await call(db,'assign',{orderId:id,engineerName:'Иван',revision:0},owner)).status,409);
  assert.deepEqual(db.sqlite.prepare("SELECT payload,version FROM work_records WHERE id='p1'").get()!,before);
  assert.equal((await call(db,'revoke',{telegramId:'10004'},owner)).status,200);
  assert.equal((await call(db,'assign',{orderId:id,engineerId:'tg-10004',revision:1},owner)).status,400);
  assert.deepEqual(db.sqlite.prepare("SELECT payload,version FROM work_records WHERE id='p1'").get()!,before);
 }finally{db.sqlite.close()}
});

test('Manual assignments preserve manager scope and technical-role privacy and never grant matching names access',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),other=await login(db,'10003'),engineer=await login(db,'10004'),installer=await login(db,'10008');
  await approve(db,owner,'10002');await approve(db,owner,'10003');await approve(db,owner,'10004','engineer');await approve(db,owner,'10008','installer');
  const {id}=await (await call(db,'create',{...object,managerId:'tg-10002',engineerId:'tg-10004'},owner)).json() as {id:string};executionFixture(db,id);
  const manual={orderId:id,installerId:'',installerName:'Staff 10008',productionName:'Внешний цех',revision:1};
  assert.equal((await call(db,'assign',manual,other)).status,404);
  assert.equal((await call(db,'assign',manual,engineer)).status,403);
  assert.equal((await call(db,'assign',{...manual,managerId:'tg-10003'},manager)).status,403);
  assert.equal((await call(db,'assign',manual,manager)).status,200);
  const data=await (await call(db,'overview',undefined,manager)).json() as {orders:{installerName:string;productionName:string}[]};assert.equal(data.orders[0].installerName,'Staff 10008');assert.equal(data.orders[0].productionName,'Внешний цех');
  const technical=await (await call(db,'overview',undefined,engineer)).json() as {orders:object[]};
  for(const key of ['engineerName','productionName','installerName'])assert.equal(Object.hasOwn(technical.orders[0],key),false);
  assert.doesNotMatch(JSON.stringify(technical),/Внешний цех|Staff 10008/);
  const unassigned=await (await call(db,'overview',undefined,installer)).json() as {orders:unknown[];tasks:unknown[]};assert.deepEqual(unassigned.orders,[]);assert.deepEqual(unassigned.tasks,[]);
  assert.equal((await call(db,'task-create',{orderId:id,id:crypto.randomUUID(),title:'Монтаж',due:'2026-11-16T10:00:00+03:00',assigneeId:'tg-10008',revision:2},manager)).status,403);
 }finally{db.sqlite.close()}
});

const inquiryInput=()=>({id:crypto.randomUUID(),client:'Клиент звонка',phone:'+7 (900) 123-45-67',source:'Авито · Веранды',subject:'Остекление веранды',status:'Думает',callback:'2026-11-02T11:30:00+03:00',note:'Обсудили варианты, просит перезвонить'});
test('Inquiries persist across login, preserve call results and export, and phone search ignores formatting',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),body=inquiryInput();
  assert.equal((await call(db,'inquiry-create',body,owner)).status,200);
  assert.equal((await call(db,'inquiry-create',body,owner)).status,200);
  const again=await login(db,'10001');let data=await (await call(db,'overview',undefined,again)).json() as {inquiries:(InquiryRow&{creationKey?:never})[];orders:unknown[]};
  assert.equal(data.inquiries.length,1);assert.equal(data.orders.length,0);assert.equal(data.inquiries[0].callback,'2026-11-02T08:30:00.000Z');assert.equal(data.inquiries[0].creationKey,undefined);
  const {inquiryMatches,phoneKey}=await import('../lib/inquiries-shared.ts');
  for(const query of ['89001234567','+7 900 123 45 67','9001234567','1234567','Веранды'])assert.ok(inquiryMatches(data.inquiries[0],query),query);
  assert.equal(phoneKey('8 (900) 123-45-67'),phoneKey('+7 900 123 45 67'));assert.equal(inquiryMatches(data.inquiries[0],'неизвестный'),false);
  assert.equal((await call(db,'inquiry-update',{...body,revision:1,status:'Перезвонить',callback:'2026-11-04T09:00:00+03:00',note:'Согласовали звонок после обсуждения с семьёй'},again)).status,200);
  data=await (await call(db,'overview',undefined,again)).json() as {inquiries:(InquiryRow&{creationKey?:never})[];orders:unknown[]};assert.equal(data.inquiries[0].history.length,2);assert.equal(data.inquiries[0].revision,2);assert.match(data.inquiries[0].history[1].text,/семьёй/);assert.equal(data.inquiries[0].source,body.source);
  const backup=await (await call(db,'backup',undefined,owner)).json() as {records:{inquiries:{history:unknown[]}[]}};assert.equal(backup.records.inquiries[0].history.length,2);
 }finally{db.sqlite.close()}
});
test('Inquiries enforce commercial roles and manager ownership on reads and every write',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),m1=await login(db,'10002'),m2=await login(db,'10003'),engineer=await login(db,'10004'),customer=await login(db,'10006'),accountant=await accountantSession(db,owner,'10009');
  for(const [id,role] of [['10002','manager'],['10003','manager'],['10004','engineer'],['10006','customer']])await approve(db,owner,id,role);
  const body=inquiryInput();assert.equal((await call(db,'inquiry-create',body,m1)).status,200);
  for(const token of [m2,engineer,customer,accountant]){
   const data=await (await call(db,'overview',undefined,token)).json() as {inquiries:InquiryRow[]};assert.deepEqual(data.inquiries,[]);assert.doesNotMatch(JSON.stringify(data),/900.*123|Обсудили варианты/);
   assert.equal((await call(db,'inquiry-update',{...body,revision:1},token)).status,token===m2?404:403);
   assert.equal((await call(db,'inquiry-convert',{id:body.id,revision:1},token)).status,token===m2?404:403);
  }
  for(const token of [engineer,customer,accountant])assert.equal((await call(db,'inquiry-create',inquiryInput(),token)).status,403);
  const data=await (await call(db,'overview',undefined,owner)).json() as {inquiries:{managerId:string}[]};assert.equal(data.inquiries[0].managerId,'tg-10002');
  assert.equal((await call(db,'inquiry-create',{...inquiryInput(),managerId:'tg-10003'},m1)).status,400);
 }finally{db.sqlite.close()}
});
test('Inquiry conversion is atomic and retry-safe, transfers contact and campaign, clears callback and creates one manager task',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');await approve(db,owner,'10002');const body=inquiryInput();await call(db,'inquiry-create',body,manager);
  const before=await (await call(db,'overview',undefined,manager)).json() as SalesView;
  const first=salesCards(before.orders,before.inquiries,before.tasks);assert.equal(first.length,1);assert.equal(first[0].kind,'inquiry');assert.equal(first[0].stage,'Новая заявка');
  const conversion={id:body.id,revision:1,title:'Веранда клиента',address:'Москва, адрес клиента',system:'Тёплый алюминий',quantity:3,area:23.456,due:'2026-12-15'};
  const r=await call(db,'inquiry-convert',conversion,owner);assert.equal(r.status,200,await r.clone().text());const {id}=await r.json() as {id:string};
  const retry=await (await call(db,'inquiry-convert',conversion,owner)).json() as {id:string};assert.equal(retry.id,id);
  const data=await (await call(db,'overview',undefined,manager)).json() as SalesView;assert.equal(data.orders.length,1);assert.equal(data.tasks.length,1);assert.equal(data.tasks[0].assigneeId,'tg-10002');
  assert.equal(data.orders[0].phone,body.phone);assert.equal(data.orders[0].source,body.source);assert.equal(data.orders[0].client,body.client);assert.equal(data.orders[0].area,23.46);assert.equal(data.inquiries[0].status,'В сделке');assert.equal(data.inquiries[0].callback,'');assert.equal(data.inquiries[0].orderId,id);assert.equal(data.inquiries[0].history.length,2);
  const cards=salesCards(data.orders,data.inquiries,data.tasks);assert.equal(cards.length,1);assert.equal(cards[0].kind,'order');assert.equal(cards[0].id,id);assert.equal(cards[0].phone,body.phone);assert.equal(cards[0].due,data.tasks[0].due);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'sales',stage:'Расчёт КП',revision:data.orders[0].revision},manager)).status,200);
  const moved=await (await call(db,'overview',undefined,manager)).json() as SalesView;assert.equal(salesCards(moved.orders,moved.inquiries,moved.tasks)[0].stage,'Расчёт КП');
  assert.equal((await call(db,'inquiry-update',{...body,revision:2},manager)).status,409);
 }finally{db.sqlite.close()}
});
test('Invalid callbacks, phones, statuses and stale inquiry revisions do not change stored records',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),body=inquiryInput();await call(db,'inquiry-create',body,owner);
  const snapshot=()=>db.sqlite.prepare("SELECT payload,version FROM work_records WHERE id='p1'").get()!,before=snapshot();
  for(const fields of [{callback:''},{callback:'2026-02-30T12:00:00+03:00'},{callback:'2026-11-02T25:00:00+03:00'},{callback:'2026-11-02T12:00:00Z'},{phone:'нет телефона'},{phone:'123'},{source:''},{note:''},{status:'В сделке'},{status:'подмена'},{client:null}]){
   assert.equal((await call(db,'inquiry-update',{...body,revision:1,...fields},owner)).status,400,JSON.stringify(fields));assert.deepEqual(snapshot(),before);
  }
  assert.equal((await call(db,'inquiry-update',{...body,revision:0},owner)).status,409);assert.deepEqual(snapshot(),before);
  assert.equal((await call(db,'inquiry-create',{...body,subject:'Другой запрос'},owner)).status,409);assert.deepEqual(snapshot(),before);
  const conversion={id:body.id,revision:1,title:'Окна',address:'Москва',system:'Алюминий',quantity:2,area:20,due:'2026-02-30'};
  assert.equal((await call(db,'inquiry-convert',conversion,owner)).status,400);assert.deepEqual(snapshot(),before);
  assert.equal((await call(db,'inquiry-convert',{...conversion,due:'2026-12-15',revision:0},owner)).status,409);assert.deepEqual(snapshot(),before);
  assert.equal((await call(db,'inquiry-update',{...body,revision:1,status:'Отказ',note:'Пока отказался'},owner)).status,200);
  const data=await (await call(db,'overview',undefined,owner)).json() as {inquiries:{callback:string;history:unknown[]}[]};assert.equal(data.inquiries[0].callback,'');assert.equal(data.inquiries[0].history.length,2);
 }finally{db.sqlite.close()}
});
test('Legacy work records have an empty inquiry list without changing objects, assignments, tasks or payments',async()=>{
 const db=database();try{
  const owner=await login(db,'10001');await call(db,'create',object,owner);const before=await (await call(db,'overview',undefined,owner)).json() as Record<string,unknown>;assert.deepEqual(before.inquiries,[]);
  await call(db,'inquiry-create',inquiryInput(),owner);const after=await (await call(db,'overview',undefined,owner)).json() as Record<string,unknown>;
  for(const key of ['orders','tasks','payments','summary','timeline'])assert.deepEqual(after[key],before[key],key);
 }finally{db.sqlite.close()}
});

const notificationKey=Buffer.alloc(32,7).toString('base64');
function notificationRuntime(send:(body:TestMessage)=>Response|Promise<Response>=()=>Response.json({ok:true,result:{message_id:77}})){
 return {encryptionKey:notificationKey,runnerKey:'a'.repeat(64),fetcher:(async(url:unknown,init?:RequestInit)=>String(url).endsWith('/getMe')?Response.json({ok:true,result:{id:99999,is_bot:true,username:'example_invalid_bot'}}):send(JSON.parse(String(init?.body)))) as typeof fetch};
}
async function connectNotifications(db:TestDB,owner:string,runtime:ReturnType<typeof notificationRuntime>){
 const cfg={...config,notifications:runtime};const r=await call(db,'notifications-settings',{token:'99999:'+'s'.repeat(30),enabled:true},owner,cfg);assert.equal(r.status,200,await r.clone().text());return cfg;
}
test('Only the owner configures notifications; a verified exact bot token is encrypted and never returned or included in CRM backups',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');await approve(db,owner,'10002');const runtime=notificationRuntime(),cfg=await connectNotifications(db,owner,runtime);
  const stored=db.sqlite.prepare('SELECT * FROM work_notification_config').get()!;assert.doesNotMatch(JSON.stringify(stored),/99999:|ssssssss/);assert.ok(stored.ciphertext);assert.equal(stored.enabled,1);
  const status=await (await call(db,'notifications-settings',undefined,owner,cfg)).json() as {configured:boolean;enabled:boolean};assert.equal(status.configured,true);assert.equal(status.enabled,true);assert.doesNotMatch(JSON.stringify(status),/ciphertext|iv|encryptionKey|runnerKey|99999:/);
  const backup=await (await call(db,'backup',undefined,owner,cfg)).text();assert.doesNotMatch(backup,/ciphertext|99999:|ssssssss/);
  for(const method of [undefined,{enabled:false}])assert.equal((await call(db,'notifications-settings',method,manager,cfg)).status,403);
  assert.equal((await call(db,'notifications-test',{id:crypto.randomUUID()},manager,cfg)).status,403);
  assert.equal((await call(db,'notifications-settings',{enabled:true,token:'11111:'+'s'.repeat(30)},owner,cfg)).status,400);
  const wrong={...cfg,notifications:{...runtime,fetcher:(async()=>Response.json({ok:true,result:{id:99999,is_bot:true,username:'wrong_bot'}})) as typeof fetch}};
  assert.equal((await call(db,'notifications-settings',{enabled:true,token:'99999:'+'s'.repeat(30)},owner,wrong)).status,400);assert.deepEqual(db.sqlite.prepare('SELECT * FROM work_notification_config').get()!,stored);
 }finally{db.sqlite.close()}
});
test('New assignment is delivered once to the verified assignee and contains no customer or financial details',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');assert.ok(manager);await approve(db,owner,'10002');const messages:TestMessage[]=[];const runtime=notificationRuntime(body=>{messages.push(body);return Response.json({ok:true,result:{message_id:78}})}),cfg=await connectNotifications(db,owner,runtime);
  const r=await call(db,'create',{...object,managerId:'tg-10002',phone:'+7 900 123-45-67'},owner,cfg);assert.equal(r.status,200);assert.equal(messages.length,1);assert.equal(messages[0].chat_id,10002);assert.match(messages[0].text,/назначена задача/);assert.doesNotMatch(JSON.stringify(messages),/Test client|900 123|contract|quote/);assert.equal(messages[0].protect_content,true);
  const {runNotifications}=await import('../lib/notifications.ts');await runNotifications(db,runtime);await runNotifications(db,runtime);assert.equal(messages.length,1);assert.equal((db.sqlite.prepare("SELECT COUNT(*) AS n FROM work_notification_outbox WHERE state='sent'").get()!).n,1);
 }finally{db.sqlite.close()}
});
test('Callbacks fire only when due, cancelled callbacks and completed tasks are discarded, and revoked members receive nothing',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');await approve(db,owner,'10002');const messages:TestMessage[]=[];const runtime=notificationRuntime(body=>{messages.push(body);return Response.json({ok:true,result:{message_id:79}})});await connectNotifications(db,owner,runtime);
  const now=Date.now();db.sqlite.prepare('UPDATE work_notification_config SET enabled_at=?').run(now-3600000);
  const body={...inquiryInput(),callback:'2026-11-02T11:30:00+03:00'};await call(db,'inquiry-create',body,manager);
  const stored=JSON.parse((db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!).payload as string);stored.inquiries[0].callback=new Date(now+60000).toISOString();db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify(stored));
  const {runNotifications}=await import('../lib/notifications.ts');await runNotifications(db,runtime,{now});assert.equal(messages.length,0);
  await runNotifications(db,runtime,{now:now+61000});assert.equal(messages.length,1);assert.equal(messages[0].chat_id,10002);assert.match(messages[0].text,/пора перезвонить/);assert.doesNotMatch(messages[0].text,/Клиент звонка|Авито|900/);
  await runNotifications(db,runtime,{now:now+62000});assert.equal(messages.length,1);
  const {queueNotificationTest}=await import('../lib/notifications.ts');await queueNotificationTest(db,'10002',crypto.randomUUID(),now);await call(db,'revoke',{telegramId:'10002'},owner);await runNotifications(db,runtime,{now:now+63000});assert.equal(messages.length,1);assert.equal((db.sqlite.prepare("SELECT COUNT(*) AS n FROM work_notification_outbox WHERE state='cancelled'").get()!).n,1);
 }finally{db.sqlite.close()}
});
test('Telegram rate limits are deferred; ambiguous network outcomes and 403 are never blindly retried',async()=>{
 const {queueNotificationTest,runNotifications}=await import('../lib/notifications.ts');
 for(const mode of ['429','network','403']){
  const db=database();try{
   const owner=await login(db,'10001');let sends=0;const runtime=notificationRuntime(()=>{sends++;if(mode==='network')throw new Error('Secret must not escape');return Response.json({ok:false,error_code:Number(mode),description:'secret',parameters:{retry_after:10}},{status:Number(mode)})});await connectNotifications(db,owner,runtime);
   const now=Date.now(),id=await queueNotificationTest(db,'10001',crypto.randomUUID(),now);await runNotifications(db,runtime,{now});assert.equal(sends,1);
   const stored=db.sqlite.prepare('SELECT * FROM work_notification_outbox WHERE id=?').get(id)!;assert.equal(stored.state,mode==='429'?'retry':mode==='network'?'unknown':'failed');assert.doesNotMatch(JSON.stringify(stored),/secret/i);
   await runNotifications(db,runtime,{now:now+9000});assert.equal(sends,1);
   if(mode==='429'){await runNotifications(db,runtime,{now:now+10001});assert.equal(sends,2)}else{await runNotifications(db,runtime,{now:now+86400000});assert.equal(sends,1)}
  }finally{db.sqlite.close()}
 }
});
test('Concurrent senders claim one message; paused delivery and stale claims do not cause duplicate sends',async()=>{
 const {queueNotificationTest,runNotifications}=await import('../lib/notifications.ts');const db=database();try{
  const owner=await login(db,'10001');let sends=0;const runtime=notificationRuntime(()=>{sends++;return Response.json({ok:true,result:{message_id:80}})});const cfg=await connectNotifications(db,owner,runtime),now=Date.now();
  await queueNotificationTest(db,'10001',crypto.randomUUID(),now);await Promise.all([runNotifications(db,runtime,{now}),runNotifications(db,runtime,{now})]);assert.equal(sends,1);
  await queueNotificationTest(db,'10001',crypto.randomUUID(),now);await call(db,'notifications-settings',{enabled:false},owner,cfg);assert.equal((await runNotifications(db,runtime,{now})).status,'paused');assert.equal(sends,1);
  await call(db,'notifications-settings',{enabled:true},owner,cfg);db.sqlite.prepare("UPDATE work_notification_outbox SET state='sending',updated_at=? WHERE state='pending'").run(now-121000);await runNotifications(db,runtime,{now});assert.equal(sends,1);assert.equal((db.sqlite.prepare("SELECT COUNT(*) AS n FROM work_notification_outbox WHERE state='unknown'").get()!).n,1);
 }finally{db.sqlite.close()}
});
test('Unattended dispatch requires its own credential and exposes no CRM data; production configuration alone does not enable sends',async()=>{
 const db=database();try{
  const runtime=notificationRuntime(),cfg={...config,notifications:runtime};
  assert.equal((await call(db,'notifications-dispatch',{},'',cfg)).status,403);
  const request=req('notifications-dispatch',{});request.headers.delete('origin');request.headers.set('X-P1-Dispatch-Key',runtime.runnerKey);
  const r=await handleWork(request,['notifications-dispatch'],db,cfg);assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:'not_configured',sent:0});
  request.headers.set('X-P1-Dispatch-Key','b'.repeat(64));assert.equal((await handleWork(request,['notifications-dispatch'],db,cfg)).status,403);
 }finally{db.sqlite.close()}
});
test('Queued task and callback notifications are cancelled after completion or conversion, and reassignment routes only to the new employee',async()=>{
 const {runNotifications,planNotifications}=await import('../lib/notifications.ts');const db=database();try{
  const owner=await login(db,'10001'),m1=await login(db,'10002'),m2=await login(db,'10003');assert.notEqual(m1,m2);await approve(db,owner,'10002');await approve(db,owner,'10003');const messages:TestMessage[]=[];
  const runtime=notificationRuntime(body=>{messages.push(body);return Response.json({ok:true,result:{message_id:81}})});await connectNotifications(db,owner,runtime);const now=Date.now();db.sqlite.prepare('UPDATE work_notification_config SET enabled_at=?').run(now-3600000);
  const {id}=await (await call(db,'create',{...object,managerId:'tg-10002'},owner)).json() as {id:string};
  const body=inquiryInput();await call(db,'inquiry-create',body,m1);
  const state=JSON.parse((db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!).payload as string);state.inquiries[0].callback=new Date(now-1000).toISOString();state.tasks[0].due=new Date(now-1000).toISOString();
  state.actors=[{id:'tg-10001',name:'Owner',role:'director',active:true},{id:'tg-10002',name:'Manager',role:'manager',active:true}];await planNotifications(db,state,now-3600000,now);
  state.tasks[0].status='done';state.inquiries[0].orderId=id;state.inquiries[0].status='В сделке';state.actors=[];db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify(state));
  await runNotifications(db,runtime,{now});assert.equal(messages.length,0);assert.equal((db.sqlite.prepare("SELECT COUNT(*) AS n FROM work_notification_outbox WHERE state='cancelled'").get()!).n,3);
  const next=await (await call(db,'create',{...object,managerId:'tg-10002'},owner)).json() as {id:string};await call(db,'assign',{orderId:next.id,managerId:'tg-10003',revision:1},owner);
  await runNotifications(db,runtime,{now:Date.now()+1000});assert.equal(messages.length,1);assert.equal(messages[0].chat_id,10003);
 }finally{db.sqlite.close()}
});

const installerInput=(actorId='tg-10008')=>({id:crypto.randomUUID(),revision:0,name:'Бригада тестового монтажника',phone:'+7 (900) 111-22-33',car:'Газель · А123ВС 77',legalStatus:'Самозанятый',telegramActorId:actorId,notes:'Алюминиевые конструкции',taxId:'123456789012',ogrnip:'',bankName:'Тестовый банк',bik:'123456789',account:'1'.repeat(20),correspondent:'2'.repeat(20)});
async function installerSetup(db:TestDB){
 const owner=await login(db,'10001'),installer=await login(db,'10008'),other=await login(db,'10009'),manager=await login(db,'10002'),accountant=await accountantSession(db,owner,'10010');
 for(const [id,role] of [['10008','installer'],['10009','installer'],['10002','manager']])await approve(db,owner,id,role);
 const profile=installerInput();const r=await call(db,'installer-save',profile,owner);assert.equal(r.status,200,await r.clone().text());
 const {id:orderId}=await (await call(db,'create',{...object,managerId:'tg-10002'},owner)).json() as {id:string};
 return {owner,installer,other,manager,accountant,profile,orderId};
}
function visitInput(profileId:string,orderId:string,start='2030-03-20T09:00:00+03:00',end='2030-03-20T18:00:00+03:00'){return {id:crypto.randomUUID(),revision:0,profileId,orderId,start,end,address:'Тестовый адрес монтажа, дом 7',instructions:'Установить раздвижные конструкции. Въезд со двора.',status:'planned'}};
test('Installer profiles keep private details visible to their owner and finance roles',async()=>{
 const db=database();try{
  const x=await installerSetup(db);const ownerData=await (await call(db,'installers',undefined,x.owner)).json() as {profiles:{car:string;taxId:string;telegramConnected:boolean}[]};assert.equal(ownerData.profiles[0].car,x.profile.car);assert.equal(ownerData.profiles[0].taxId,x.profile.taxId);assert.equal(ownerData.profiles[0].telegramConnected,true);
  for(const token of [x.manager,x.installer,x.other])assert.equal((await call(db,'installers',undefined,token)).status,403);
  assert.deepEqual((await (await call(db,'installation-work',undefined,x.other)).json() as {profiles:unknown[]}).profiles,[]);
  assert.equal((await call(db,'installer-save',{...x.profile,revision:1,car:'Новый номер'},x.manager)).status,403);
  assert.equal((await call(db,'installer-save',{...x.profile,telegramActorId:'tg-10009',revision:1,car:'Новый номер'},x.installer)).status,403);
  assert.equal((await call(db,'installer-save',{...x.profile,revision:0},x.owner)).status,409);
  assert.equal((await call(db,'installer-save',{...x.profile,revision:1,taxId:'123'},x.owner)).status,400);
  assert.equal((await call(db,'installer-save',{...installerInput(),telegramActorId:'tg-10002'},x.owner)).status,400);
  assert.equal((await call(db,'installer-save',installerInput(),x.owner)).status,409);
  assert.equal((await call(db,'installer-save',{...x.profile,revision:1,car:'Новый номер'},x.accountant)).status,200);
  const restored=await (await call(db,'installers',undefined,await login(db,'10001'))).json() as {profiles:{car:string;revision:number;email:string}[]};assert.equal(restored.profiles[0].car,'Новый номер');assert.equal(restored.profiles[0].revision,2);
  assert.equal((await call(db,'installer-save',{...x.profile,revision:2,email:'own@example.test'},x.installer)).status,403);
  assert.equal(restored.profiles[0].email||'','');
 }finally{db.sqlite.close()}
});
test('Installation visits assign the verified installer, reject overlaps and impossible dates, and only that installer confirms a visit',async()=>{
 const db=database();try{
  const x=await installerSetup(db),v=visitInput(x.profile.id,x.orderId);assert.equal((await call(db,'visit-save',v,x.manager)).status,200);
  const overview=await (await call(db,'overview',undefined,x.installer)).json() as {orders:{id:string}[]};assert.equal(overview.orders.length,1);assert.equal(overview.orders[0].id,x.orderId);
  assert.equal((await call(db,'visit-save',{...v,id:crypto.randomUUID()},x.manager)).status,409);
  assert.equal((await call(db,'visit-save',{...v,revision:1,start:'2030-02-30T09:00:00+03:00'},x.owner)).status,400);
  assert.equal((await call(db,'visit-save',{...v,revision:1,end:v.start},x.owner)).status,400);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1},x.other)).status,404);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1},x.manager)).status,403);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1},x.installer)).status,200);
  let data=await (await call(db,'installation-work',undefined,x.installer)).json() as {visits:{status:string;confirmedAt:string;revision:number}[]};assert.equal(data.visits[0].status,'confirmed');assert.ok(data.visits[0].confirmedAt);
  assert.equal((await call(db,'visit-save',{...v,revision:1,start:'2030-03-21T09:00:00+03:00',end:'2030-03-21T18:00:00+03:00'},x.manager)).status,200);
  data=await (await call(db,'installation-work',undefined,x.installer)).json() as {visits:{status:string;confirmedAt:string;revision:number}[]};assert.equal(data.visits[0].status,'planned');assert.equal(data.visits[0].confirmedAt,undefined);assert.equal(data.visits[0].revision,2);
  assert.equal((await call(db,'installer-save',{...x.profile,revision:1,telegramActorId:''},x.owner)).status,409);
  const unassigned=await (await call(db,'installation-work',undefined,x.other)).json() as {visits:unknown[]};assert.deepEqual(unassigned.visits,[]);
  assert.equal((await call(db,'visit-save',{...v,revision:1,status:'cancelled'},x.manager)).status,409);
  assert.equal((await call(db,'visit-save',{...v,revision:2,status:'cancelled'},x.manager)).status,200);
 }finally{db.sqlite.close()}
});
test('Installer invoices are limited to their own visits, manager cannot see amounts and payment requires accounting approval and a reference',async()=>{
 const db=database();try{
  const x=await installerSetup(db),v=visitInput(x.profile.id,x.orderId);await call(db,'visit-save',v,x.manager);
  const invoice={id:crypto.randomUUID(),revision:0,profileId:x.profile.id,orderId:x.orderId,number:'М-101',date:'2030-03-20',due:'2030-03-27',amount:55000.12,description:'Монтаж алюминиевых конструкций'};
  assert.equal((await call(db,'invoice-save',invoice,x.installer)).status,200);assert.equal((await call(db,'invoice-save',{...invoice,id:crypto.randomUUID()},x.other)).status,404);
  const manager=await (await call(db,'installation-work',undefined,x.manager)).json() as {invoices:unknown[]};assert.deepEqual(manager.invoices,[]);assert.doesNotMatch(JSON.stringify(manager),/55000/);
  const data=await (await call(db,'installation-work',undefined,x.installer)).json() as {invoices:{amount:number}[]};assert.equal(data.invoices[0].amount,55000.12);
  const update={id:invoice.id,revision:1,status:'paid',paymentReference:'ПП-5'};assert.equal((await call(db,'invoice-status',update,x.installer)).status,403);assert.equal((await call(db,'invoice-status',update,x.manager)).status,403);assert.equal((await call(db,'invoice-status',update,x.accountant)).status,409);
  assert.equal((await call(db,'invoice-status',{...update,status:'approved',paymentReference:''},x.accountant)).status,200);
  assert.equal((await call(db,'invoice-status',{...update,revision:2,paymentReference:''},x.accountant)).status,400);
  assert.equal((await call(db,'invoice-status',{...update,revision:2},x.accountant)).status,200);
  const paid=await (await call(db,'installation-work',undefined,x.installer)).json() as {invoices:{status:string;paymentReference:string;paidAt:string}[]};assert.equal(paid.invoices[0].status,'paid');assert.equal(paid.invoices[0].paymentReference,'ПП-5');assert.ok(paid.invoices[0].paidAt);
  assert.equal((await call(db,'invoice-save',{...invoice,revision:3,amount:1},x.owner)).status,409);
 }finally{db.sqlite.close()}
});
function fakeBucket(){const objects=new Map<string,Uint8Array>();return {objects,async put(key:string,value:ArrayBuffer){objects.set(key,new Uint8Array(value))},async get(key:string){const value=objects.get(key);return value?{async arrayBuffer(){return value.slice().buffer}}:null},async delete(key:string){objects.delete(key)}} as unknown as R2Bucket & {objects:Map<string,Uint8Array>};}
function fileRequest(token:string,profileId:string,kind='passport',invoiceId='',content='%PDF-1.7\nFAKE-PASSPORT-DOCUMENT',origin='https://crm.test'){
 const form=new FormData();form.set('profileId',profileId);form.set('kind',kind);form.set('invoiceId',invoiceId);form.set('file',new File([content],'private-document.pdf',{type:'application/pdf'}));return new Request('https://crm.test/api/work/installer-file-upload',{method:'POST',headers:{origin,authorization:'Bearer '+token},body:form});
}
test('Personal documents are encrypted, shared with the owner and finance, and hidden from other participants',async()=>{
 const db=database();try{
  const x=await installerSetup(db),bucket=fakeBucket(),cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}};
  const uploaded=await handleWork(fileRequest(x.owner,x.profile.id),['installer-file-upload'],db,cfg);assert.equal(uploaded.status,200,await uploaded.clone().text());const {id}=await uploaded.json() as {id:string};
  assert.equal(bucket.objects.size,1);const encrypted=[...bucket.objects.values()][0] as Uint8Array;assert.equal(new TextDecoder().decode(encrypted).includes('FAKE-PASSPORT'),false);
  for(const token of [x.owner,x.accountant]){const r=await call(db,'installer-file/'+id,undefined,token,cfg);assert.equal(r.status,200);assert.match(r.headers.get('content-disposition')!,/attachment/);assert.match(r.headers.get('cache-control')!,/no-store/);assert.match(await r.text(),/FAKE-PASSPORT/)}
  for(const token of [x.manager,x.other,x.installer]){const r=await call(db,'installer-file/'+id,undefined,token,cfg);assert.ok([403,404].includes(r.status));const data=await (await call(db,'installation-work',undefined,token,cfg)).json() as {files:unknown[]};assert.deepEqual(data.files,[]);assert.doesNotMatch(JSON.stringify(data),/private-document/)}
  assert.equal((await handleWork(fileRequest(x.installer,x.profile.id),['installer-file-upload'],db,cfg)).status,200);
  assert.equal((await handleWork(fileRequest(x.owner,x.profile.id,'passport','','<html>bad</html>'),['installer-file-upload'],db,cfg)).status,415);
  assert.equal((await handleWork(fileRequest(x.owner,x.profile.id,'passport','','%PDF-1.7','https://evil.test'),['installer-file-upload'],db,cfg)).status,403);
  assert.equal(bucket.objects.size,2);
  const objectKey=[...bucket.objects.keys()][0] as string;bucket.objects.set(objectKey,new Uint8Array([0,1,2]));assert.equal((await call(db,'installer-file/'+id,undefined,x.owner,cfg)).status,503);
 }finally{db.sqlite.close()}
});
test('Installers upload/download their own invoice files but cannot upload payment confirmations or another installer files',async()=>{
 const db=database();try{
  const x=await installerSetup(db);await call(db,'visit-save',visitInput(x.profile.id,x.orderId),x.manager);
  const i={id:crypto.randomUUID(),revision:0,profileId:x.profile.id,orderId:x.orderId,number:'15',date:'2030-03-20',due:'2030-03-27',amount:500,description:'Монтаж'};await call(db,'invoice-save',i,x.installer);
  const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const r=await handleWork(fileRequest(x.installer,x.profile.id,'invoice',i.id),['installer-file-upload'],db,cfg);assert.equal(r.status,200,await r.clone().text());const {id}=await r.json() as {id:string};
  assert.equal((await call(db,'installer-file/'+id,undefined,x.installer,cfg)).status,200);assert.equal((await call(db,'installer-file/'+id,undefined,x.other,cfg)).status,404);
  assert.equal((await handleWork(fileRequest(x.installer,x.profile.id,'receipt',i.id),['installer-file-upload'],db,cfg)).status,403);
  assert.equal((await handleWork(fileRequest(x.other,x.profile.id,'invoice',i.id),['installer-file-upload'],db,cfg)).status,404);
  assert.equal((await handleWork(fileRequest(x.installer,x.profile.id,'invoice',crypto.randomUUID()),['installer-file-upload'],db,cfg)).status,403);
 }finally{db.sqlite.close()}
});
test('Visit messages carry date/time/address to the exact assigned installer, old schedules are cancelled, and reminders deduplicate',async()=>{
 const db=database();try{
  const x=await installerSetup(db),messages:TestMessage[]=[],runtime=notificationRuntime(body=>{messages.push(body);return Response.json({ok:true,result:{message_id:90}})});const cfg=await connectNotifications(db,x.owner,runtime),now=Date.now();
  const start=new Date(now+30*3600000);start.setUTCSeconds(0,0);const end=new Date(start.getTime()+3*3600000),asInput=(d:Date)=>new Date(d.getTime()+3*3600000).toISOString().slice(0,16)+':00+03:00';
  const v=visitInput(x.profile.id,x.orderId,asInput(start),asInput(end));assert.equal((await call(db,'visit-save',v,x.manager,cfg)).status,200);
  const sent=messages.filter(m=>m.text.includes('Назначение / изменение монтажа'));assert.equal(sent.length,1);assert.equal(sent[0].chat_id,10008);assert.match(sent[0].text,/Тестовый адрес монтажа, дом 7/);assert.match(sent[0].text,/МСК/);assert.match(sent[0].text,/Въезд со двора/);assert.doesNotMatch(sent[0].text,/123456789012|Тестовый банк|А123ВС/);
  const {runNotifications}=await import('../lib/notifications.ts');await runNotifications(db,runtime,{now:start.getTime()-23*3600000});await runNotifications(db,runtime,{now:start.getTime()-22*3600000});assert.equal(messages.filter(m=>m.text.includes('Напоминание о монтаже')).length,1);
  await runNotifications(db,runtime,{now:start.getTime()-90*60000});await runNotifications(db,runtime,{now:start.getTime()-60*60000});assert.equal(messages.filter(m=>m.text.includes('Скоро выезд')).length,1);
  await call(db,'visit-save',{...v,revision:1,status:'cancelled'},x.manager,cfg);assert.equal(messages.filter(m=>m.text.includes('Выезд отменён')).length,1);assert.ok(messages.every(m=>m.chat_id!==10009));
 }finally{db.sqlite.close()}
});
test('A completed visit keeps the original installer right to submit their bill after another crew takes the object, without exposing the full object',async()=>{
 const db=database();try{
  const x=await installerSetup(db),v=visitInput(x.profile.id,x.orderId);await call(db,'visit-save',v,x.manager);await call(db,'visit-save',{...v,revision:1,status:'completed'},x.manager);
  const p2=installerInput('tg-10009');p2.name='Другая бригада';assert.equal((await call(db,'installer-save',p2,x.owner)).status,200);
  assert.equal((await call(db,'visit-save',visitInput(p2.id,x.orderId,'2030-03-21T09:00:00+03:00','2030-03-21T18:00:00+03:00'),x.manager)).status,200);
  assert.deepEqual((await (await call(db,'overview',undefined,x.installer)).json() as {orders:unknown[]}).orders,[]);
  const invoice={id:crypto.randomUUID(),revision:0,profileId:x.profile.id,orderId:x.orderId,number:'Поздний счёт',date:'2030-03-22',due:'2030-03-29',amount:55000,description:'За выполненный монтаж'};
  assert.equal((await call(db,'invoice-save',invoice,x.installer)).status,200);
  assert.equal((await call(db,'installer-save',{...x.profile,revision:1,telegramActorId:''},x.owner)).status,409);
 }finally{db.sqlite.close()}
});
test('Duplicate installer bills and invalid tiny amounts cannot create a second payment record; oversized uploads leave storage unchanged',async()=>{
 const db=database();try{
  const x=await installerSetup(db);await call(db,'visit-save',visitInput(x.profile.id,x.orderId),x.manager);
  const invoice={id:crypto.randomUUID(),revision:0,profileId:x.profile.id,orderId:x.orderId,number:'ДУБЛЬ-1',date:'2030-03-20',due:'2030-03-27',amount:500,description:'Монтаж'};
  assert.equal((await call(db,'invoice-save',invoice,x.installer)).status,200);
  assert.equal((await call(db,'invoice-save',{...invoice,id:crypto.randomUUID()},x.owner)).status,409);
  assert.equal((await call(db,'invoice-save',{...invoice,id:crypto.randomUUID(),number:'Другой',amount:0.001},x.owner)).status,400);
  const bucket=fakeBucket(),cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}};
  const r=await handleWork(fileRequest(x.owner,x.profile.id,'passport','','%PDF-'+ 'a'.repeat(10*1024*1024+65536)),['installer-file-upload'],db,cfg);assert.equal(r.status,413);assert.equal(bucket.objects.size,0);
 }finally{db.sqlite.close()}
});

const accountingContacts=[{name:'Тестовый главный бухгалтер',phone:'+79000000111',position:'Главный бухгалтер',duty:'chief'},{name:'Тестовый заместитель',phone:'+79000000222',position:'Кадры / заместитель главного бухгалтера',duty:'deputy'}];
async function accountingSetup(db:TestDB,activate=true){
 const owner=await login(db,'10001'),chief=await login(db,'10011'),deputy=await login(db,'10012'),manager=await login(db,'10002'),outsider=await accountantSession(db,owner,'10013');await approve(db,owner,'10002','manager');
 const r=await call(db,'accounting-staff-save',{contacts:accountingContacts},owner);assert.equal(r.status,200,await r.clone().text());const {contacts}=await r.json() as {contacts:import('../lib/accounting-shared.ts').AccountingStaff[]};
 const chiefProfile=contacts.find((s:{duty:string})=>s.duty==='chief')!,deputyProfile=contacts.find((s:{duty:string})=>s.duty==='deputy')!;
 if(activate){for(const [profile,tg] of [[chiefProfile,'10011'],[deputyProfile,'10012']] as const){const result=await call(db,'accounting-staff-link',{staffId:profile.id,revision:1,telegramId:tg},owner);assert.equal(result.status,200,await result.clone().text())}}
 return {owner,chief:activate?await accountantSession(db,owner,'10011',chiefProfile.phone):chief,deputy:activate?await accountantSession(db,owner,'10012',deputyProfile.phone):deputy,manager,outsider,chiefProfile,deputyProfile};
}
const accountingDoc=(kind='contract')=>({id:crypto.randomUUID(),revision:0,kind,number:'БУХ-1',date:'2030-03-20',counterparty:'Тестовый контрагент',orderId:'',amount:125000.55,due:'2030-03-27',description:'Документ тестового бухгалтерского пространства'});
test('Accounting contacts persist with normalized phones without granting a role or matching Telegram identity from a phone',async()=>{
 const db=database();try{
  const x=await accountingSetup(db,false);
  assert.equal((await call(db,'accounting',undefined,x.chief)).status,403);
  const me=await (await call(db,'me',undefined,x.chief)).json() as {member:{role:string;status:string}};assert.equal(me.member.role,'pending');assert.equal(me.member.status,'pending');
  const contacts=db.sqlite.prepare('SELECT * FROM work_accounting_staff ORDER BY phone').all();assert.equal(contacts.length,2);assert.ok(contacts.every(s=>s.telegram_id===null&&s.status==='pending'));
  const again=await call(db,'accounting-staff-save',{contacts:[{...accountingContacts[0],phone:'89000000111'}]},x.owner);assert.equal(again.status,200);assert.equal((db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_accounting_staff').get()!).n,2);
  assert.equal((await call(db,'accounting-staff-save',{contacts:[{...accountingContacts[0],name:'Другой человек'}]},x.owner)).status,409);
  assert.equal((await call(db,'accounting-staff-save',{contacts:[{...accountingContacts[0],telegramId:'10011',status:'active'}]},x.owner)).status,400);
  assert.equal((await call(db,'accounting-staff-link',{staffId:x.chiefProfile.id,revision:1,telegramId:'99999'},x.owner)).status,400);
  assert.equal((await call(db,'accounting-staff-link',{staffId:x.chiefProfile.id,revision:1,telegramId:'10001'},x.owner)).status,400);
 }finally{db.sqlite.close()}
});
test('Chief and deputy get equal accounting workspaces only after owner links their exact signed-in Telegram accounts',async()=>{
 const db=database();try{
  const x=await accountingSetup(db);const a=await (await call(db,'accounting',undefined,x.chief)).json() as {me:{name:string};staff:unknown[];records:unknown[];candidates:unknown[]},b=await (await call(db,'accounting',undefined,x.deputy)).json() as {me:{name:string};staff:unknown[];records:unknown[];candidates:unknown[]};
  assert.equal(a.me.name,accountingContacts[0].name);assert.equal(b.me.name,accountingContacts[1].name);assert.deepEqual(a.staff,b.staff);assert.deepEqual(a.records,b.records);assert.deepEqual(a.candidates,[]);assert.deepEqual(b.candidates,[]);
  const doc=accountingDoc();assert.equal((await call(db,'accounting-record-save',doc,x.chief)).status,200);
  assert.equal((await call(db,'accounting-record-save',{...doc,revision:1,description:'Обновлено заместителем'},x.deputy)).status,200);
  const shared=await (await call(db,'accounting',undefined,x.chief)).json() as {records:{description:string;revision:number;updatedBy:string}[]};assert.equal(shared.records[0].description,'Обновлено заместителем');assert.equal(shared.records[0].revision,2);assert.equal(shared.records[0].updatedBy,'tg-10012');
  assert.equal((await call(db,'accounting',undefined,x.manager)).status,403);assert.equal((await call(db,'accounting',undefined,x.outsider)).status,403);
  assert.equal((await call(db,'accounting-staff-link',{staffId:x.chiefProfile.id,revision:2,telegramId:'10013'},x.deputy)).status,403);
  assert.equal((await call(db,'accounting-staff-save',{contacts:accountingContacts},x.chief)).status,403);
 }finally{db.sqlite.close()}
});
test('Accounting access cannot be transferred to a different account or shared by two contacts, and revocation immediately ends only that employee sessions',async()=>{
 const db=database();try{
  const x=await accountingSetup(db);
  assert.equal((await call(db,'accounting-staff-link',{staffId:x.chiefProfile.id,revision:2,telegramId:'10012'},x.owner)).status,409);
  assert.equal((await call(db,'accounting-staff-link',{staffId:x.chiefProfile.id,revision:1,telegramId:'10011'},x.owner)).status,409);
  assert.equal((await call(db,'accounting-staff-revoke',{staffId:x.chiefProfile.id,revision:2},x.owner)).status,200);
  assert.equal((await call(db,'accounting',undefined,x.chief)).status,401);assert.equal((await call(db,'overview',undefined,x.chief)).status,401);assert.equal((await call(db,'accounting',undefined,x.deputy)).status,200);
  assert.equal((await call(db,'accounting-staff-link',{staffId:x.chiefProfile.id,revision:3,telegramId:'10011'},x.owner)).status,400);
  assert.equal((await call(db,'accounting-staff-link',{staffId:x.chiefProfile.id,revision:3,telegramId:'10012'},x.owner)).status,409);
 }finally{db.sqlite.close()}
});
test('Accounting invoices require approval and payment reference, reject stale edits, duplicates and invalid dates, and signed records are immutable',async()=>{
 const db=database();try{
  const x=await accountingSetup(db),bill=accountingDoc('payable');assert.equal((await call(db,'accounting-record-save',bill,x.chief)).status,200);
  assert.equal((await call(db,'accounting-record-save',{...bill,id:crypto.randomUUID()},x.deputy)).status,409);
  assert.equal((await call(db,'accounting-record-save',{...bill,revision:1,date:'2030-02-30'},x.chief)).status,400);
  assert.equal((await call(db,'accounting-record-save',{...bill,revision:0},x.deputy)).status,409);
  const change={id:bill.id,revision:1,status:'paid',paymentReference:'ПП-11'};assert.equal((await call(db,'accounting-record-status',change,x.deputy)).status,409);
  assert.equal((await call(db,'accounting-record-status',{...change,status:'approved',paymentReference:''},x.deputy)).status,200);
  assert.equal((await call(db,'accounting-record-status',{...change,revision:2,paymentReference:''},x.chief)).status,400);
  assert.equal((await call(db,'accounting-record-status',{...change,revision:2},x.chief)).status,200);
  assert.equal((await call(db,'accounting-record-status',{...change,revision:2},x.deputy)).status,409);
  assert.equal((await call(db,'accounting-record-save',{...bill,revision:3,amount:1},x.deputy)).status,409);
  const act=accountingDoc('act');await call(db,'accounting-record-save',act,x.deputy);assert.equal((await call(db,'accounting-record-status',{id:act.id,revision:1,status:'signed',paymentReference:''},x.chief)).status,200);assert.equal((await call(db,'accounting-record-save',{...act,revision:2},x.deputy)).status,409);
  const data=await (await call(db,'accounting',undefined,x.deputy)).json() as {records:{id:string;status:string;paymentReference:string}[]};assert.equal(data.records.find((r:{id:string})=>r.id===bill.id)!.status,'paid');assert.equal(data.records.find((r:{id:string})=>r.id===bill.id)!.paymentReference,'ПП-11');
 }finally{db.sqlite.close()}
});
test('Concurrent chief/deputy creation cannot duplicate the same accounting document',async()=>{
 const db=database();try{
  const x=await accountingSetup(db),a=accountingDoc(),b={...a,id:crypto.randomUUID()};const r=await Promise.all([call(db,'accounting-record-save',a,x.chief),call(db,'accounting-record-save',b,x.deputy)]);assert.deepEqual(r.map(v=>v.status).sort(),[200,409]);assert.equal((db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_accounting_records').get()!).n,1);
 }finally{db.sqlite.close()}
});
function accountingFileRequest(token:string,kind='contract',recordId='',name='contract.pdf',content:BlobPart='%PDF-1.7\nCONFIDENTIAL-ACCOUNTING',origin='https://crm.test'){
 const form=new FormData();form.set('kind',kind);form.set('recordId',recordId);form.set('file',new File([content],name));return new Request('https://crm.test/api/work/accounting-file-upload',{method:'POST',headers:{origin,authorization:'Bearer '+token},body:form});
}
test('Accounting uploads remain private to their author and director, including between accountants',async()=>{
 const db=database();try{
  const x=await accountingSetup(db),installer=await login(db,'10008');await approve(db,x.owner,'10008','installer');const bucket=fakeBucket(),cfg={...config,accountingFiles:{bucket,encryptionKey:notificationKey}};
  const r=await handleWork(accountingFileRequest(x.chief),['accounting-file-upload'],db,cfg);assert.equal(r.status,200,await r.clone().text());const {id}=await r.json() as {id:string};const cipher=[...bucket.objects.values()][0] as Uint8Array;assert.equal(new TextDecoder().decode(cipher).includes('CONFIDENTIAL'),false);
  for(const token of [x.owner,x.chief]){const file=await call(db,'accounting-file/'+id,undefined,token,cfg);assert.equal(file.status,200);assert.match(file.headers.get('cache-control')!,/no-store/);assert.match(await file.text(),/CONFIDENTIAL-ACCOUNTING/);const data=await (await call(db,'accounting',undefined,token,cfg)).json() as {files:{object_key:string;iv:string}[]};assert.equal(data.files.length,1);assert.equal(data.files[0].object_key,undefined);assert.equal(data.files[0].iv,undefined)}
  assert.equal((await call(db,'accounting-file/'+id,undefined,x.deputy,cfg)).status,404);
  for(const token of [x.manager,x.outsider,installer]){assert.equal((await call(db,'accounting-file/'+id,undefined,token,cfg)).status,403);assert.equal((await handleWork(accountingFileRequest(token),['accounting-file-upload'],db,cfg)).status,403)}
  assert.equal((await handleWork(accountingFileRequest(x.chief,'realization','','fake.xlsx','<html>bad</html>'),['accounting-file-upload'],db,cfg)).status,415);
  assert.equal((await handleWork(accountingFileRequest(x.chief,'contract',crypto.randomUUID()),['accounting-file-upload'],db,cfg)).status,400);
  assert.equal((await handleWork(accountingFileRequest(x.chief,'contract','','contract.pdf','%PDF-1.7','https://evil.test'),['accounting-file-upload'],db,cfg)).status,403);assert.equal(bucket.objects.size,1);
 }finally{db.sqlite.close()}
});
function officeFixture(type:'xlsx'|'docx',macro=false){
 const names=['[Content_Types].xml',type==='xlsx'?'xl/workbook.xml':'word/document.xml',...(macro?['xl/vbaProject.bin']:[])],local:Buffer[]=[],central:Buffer[]=[];let offset=0;
 for(const name of names){const n=Buffer.from(name),l=Buffer.alloc(30);l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(20,4);l.writeUInt16LE(n.length,26);local.push(l,n);const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);central.push(c,n);offset+=30+n.length}
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(names.length,8);end.writeUInt16LE(names.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return new Uint8Array(Buffer.concat([...local,cd,end]));
}
test('Accounting accepts structurally valid DOCX/XLSX containers and rejects password/macro or malformed archives',async()=>{
 const {accountingMime}=await import('../lib/accounting-files.ts');assert.match(accountingMime(officeFixture('xlsx'),'Реализация по ТД.xlsx'),/spreadsheetml/);assert.match(accountingMime(officeFixture('docx'),'Договор.docx'),/wordprocessingml/);
 assert.throws(()=>accountingMime(officeFixture('xlsx',true),'file.xlsx'));assert.throws(()=>accountingMime(new Uint8Array([80,75,3,4,0,0]),'file.xlsx'));assert.equal(accountingMime(officeFixture('xlsx'),'archive.zip'),'application/octet-stream');assert.throws(()=>accountingMime(officeFixture('docx'),'wrong.xlsx'));
});
test('Realization reads live CRM contract and receipts, CSV protects formula-like text and contact provisioning never grants access',async()=>{
 const db=database();try{
  const x=await accountingSetup(db);const {id}=await (await call(db,'create',object,x.owner)).json() as {id:string};await call(db,'commercial',{orderId:id,quote:10000,contract:10000,revision:1},x.owner);await call(db,'payment',{orderId:id,amount:2500,requestId:crypto.randomUUID(),revision:2},x.deputy);
  const data=await (await call(db,'accounting',undefined,x.chief)).json() as AccountingData;assert.equal(data.orders[0].paid,2500);assert.equal(data.orders[0].balance,7500);
  const {accountingCsv}=await import('../lib/accounting-shared.ts');const csv=accountingCsv([{...data.orders[0],title:'=IMPORTXML("x")',client:'+CMD'}]);assert.ok(csv.startsWith('\uFEFF'));assert.match(csv,/'=IMPORTXML/);assert.match(csv,/'\+CMD/);
  const runtime=notificationRuntime(),cfg={...config,notifications:runtime};assert.equal((await call(db,'accounting-provision',{contacts:accountingContacts},'',cfg)).status,403);
  const req=reqForProvision({contacts:accountingContacts},runtime.runnerKey);const res=await handleWork(req,['accounting-provision'],db,cfg);assert.equal(res.status,200);assert.equal((db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_accounting_staff').get()!).n,2);
 }finally{db.sqlite.close()}
});
function reqForProvision(body:unknown,key:string){return new Request('https://crm.test/api/work/accounting-provision',{method:'POST',headers:{'Content-Type':'application/json','X-P1-Dispatch-Key':key},body:JSON.stringify(body)})}

async function engineeringSetup(db:TestDB){
 const owner=await login(db,'10001'),engineer=await login(db,'10004'),other=await login(db,'10014'),production=await login(db,'10015'),manager=await login(db,'10002');
 for(const [id,role] of [['10004','engineer'],['10014','engineer'],['10015','production'],['10002','manager']])await approve(db,owner,id,role);
 const {id}=await (await call(db,'create',{...object,engineerId:'tg-10004',productionId:'tg-10015',managerId:'tg-10002'},owner)).json() as {id:string};executionFixture(db,id);
 return {owner,engineer,other,production,manager,orderId:id};
}
const supplyInput=(orderId:string)=>({id:crypto.randomUUID(),orderId,revision:0,neededBy:'2026-11-15',comment:'Петли и ручки для дверей',items:[{name:'Петля дверная',article:'П-120',quantity:6,unit:'шт.'},{name:'Ручка',article:'Р-12',quantity:2,unit:'компл.'}]});
const statusInput=(id:string,revision:number,status:string,decision='')=>({id,revision,status,decision});
async function completePack(db:ReturnType<typeof database>,orderId:string,owner:string,revision:number,hasSource=false){
 const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
 for(const kind of ['contract','contract_appendix','client_invoice','client_act','expense_material','expense_glass','expense_paint','expense_production']){
  if(hasSource&&kind==='contract_appendix')continue;
  const id=crypto.randomUUID(),form=new FormData();
  for(const [k,v] of Object.entries({id,orderId,kind,title:'Документ '+kind}))form.set(k,v);
  form.set('file',new File(['%PDF-1.7\nTEST'],kind+'.pdf'));
  const req=new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+owner},body:form});
  assert.equal((await handleWork(req,['engineering-file-upload'],db,cfg)).status,200);
  if(kind.startsWith('expense_')){
   const receiptId=crypto.randomUUID();
   const confirmation={orderId,fileId:id,receiptId,revision,kopecks:1200};
   assert.equal((await call(db,'expense-confirm',confirmation,owner)).status,409);
   form.set('id',receiptId);form.set('kind','supplier_receipt');form.set('title',id);
   assert.equal((await handleWork(new Request(req.url,{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+owner},body:form}),['engineering-file-upload'],db,cfg)).status,200);
   assert.equal((await call(db,'expense-confirm',confirmation,owner)).status,200);
   revision++;
  }
 }
 const overview=await (await call(db,'object-documents/'+orderId,undefined,owner,cfg)).json() as {pack:{missing:string[];total:number}};
 assert.deepEqual(overview.pack,{missing:[],total:4800});
 const center=await (await call(db,'director-center',undefined,owner,cfg)).json() as {breakdown:import('../lib/object-costs.ts').CostRow[]};
 assert.deepEqual(center.breakdown.find(r=>r.id===orderId)?.docs,{metal:1200,glass:1200,paint:1200,factory:1200});
}
function engineeringUpload(token:string,orderId:string,id=crypto.randomUUID(),title='Дверной блок Д-1',content='%PDF-1.7\nENGINEERING-PRIVATE',name='Чертёж.pdf',origin='https://crm.test'){
 const form=new FormData();form.set('id',id);form.set('orderId',orderId);form.set('title',title);form.set('kind','drawing');form.set('file',new File([content],name));return new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin,authorization:'Bearer '+token},body:form});
}
function sourceUpload(token:string,orderId:string,id=crypto.randomUUID(),name='Приложение-1.pdf',content='%PDF-1.7\nINITIAL-DIMENSIONS'){
 const form=new FormData();form.set('id',id);form.set('orderId',orderId);form.set('title',name);form.set('kind','contract_appendix');form.set('file',new File([content],name));return new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+token},body:form});
}
test('Owner handoff exposes an assigned execution object only after its original specification is saved',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004'),manager=await login(db,'10002');await approve(db,owner,'10004','engineer');await approve(db,owner,'10002','manager');
  const bucket=fakeBucket(),cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}};
  const created=await call(db,'create',{...object,engineerId:'tg-10004',managerId:'tg-10002'},owner),{id}=await created.json() as {id:string};
  assert.deepEqual((await (await call(db,'overview',undefined,engineer)).json() as {orders:unknown[]}).orders,[]);
  assert.equal((await call(db,'object-documents/'+id,undefined,engineer,cfg)).status,404);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Проектирование',revision:1},engineer)).status,404);
  assert.equal((await call(db,'execution-handoff',{orderId:id,revision:1},manager,cfg)).status,409);
  const upload=await handleWork(sourceUpload(manager,id),['engineering-file-upload'],db,cfg);assert.equal(upload.status,200,await upload.clone().text());const fileId=(await upload.json() as {id:string}).id;
  assert.equal((await call(db,'engineering-file/'+fileId,undefined,engineer,cfg)).status,404);
  assert.doesNotMatch(new TextDecoder().decode([...bucket.objects.values()][0] as Uint8Array),/INITIAL-DIMENSIONS/);
  const handoff=await call(db,'execution-handoff',{orderId:id,revision:1},manager,cfg);assert.equal(handoff.status,200,await handoff.clone().text());
  const work=await (await call(db,'overview',undefined,engineer)).json() as {orders:{address:string;executionStage:string;salesStage:string;contract:number}[]};assert.equal(work.orders.length,1);assert.equal(work.orders[0].address,object.address);assert.equal(work.orders[0].executionStage,'Проектирование');assert.equal(work.orders[0].salesStage,undefined);assert.equal(work.orders[0].contract,undefined);
  const docs=await (await call(db,'object-documents/'+id,undefined,manager,cfg)).json() as {canManage:boolean;latestSourceVersion:number;files:{kind:string;title:string}[]};assert.equal(docs.canManage,true);assert.equal(docs.latestSourceVersion,1);assert.equal(docs.files[0].kind,'contract_appendix');assert.equal(docs.files[0].title,'Приложение №1 к договору');assert.match(await (await call(db,'engineering-file/'+fileId,undefined,manager,cfg)).text(),/INITIAL-DIMENSIONS/);
  assert.equal((await call(db,'execution-handoff',{orderId:id,revision:1},manager,cfg)).status,409);
  assert.equal((await call(db,'workflow',{orderId:id,pipeline:'execution',stage:'Не запущено',revision:2},owner)).status,200);
  assert.deepEqual((await (await call(db,'overview',undefined,engineer)).json() as {orders:unknown[]}).orders,[]);assert.equal((await call(db,'engineering-file/'+fileId,undefined,engineer,cfg)).status,404);
 }finally{db.sqlite.close()}
});
test('Original specification versions survive replacement, stay private from shop/other managers and cannot be rewritten by engineer',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),outsider=await login(db,'10003');await approve(db,x.owner,'10003','manager');const bucket=fakeBucket(),cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}};
  const firstId=crypto.randomUUID(),secondId=crypto.randomUUID();
  assert.equal((await handleWork(sourceUpload(x.manager,x.orderId,firstId),['engineering-file-upload'],db,cfg)).status,200);
  assert.equal((await handleWork(sourceUpload(x.manager,x.orderId,firstId),['engineering-file-upload'],db,cfg)).status,200);
  assert.equal((await handleWork(sourceUpload(x.owner,x.orderId,secondId,'Итоговое-приложение.pdf','%PDF-1.7\nREVISED-DIMENSIONS'),['engineering-file-upload'],db,cfg)).status,200);
  const docs=await (await call(db,'object-documents/'+x.orderId,undefined,x.owner,cfg)).json() as {files:{version:number}[];latestSourceVersion:number};assert.equal(docs.files.length,2);assert.equal(docs.latestSourceVersion,2);assert.deepEqual(docs.files.map((f:{version:number})=>f.version).sort(),[1,2]);assert.equal(bucket.objects.size,2);
  assert.match(await (await call(db,'engineering-file/'+firstId,undefined,x.manager,cfg)).text(),/INITIAL-DIMENSIONS/);
  assert.equal((await handleWork(sourceUpload(x.engineer,x.orderId),['engineering-file-upload'],db,cfg)).status,403);
  assert.equal((await handleWork(engineeringUpload(x.manager,x.orderId),['engineering-file-upload'],db,cfg)).status,403);
  assert.equal((await call(db,'engineering-file-status',{id:secondId,revision:1,status:'withdrawn'},x.engineer,cfg)).status,404);
  assert.equal((await call(db,'engineering-file/'+secondId,undefined,x.production,cfg)).status,404);assert.equal((await call(db,'engineering-file/'+secondId,undefined,outsider,cfg)).status,404);
  assert.equal((await call(db,'engineering-file-status',{id:secondId,revision:1,status:'withdrawn'},x.manager,cfg)).status,404);
  assert.equal((await call(db,'engineering-file-status',{id:secondId,revision:1,status:'withdrawn'},x.owner,cfg)).status,200);
  const after=await (await call(db,'object-documents/'+x.orderId,undefined,x.engineer,cfg)).json() as {latestSourceVersion:number;files:{version:number}[]};assert.equal(after.latestSourceVersion,0);assert.equal(after.files.some((f:{version:number})=>f.version===2),false);assert.equal((await call(db,'engineering-file/'+secondId,undefined,x.engineer,cfg)).status,404);
  await call(db,'workflow',{orderId:x.orderId,pipeline:'execution',stage:'Не запущено',revision:1},x.owner);assert.equal((await call(db,'execution-handoff',{orderId:x.orderId,revision:2},x.manager,cfg)).status,409);
 }finally{db.sqlite.close()}
});
test('Engineering drafts are encrypted and releasing them preserves author permissions',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),bucket=fakeBucket(),cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}};
  const r=await handleWork(engineeringUpload(x.engineer,x.orderId),['engineering-file-upload'],db,cfg);assert.equal(r.status,200,await r.clone().text());const {id}=await r.json() as {id:string};
  assert.doesNotMatch(new TextDecoder().decode([...bucket.objects.values()][0] as Uint8Array),/ENGINEERING-PRIVATE/);
  const get=async(token:string)=>(await (await call(db,'engineering',undefined,token,cfg)).json() as {files:{version:number}[]});
  assert.equal((await get(x.engineer)).files[0].version,1);assert.equal((await get(x.owner)).files.length,1);assert.equal((await get(x.production)).files.length,0);assert.equal((await get(x.other)).files.length,0);
  assert.equal((await call(db,'engineering-file/'+id,undefined,x.production,cfg)).status,404);assert.equal((await call(db,'engineering',undefined,x.manager,cfg)).status,403);
  assert.equal((await handleWork(engineeringUpload(x.production,x.orderId),['engineering-file-upload'],db,cfg)).status,403);
  assert.equal((await handleWork(engineeringUpload(x.other,x.orderId),['engineering-file-upload'],db,cfg)).status,404);
  assert.equal((await call(db,'engineering-file-status',{id,revision:1,status:'released'},x.engineer,cfg)).status,200);assert.equal((await get(x.production)).files.length,0);
  const download=await call(db,'engineering-file/'+id,undefined,x.engineer,cfg);assert.equal(download.status,200);assert.match(await download.text(),/ENGINEERING-PRIVATE/);assert.match(download.headers.get('cache-control')!,/no-store/);
  const productionData=JSON.stringify(await get(x.production));assert.doesNotMatch(productionData,/object_key|uploaded_by|"iv"|Test client|"contract"/);
 }finally{db.sqlite.close()}
});
test('Released versions supersede older files, new drafts do not replace shop documents, and withdrawal never silently restores an older drawing',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),bucket=fakeBucket(),cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}},ids=[crypto.randomUUID(),crypto.randomUUID()];
  for(const id of ids){const r=await handleWork(engineeringUpload(x.engineer,x.orderId,id),['engineering-file-upload'],db,cfg);assert.equal(r.status,200);if(id===ids[0])await call(db,'engineering-file-status',{id,revision:1,status:'released'},x.engineer,cfg);}
  const {engineeringFiles}=await import('../lib/engineering-files.ts');
  const state=JSON.parse(db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!.payload as string);
  const get=()=>engineeringFiles(db,state,{id:'tg-10015',role:'production',name:'Цех',active:true});
  assert.equal((await get())[0].id,ids[0]);await call(db,'engineering-file-status',{id:ids[1],revision:1,status:'released'},x.engineer,cfg);assert.equal((await get())[0].id,ids[1]);assert.equal((await get()).length,1);
  assert.equal((await call(db,'engineering-file/'+ids[0],undefined,x.production,cfg)).status,404);
  assert.equal((await call(db,'engineering-file-status',{id:ids[1],revision:1,status:'withdrawn'},x.engineer,cfg)).status,409);
  assert.equal((await call(db,'engineering-file-status',{id:ids[1],revision:2,status:'withdrawn'},x.engineer,cfg)).status,200);assert.equal((await get()).length,0);
  assert.equal((await call(db,'engineering-file-status',{id:ids[1],revision:3,status:'released'},x.engineer,cfg)).status,409);
  assert.equal((await call(db,'assign',{orderId:x.orderId,engineerId:'tg-10014',revision:1},x.owner)).status,200);
  assert.equal((await call(db,'engineering-file/'+ids[0],undefined,x.engineer,cfg)).status,404);assert.equal((await call(db,'engineering-file/'+ids[0],undefined,x.other,cfg)).status,404);
 }finally{db.sqlite.close()}
});
test('Engineering upload retries keep one version; forged file formats, oversized uploads and cross-origin writes leave no objects',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),bucket=fakeBucket(),cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}},id=crypto.randomUUID();
  for(let n=0;n<2;n++)assert.equal((await handleWork(engineeringUpload(x.engineer,x.orderId,id),['engineering-file-upload'],db,cfg)).status,200);
  assert.equal(bucket.objects.size,1);assert.equal((db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_engineering_files').get()!).n,1);
  for(const [content,name,code] of [['<html>bad</html>','wrong.pdf',415],['not DWG','wrong.dwg',415],['bad','wrong.dxf',415],['%PDF-'+ 'x'.repeat(10*1024*1024+65536),'big.pdf',413]] as const)assert.equal((await handleWork(engineeringUpload(x.engineer,x.orderId,crypto.randomUUID(),'Bad',content,name),['engineering-file-upload'],db,cfg)).status,code);
  assert.equal((await handleWork(engineeringUpload(x.engineer,x.orderId,crypto.randomUUID(),'Bad','%PDF-1.7','bad.pdf','https://evil.test'),['engineering-file-upload'],db,cfg)).status,403);assert.equal(bucket.objects.size,1);
  const {engineeringMime}=await import('../lib/engineering-files.ts');assert.equal(engineeringMime(new TextEncoder().encode('AC1032\x00CAD'),'drawing.dwg'),'application/acad');assert.equal(engineeringMime(new TextEncoder().encode('0\nSECTION\n2\nHEADER\n'),'drawing.dxf'),'application/dxf');assert.match(engineeringMime(officeFixture('xlsx'),'spec.xlsx'),/spreadsheetml/);
 }finally{db.sqlite.close()}
});
test('Supply requests persist items and author, isolate engineers and roles, and do not send drafts',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),messages:TestMessage[]=[],runtime=notificationRuntime(m=>{messages.push(m);return Response.json({ok:true,result:{message_id:80}})}),cfg=await connectNotifications(db,x.owner,runtime),body=supplyInput(x.orderId);
  assert.equal((await call(db,'supply-save',body,x.engineer,cfg)).status,200);assert.equal((await call(db,'supply-save',body,x.engineer,cfg)).status,200);assert.equal(messages.filter(m=>m.text.includes('заявка на материалы')).length,0);
  const data=await (await call(db,'engineering',undefined,x.engineer,cfg)).json() as {requests:{items:unknown[];authorId:string;status:string}[]};assert.equal(data.requests.length,1);assert.deepEqual(data.requests[0].items,body.items);assert.equal(data.requests[0].authorId,'tg-10004');assert.equal(data.requests[0].status,'draft');
  assert.equal((await (await call(db,'engineering',undefined,x.other,cfg)).json() as {requests:unknown[]}).requests.length,0);assert.equal((await (await call(db,'engineering',undefined,x.production,cfg)).json() as {requests:unknown[]}).requests.length,0);
  for(const token of [x.production,x.manager])assert.equal((await call(db,'supply-save',supplyInput(x.orderId),token,cfg)).status,403);
  assert.equal((await call(db,'supply-save',supplyInput(x.orderId),x.other,cfg)).status,404);
  assert.equal((await call(db,'supply-save',{...body,authorId:'tg-10001'},x.engineer,cfg)).status,400);
  const backup=await (await call(db,'backup',undefined,x.owner)).json() as {records:{supplyRequests:unknown[]}};assert.equal(backup.records.supplyRequests.length,1);
 }finally{db.sqlite.close()}
});
test('Submitting supply requests sends full items to only configured owner, with a direct link and no repeat after retries or runner restarts',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),messages:TestMessage[]=[],runtime=notificationRuntime(m=>{messages.push(m);return Response.json({ok:true,result:{message_id:81}})}),cfg=await connectNotifications(db,x.owner,runtime),body=supplyInput(x.orderId);
  await call(db,'supply-save',body,x.engineer,cfg);
  for(let n=0;n<2;n++)assert.equal((await call(db,'supply-status',statusInput(body.id,1,'submitted'),x.engineer,cfg)).status,200);
  const {runNotifications}=await import('../lib/notifications.ts');for(let n=0;n<2;n++)await runNotifications(db,{...runtime,ownerId:config.ownerId});
  const purchases=messages.filter(m=>m.text.includes('заявка на материалы'));assert.equal(purchases.length,1);const m=purchases[0];assert.equal(m.chat_id,10001);assert.match(m.text,/Петля дверная.*П-120.*6 шт\./);assert.match(m.text,/Ручка.*2 компл\./);assert.match(m.text,/15.11.2026/);assert.ok(m.reply_markup.inline_keyboard[0][0].web_app.url.endsWith('section=engineering&request='+body.id));assert.ok(m.text.length<4096);
  const data=await (await call(db,'engineering',undefined,x.owner,cfg)).json() as {requests:{delivery:string}[]};assert.equal(data.requests[0].delivery,'sent');
  assert.equal((await call(db,'supply-save',{...body,revision:2,comment:'Изменение'},x.engineer,cfg)).status,409);
 }finally{db.sqlite.close()}
});
test('Supply approval belongs to owner; revisions, date and item validation prevent unintended changes and concurrent decisions',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),body=supplyInput(x.orderId);
  for(const change of [{neededBy:'2026-02-30'},{items:[]},{items:[{...body.items[0],quantity:0}]},{items:[{...body.items[0],quantity:1.0001}]},{items:Array.from({length:16},()=>body.items[0])}])assert.equal((await call(db,'supply-save',{...body,...change},x.engineer)).status,400);
  await call(db,'supply-save',body,x.engineer);await call(db,'supply-status',statusInput(body.id,1,'submitted'),x.engineer);
  assert.equal((await call(db,'supply-status',statusInput(body.id,2,'approved'),x.engineer)).status,403);assert.equal((await call(db,'supply-status',statusInput(body.id,2,'rejected'),x.owner)).status,400);
  const results=await Promise.all([call(db,'supply-status',statusInput(body.id,2,'approved'),x.owner),call(db,'supply-status',statusInput(body.id,2,'rejected','Не требуется'),x.owner)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const request=(await (await call(db,'engineering',undefined,x.owner)).json() as {requests:{status:string}[]}).requests[0];if(request.status==='approved'){assert.equal((await call(db,'supply-status',statusInput(body.id,3,'ordered'),x.owner)).status,200);assert.equal((await call(db,'supply-status',statusInput(body.id,4,'received'),x.owner)).status,200);assert.equal((await call(db,'supply-status',statusInput(body.id,5,'cancelled'),x.owner)).status,409)}
 }finally{db.sqlite.close()}
});
test('Paused or missing bot never claims supply delivery, backlog resumes once connected, and cancelled or reassigned requests are not sent',async()=>{
 const {runNotifications,planNotifications}=await import('../lib/notifications.ts');
 const db=database();try{
  const x=await engineeringSetup(db),messages:TestMessage[]=[],runtime={...notificationRuntime(m=>{messages.push(m);return Response.json({ok:true,result:{message_id:82}})}),ownerId:config.ownerId};
  const body=supplyInput(x.orderId);await call(db,'supply-save',body,x.engineer);await call(db,'supply-status',statusInput(body.id,1,'submitted'),x.engineer);
  assert.equal((await runNotifications(db,runtime)).status,'not_configured');assert.equal(messages.length,0);await connectNotifications(db,x.owner,runtime);await runNotifications(db,runtime);assert.equal(messages.filter(m=>m.text.includes('заявка на материалы')).length,1);
  const cancelled=supplyInput(x.orderId);await call(db,'supply-save',cancelled,x.engineer);await call(db,'supply-status',statusInput(cancelled.id,1,'submitted'),x.engineer);
  const state=JSON.parse((db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!).payload as string);state.actors=[{id:'tg-10001',name:'Owner',role:'director',active:true},{id:'tg-10004',name:'Engineer',role:'engineer',active:true}];await planNotifications(db,state,0,Date.now(),config.ownerId);
  await call(db,'supply-status',statusInput(cancelled.id,2,'cancelled'),x.engineer);await runNotifications(db,runtime);assert.equal((db.sqlite.prepare("SELECT state FROM work_notification_outbox WHERE entity_id=?").get(cancelled.id)!).state,'cancelled');assert.equal(messages.filter(m=>m.text.includes('заявка на материалы')).length,1);
  const reassigned=supplyInput(x.orderId);await call(db,'supply-save',reassigned,x.engineer);await call(db,'supply-status',statusInput(reassigned.id,1,'submitted'),x.engineer);await call(db,'assign',{orderId:x.orderId,engineerId:'tg-10014',revision:1},x.owner);await runNotifications(db,runtime);assert.equal(messages.filter(m=>m.text.includes('заявка на материалы')).length,1);
 }finally{db.sqlite.close()}
});
test('An ambiguous supply notification remains visibly unknown and cannot be automatically duplicated',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db);let attempts=0;const runtime={...notificationRuntime(m=>{if(m.text.includes('заявка на материалы')){attempts++;throw new Error('timeout')}return Response.json({ok:true,result:{message_id:83}})}),ownerId:config.ownerId},cfg=await connectNotifications(db,x.owner,runtime),body=supplyInput(x.orderId);
  await call(db,'supply-save',body,x.engineer,cfg);await call(db,'supply-status',statusInput(body.id,1,'submitted'),x.engineer,cfg);
  const {runNotifications}=await import('../lib/notifications.ts');await runNotifications(db,runtime);await runNotifications(db,runtime);assert.equal(attempts,1);const data=await (await call(db,'engineering',undefined,x.owner,cfg)).json() as {requests:{delivery:string}[]};assert.equal(data.requests[0].delivery,'unknown');
 }finally{db.sqlite.close()}
});


test('Engineering retries compare the actual file contents and approved purchasing cannot be cancelled by the engineer',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),bucket=fakeBucket(),cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}},id=crypto.randomUUID();
  const first=await handleWork(engineeringUpload(x.engineer,x.orderId,id,'Same document','%PDF-1.7\nDATA-A'),['engineering-file-upload'],db,cfg);assert.equal(first.status,200);
  const changed=await handleWork(engineeringUpload(x.engineer,x.orderId,id,'Same document','%PDF-1.7\nDATA-B'),['engineering-file-upload'],db,cfg);assert.equal(changed.status,409);assert.equal(bucket.objects.size,1);
  const original=await call(db,'engineering-file/'+id,undefined,x.engineer,cfg);assert.match(await original.text(),/DATA-A/);
  const body=supplyInput(x.orderId);assert.equal((await call(db,'supply-save',{...body,items:[{name:'Tiny',article:'',quantity:0.0000000001,unit:'шт.'}]},x.engineer)).status,400);
  await call(db,'supply-save',body,x.engineer);await call(db,'supply-status',statusInput(body.id,1,'submitted'),x.engineer);await call(db,'supply-status',statusInput(body.id,2,'approved'),x.owner);
  assert.equal((await call(db,'supply-status',statusInput(body.id,3,'cancelled'),x.engineer)).status,403);
  assert.equal((await call(db,'supply-status',statusInput(body.id,3,'cancelled'),x.owner)).status,200);
 }finally{db.sqlite.close()}
});

test('Expired Telegram launch resumes only its own still-valid CRM session without creating or extending sessions',async()=>{const db=database();try{
 const owner=await login(db,'10001'),engineer=await login(db,'10002');await approve(db,owner,'10002','engineer');const old=signed('10002',{auth_date:String(Math.floor(Date.now()/1000)-900)});const count=()=>db.sqlite.prepare('SELECT COUNT(*) n FROM work_sessions').get()!.n;const before=count();const expires=db.sqlite.prepare('SELECT expires FROM work_sessions WHERE telegram_id=?').get('10002')!.expires;
 const resumed=await call(db,'auth',{initData:old},engineer);assert.equal(resumed.status,200);const body=await resumed.json() as {session:string;member:{role:string}};assert.equal(body.session,engineer);assert.equal(body.member.role,'engineer');assert.equal(count(),before);assert.equal(db.sqlite.prepare('SELECT expires FROM work_sessions WHERE telegram_id=?').get('10002')!.expires,expires);
 assert.equal((await call(db,'auth',{initData:old})).status,401);assert.equal((await call(db,'auth',{initData:old},owner)).status,401);assert.equal((await call(db,'auth',{initData:old.replace('10002','10003')},engineer)).status,401);
 db.sqlite.prepare('UPDATE work_sessions SET expires=0 WHERE telegram_id=?').run('10002');assert.equal((await call(db,'auth',{initData:old},engineer)).status,401);assert.equal(count(),before);
 }finally{db.sqlite.close()}});
test('Telegram login errors distinguish stale windows and absent signatures; revoked accounts cannot resume',async()=>{const db=database();try{
 const owner=await login(db,'10001'),user=await login(db,'10002');await approve(db,owner,'10002','engineer');const old=signed('10002',{auth_date:String(Math.floor(Date.now()/1000)-900)});
 const expired=await (await call(db,'auth',{initData:old})).json() as {code:string};assert.equal(expired.code,'telegram_expired');assert.ok(!JSON.stringify(expired).includes('10002'));
 const raw=new URLSearchParams(signed('10002'));raw.delete('signature');const missing=await (await call(db,'auth',{initData:raw.toString()})).json() as {code:string};assert.equal(missing.code,'telegram_missing_signature');
 db.sqlite.prepare("UPDATE work_members SET status='revoked' WHERE telegram_id='10002'").run();assert.equal((await call(db,'auth',{initData:old},user)).status,401);assert.equal((await call(db,'overview',undefined,user)).status,403);
 }finally{db.sqlite.close()}});


test('Sales desk filters combine manager, formatted phone, source and Moscow callback deadlines without including closed cards in attention',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');await approve(db,owner,'10002');
  const own=inquiryInput(),other={...inquiryInput(),client:'Другой клиент'},closed={...inquiryInput(),status:'Отказ',callback:''};
  for(const [b,token] of [[own,manager],[other,owner],[closed,manager]] as const)assert.equal((await call(db,'inquiry-create',b,token)).status,200);
  const data=await (await call(db,'overview',undefined,owner)).json() as SalesView,cards=salesCards(data.orders,data.inquiries,data.tasks),filter={query:'8 900 123 45 67',manager:'Мои',actorId:'tg-10002',attention:'Сегодня'};
  // 08:30Z is 11:30 Moscow: boundary remains due on the same local day.
  assert.deepEqual(filterSales(cards,filter,new Date('2026-11-02T08:30:00Z')).map(c=>c.id),[own.id]);
  assert.equal(filterSales(cards,{...filter,query:'Веранды'},new Date('2026-11-02T08:31:00Z')).length,1);
  assert.equal(filterSales(cards,{...filter,query:'неизвестный'},new Date('2026-11-02T08:31:00Z')).length,0);
  assert.equal(filterSales(cards,{...filter,attention:'Просроченные'},new Date('2026-11-02T08:29:00Z')).length,0);
  assert.equal(filterSales(cards,{...filter,attention:'Просроченные'},new Date('2026-11-02T08:31:00Z')).length,1);
  assert.equal(cards.find(c=>c.id===closed.id)?.stage,'Отказ');
  const managerData=await (await call(db,'overview',undefined,manager)).json() as SalesView;
  assert.equal(salesCards(managerData.orders,managerData.inquiries,managerData.tasks).some(c=>c.id===other.id),false);
 }finally{db.sqlite.close()}
});

async function viewCall(db:TestDB,token:string,role:string,path:string,body?:unknown,member=''){
 const request=req(path,body,token),headers=new Headers(request.headers);headers.set('X-P1-View-Role',role);if(member)headers.set('X-P1-View-Member',member);
 return handleWork(new Request(request,{headers}),path.split('/'),db,config);
}
test('Owner role view uses the selected active employee scope, never changes identity and rejects writes or non-owner impersonation',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),engineer=await login(db,'10003');await approve(db,owner,'10002','manager');await approve(db,owner,'10003','engineer');
  const created=await call(db,'create',{...object,managerId:'tg-10002',engineerId:'tg-10003'},owner),{id}=await created.json() as {id:string};executionFixture(db,id);
  await call(db,'create',{...object,title:'Other owner order'},owner);
  const plain=await (await viewCall(db,owner,'engineer','overview')).json() as {actor:{role:string};orders:unknown[]};assert.equal(plain.actor.role,'engineer');assert.equal(plain.orders.length,0);
  const scoped=await (await viewCall(db,owner,'engineer','overview',undefined,'10003')).json() as {orders:{id:string;salesStage:string;contract:number}[]};assert.deepEqual(scoped.orders.map((o:{id:string})=>o.id),[id]);assert.equal(scoped.orders[0].salesStage,undefined);assert.equal(scoped.orders[0].contract,undefined);
  const managerData=await (await viewCall(db,owner,'manager','overview',undefined,'10002')).json() as {orders:{id:string}[]};assert.deepEqual(managerData.orders.map((o:{id:string})=>o.id),[id]);
  for(const token of [manager,engineer])assert.equal((await viewCall(db,token,'accountant','overview')).status,403);
  assert.equal((await viewCall(db,owner,'engineer','overview',undefined,'10002')).status,403);
  assert.equal((await viewCall(db,owner,'director','overview')).status,400);
  assert.equal((await viewCall(db,owner,'engineer','team')).status,403);assert.equal((await viewCall(db,owner,'engineer','backup')).status,403);
  const snapshot=JSON.stringify(db.sqlite.prepare('SELECT * FROM work_records').all());
  for(const path of ['workflow','approve','notifications-settings','browser-code','logout','accounting-record-save','engineering-file-status','notifications-dispatch','auth','browser-auth'])assert.equal((await viewCall(db,owner,'manager',path,{})).status,403,path);
  assert.equal(JSON.stringify(db.sqlite.prepare('SELECT * FROM work_records').all()),snapshot);
  const me=await (await call(db,'me',undefined,owner)).json() as {member:{role:string};isOwner:boolean};assert.equal(me.member.role,'director');assert.equal(me.isOwner,true);
  await call(db,'revoke',{telegramId:'10003'},owner);assert.equal((await viewCall(db,owner,'engineer','overview',undefined,'10003')).status,403);
 }finally{db.sqlite.close()}
});
test('Owner accounting role template shows the shared workspace without granting accountant access or exposing owner controls',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),accountant=await accountantSession(db,owner,'10002');
  const r=await viewCall(db,owner,'accountant','accounting');assert.equal(r.status,200,await r.clone().text());const data=await r.json() as {isOwner:boolean;candidates:unknown[];me:null};assert.equal(data.isOwner,false);assert.deepEqual(data.candidates,[]);assert.equal(data.me,null);
  assert.equal((await viewCall(db,owner,'accountant','accounting',undefined,'10002')).status,403);assert.equal((await call(db,'accounting',undefined,accountant)).status,403);
  const m=await (await call(db,'me',undefined,accountant)).json() as {member:{role:string};isOwner:boolean};assert.equal(m.member.role,'accountant');assert.equal(m.isOwner,false);
 }finally{db.sqlite.close()}
});


test('Callback filters use the Moscow calendar and exclude closed inquiries',()=>{
 const now=new Date('2026-11-27T21:30:00Z');
 const lead={status:'Перезвонить',callback:'2026-11-28T08:00:00Z'} as InquiryRow;
 const late={...lead,callback:'2026-11-27T20:59:00Z'};
 assert.equal(matchesCallbackPeriod(lead,'На сегодня',now),true);
 assert.equal(matchesCallbackPeriod(late,'На сегодня',now),false);
 assert.equal(matchesCallbackPeriod(late,'Просроченные',now),true);
 assert.equal(matchesCallbackPeriod({...lead,callback:''},'Без срока',now),true);
 assert.equal(matchesCallbackPeriod({...lead,status:'Отказ',callback:''},'Без срока',now),false);
 assert.equal(matchesCallbackPeriod({...late,orderId:'existing'},'Просроченные',now),false);
});

test('Operations share private receipts with accounting, keep document-only receipts out of stock, and restrict directory writes',async()=>{
 const db=database();try{
  const x=await accountingSetup(db),engineer=await login(db,'10004'),installer=await login(db,'10008');
  await approve(db,x.owner,'10004','engineer');await approve(db,x.owner,'10008','installer');
  const bucket=fakeBucket(),cfg={...config,accountingFiles:{bucket,encryptionKey:notificationKey}};
  const dealer={id:crypto.randomUUID(),revision:0,kind:'dealer',name:'Тестовый дилер',region:'Тульская область',city:'Тула',contact:'',phone:'+7 900 000 00 00',email:'',website:'',assortment:'',note:''};
  assert.equal((await call(db,'directory-save',dealer,x.owner,cfg)).status,200);
  const supplier={...dealer,kind:'hardware',id:crypto.randomUUID(),name:'Поставщик фурнитуры'};
  assert.equal((await call(db,'directory-save',supplier,x.owner,cfg)).status,200);
  assert.equal((await call(db,'directory-save',{...supplier,revision:1,contact:'Отдел продаж'},x.chief,cfg)).status,200);
  assert.equal((await call(db,'directory-save',{...dealer,revision:1},installer,cfg)).status,403);
  const book=await (await call(db,'suppliers',undefined,x.chief,cfg)).json() as {rows:{id:string}[]};
  assert.deepEqual(book.rows.map((row:{id:string})=>row.id),[supplier.id]);
  const doc=await handleWork(accountingFileRequest(x.owner,'coating_document',supplier.id,'catalog.bin','SUPPLIER-CATALOG'),['supplier-file-upload'],db,cfg);
  assert.equal(doc.status,200,await doc.clone().text());
  const {id:supplierFile}=await doc.json() as {id:string};
  assert.equal(await (await call(db,'supplier-file/'+supplierFile,undefined,x.chief,cfg)).text(),'SUPPLIER-CATALOG');
  assert.equal((await call(db,'accounting-file/'+supplierFile,undefined,x.chief,cfg)).status,404);
  assert.equal((await call(db,'directory-save',{...dealer,id:crypto.randomUUID()},x.owner,cfg)).status,409);
  const receipt={id:crypto.randomUUID(),direction:'document',date:'2026-11-28',warehouse:'Основной',sku:'',item:'',unit:'шт.',quantity:0,counterparty:'Поставщик',document:'42',orderId:'',note:''};
  assert.equal((await call(db,'stock-save',receipt,engineer,cfg)).status,200);
  assert.equal((await call(db,'stock-save',receipt,engineer,cfg)).status,200);
  assert.equal((await call(db,'stock-save',receipt,x.chief,cfg)).status,403);
  const incoming={...receipt,id:crypto.randomUUID(),direction:'in',sku:'A-1',item:'Профиль',unit:'м',quantity:1.25};
  assert.equal((await call(db,'stock-save',incoming,engineer,cfg)).status,200);
  assert.equal((await call(db,'stock-save',{...incoming,id:crypto.randomUUID(),direction:'out',quantity:2},engineer,cfg)).status,409);
  assert.equal((await call(db,'stock-save',{...incoming,id:crypto.randomUUID(),direction:'out',quantity:.75},engineer,cfg)).status,200);
  const response=await handleWork(accountingFileRequest(engineer,'stock_receipt',receipt.id,'receipt.pdf','%PDF-1.7 PRIVATE-STOCK'),['stock-file-upload'],db,cfg);
  assert.equal(response.status,200,await response.clone().text());const {id}=await response.json() as {id:string};
  assert.equal((await call(db,'stock-file/'+id,undefined,x.manager,cfg)).status,403);
  assert.equal((await call(db,'accounting-file/'+id,undefined,x.chief,cfg)).status,404);
  const downloaded=await call(db,'stock-file/'+id,undefined,engineer,cfg);
  assert.equal(await downloaded.text(),'%PDF-1.7 PRIVATE-STOCK');
  const stock=await (await call(db,'stock',undefined,x.chief,cfg)).json() as {rows:unknown[];files:unknown[];balances:{quantity:number}[]};
  assert.equal(stock.rows.length,3);assert.equal(stock.files.length,0);assert.equal(stock.balances[0].quantity,.5);
  assert.doesNotMatch(new TextDecoder().decode([...bucket.objects.values()][0] as Uint8Array),/PRIVATE-STOCK/);
 }finally{db.sqlite.close()}
});

test('Contract and quote uploads stay on the assigned object and hidden from engineering and production',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db);
  const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  for(const kind of ['contract','quotation']){
   const id=crypto.randomUUID(),form=new FormData();
   for(const [key,value] of Object.entries({id,kind,orderId:x.orderId,title:kind}))form.set(key,value);
   form.set('file',new File(['%PDF-1.7\nCOMMERCIAL'],kind+'.pdf'));
   const req=new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+x.manager},body:form});
   const saved=await handleWork(req,['engineering-file-upload'],db,cfg);
   assert.equal(saved.status,200,await saved.clone().text());
   assert.match(await (await call(db,'engineering-file/'+id,undefined,x.manager,cfg)).text(),/COMMERCIAL/);
   for(const token of [x.engineer,x.production])assert.equal((await call(db,'engineering-file/'+id,undefined,token,cfg)).status,404);
  }
  const workspace=await (await call(db,'object-documents/'+x.orderId,undefined,x.manager,cfg)).json() as {files:unknown[];latestSourceVersion:number};
  assert.equal(workspace.files.length,2);assert.equal(workspace.latestSourceVersion,0);
  const change=await call(db,'details',{orderId:x.orderId,revision:1,clientType:'company'},x.manager,cfg);
  assert.equal(change.status,200,await change.clone().text());
  const overview=await (await call(db,'overview',undefined,x.manager,cfg)).json() as {orders:{id:string;clientType:string}[]};
  assert.equal(overview.orders.find((o:{id:string})=>o.id===x.orderId)!.clientType,'company');
 }finally{db.sqlite.close()}
});

test('Coating quotes stay in CRM and only the linked driver receives a route once',async()=>{
 const {runNotifications}=await import('../lib/notifications.ts');
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004'),installer=await login(db,'10008');
  await approve(db,owner,'10004','engineer');await approve(db,owner,'10008','installer');
  const sent:TestMessage[]=[];
  const runtime=notificationRuntime(body=>{sent.push(body);return Response.json({ok:true,result:{message_id:77}})});
  const cfg=await connectNotifications(db,owner,runtime);
  const base={revision:0,region:'Москва',city:'Москва',contact:'',phone:'89990000000',email:'',website:'',assortment:'',note:''};
  const supplier={...base,id:crypto.randomUUID(),kind:'coating',name:'Покраска A'};
  const driver={...base,id:crypto.randomUUID(),kind:'driver',name:'Водитель A',legalForm:'ИП',telegramActorId:'tg-10008'};
  for(const data of [supplier,driver])assert.equal((await call(db,'directory-save',data,owner,cfg)).status,200);
  assert.equal((await call(db,'equipment',undefined,installer,cfg)).status,403);
  const machine={id:crypto.randomUUID(),name:'Пила',model:'M',serial:'S-1',started:'2026-11-28'};
  assert.equal((await call(db,'equipment-save',machine,engineer,cfg)).status,200);
  assert.equal((await call(db,'equipment-save',{id:crypto.randomUUID(),equipmentId:machine.id,kind:'Замена масла',date:'2026-11-28',details:'ISO VG 68'},engineer,cfg)).status,200);
  const id=crypto.randomUUID();
  assert.equal((await call(db,'coating-save',{id,action:'create',orderId:'',profile:'Профиль А',color:'RAL 7040',quantity:'70 м',deadline:'2026-12-01',pickup:'Вешки 24А',suppliers:[supplier.id]},owner,cfg)).status,200);
  assert.equal((await call(db,'coating-save',{id,action:'quote',revision:1,supplierId:supplier.id,price:9000,ready:'2026-11-30',note:''},owner,cfg)).status,200);
  const assign={id,action:'assign',revision:2,supplierId:supplier.id,driverId:driver.id,destination:'Адрес покраски'};
  assert.equal((await call(db,'coating-save',assign,owner,cfg)).status,200);
  await runNotifications(db,runtime);
  assert.equal(sent.length,1);assert.equal(sent[0].chat_id,10008);
  assert.match(sent[0].text,/Вешки 24А[\s\S]*Адрес покраски/);
  assert.doesNotMatch(sent[0].text,/9000/);
  const data=await (await call(db,'coating',undefined,owner,cfg)).json() as {rows:{delivery:string;routeRecipient:string}[]};
  assert.equal(data.rows[0].delivery,'sent');assert.equal(data.rows[0].routeRecipient,undefined);
 }finally{db.sqlite.close()}
});

test('Logistics links trips, scopes the driver inbox and dispatches one notification per trip',async()=>{
 const {runNotifications}=await import('../lib/notifications.ts');
 const db=database();try{
  const x=await installerSetup(db),sent:TestMessage[]=[];
  const runtime=notificationRuntime(body=>{sent.push(body);return Response.json({ok:true,result:{message_id:77}})});
  const cfg=await connectNotifications(db,x.owner,runtime);
  const driver={id:crypto.randomUUID(),revision:0,kind:'driver',name:'Водитель',region:'',city:'',contact:'',phone:'+79000000000',email:'',website:'',assortment:'',note:'',legalForm:'ИП',telegramActorId:x.profile.telegramActorId};
  assert.equal((await call(db,'directory-save',driver,x.owner,cfg)).status,200);
  const trip={id:crypto.randomUUID(),action:'create',kind:'profile',orderId:x.orderId,driverId:driver.id,cargo:'Профиль 70 м',pickup:'Склад поставщика',destination:'Покраска',deadline:'2030-03-20',note:''};
  const create=await call(db,'logistics-save',trip,x.manager,cfg);
  assert.equal(create.status,200,await create.clone().text());
  assert.equal((await call(db,'logistics-save',trip,x.manager,cfg)).status,200);
  const own=(await (await call(db,'logistics',undefined,x.installer,cfg)).json() as {rows:{routeRecipient:string}[]}).rows;
  assert.equal(own.length,1);assert.equal(own[0].routeRecipient,undefined);
  assert.deepEqual((await (await call(db,'logistics',undefined,x.other,cfg)).json() as {rows:unknown[]}).rows,[]);
  assert.equal((await call(db,'logistics-save',{id:trip.id,action:'status',revision:1,status:'in_transit'},x.other,cfg)).status,404);
  assert.equal((await call(db,'logistics-save',{id:trip.id,action:'status',revision:1,status:'in_transit'},x.installer,cfg)).status,200);
  assert.equal((await call(db,'logistics-save',{...trip,id:crypto.randomUUID(),kind:'coating_back',previousId:trip.id,pickup:'Покраска',destination:'Цех'},x.manager,cfg)).status,200);
  await runNotifications(db,runtime);await runNotifications(db,runtime);
  const routes=sent.filter(message=>message.text.includes("Груз: Профиль 70 м"));
  assert.equal(routes.length,2);
  assert.ok(routes.every(message=>message.chat_id===10008));
  assert.ok(routes.some(message=>message.text.includes("Склад поставщика")));
 }finally{db.sqlite.close()}
});

test('Storage overview and structured export are restricted to the owner and omit private storage credentials',async()=>{
 const db=database();try{
  const x=await accountingSetup(db);
  const snapshot=await call(db,'storage-status',undefined,x.owner);
  assert.equal(snapshot.status,200);
  assert.equal((await snapshot.json() as {files:Record<string,number>}).files['Документы объектов'],0);
  assert.equal((await call(db,'storage-status',undefined,x.chief)).status,403);
  assert.equal((await viewCall(db,x.owner,'manager','storage-status')).status,403);
  const payload=await (await call(db,'backup',undefined,x.owner)).json() as {fileInventory:Record<string,unknown[]>;accounting:unknown[]};
  assert.deepEqual(payload.fileInventory['Документы объектов'],[]);
  assert.ok(Array.isArray(payload.accounting));
  assert.doesNotMatch(JSON.stringify(payload),/object_key|token_hash|ciphertext/);
 }finally{db.sqlite.close()}
});

test('Recovery archive restores the database and original arbitrary-format attachment into an isolated folder',async()=>{
 const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {restoreRecovery}=await import('../scripts/restore-recovery.mjs');
 const folder=await mkdtemp(join(tmpdir(),'p1-recovery-'));
 const db=database();try{
  db.sqlite.exec(readFileSync(new URL('../drizzle/0006_fair_scarlet_witch.sql',import.meta.url),'utf8'));
  const x=await engineeringSetup(db),bucket=fakeBucket();
  bucket.list=async()=>({objects:[],truncated:false,delimitedPrefixes:[]});
  const cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey}};
  const id=crypto.randomUUID(),form=new FormData();
  for(const [key,value] of Object.entries({id,kind:'quotation',orderId:x.orderId,title:'КП'}))form.set(key,value);
  const original=Buffer.from('data for custom production format');
  form.set('file',new File([original],'quote.ps5'));
  const req=new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+x.manager},body:form});
  assert.equal((await handleWork(req,['engineering-file-upload'],db,cfg)).status,200);
  assert.equal((await call(db,'recovery-snapshot',undefined,x.manager,cfg)).status,403);



  const downloaded=await call(db,'recovery-snapshot',undefined,x.owner,cfg);
  assert.equal(downloaded.status,200);
  const archive=join(folder,'archive.ndjson'),target=join(folder,'restored');
  const body=await downloaded.text();await writeFile(archive,body);
  assert.doesNotMatch(body,/work_sessions|token_hash|data for custom production format/);
  assert.equal((await restoreRecovery(archive,target)).files,1);
  const restored=new DatabaseSync(join(target,'crm.sqlite'));try{
   assert.equal((restored.prepare('SELECT COUNT(*) AS n FROM work_sessions').get()!).n,0);
   const entry=restored.prepare('SELECT * FROM work_engineering_files WHERE id=?').get(id) as {object_key:string;iv:string};
   const stored=await readFile(join(target,'bucket',entry.object_key));
   const key=await crypto.subtle.importKey('raw',Buffer.from(notificationKey,'base64'),'AES-GCM',false,['decrypt']);
   const decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(entry.iv,'base64'),additionalData:new TextEncoder().encode('p1-engineering-v1:'+id+':'+x.orderId+':quotation')},key,stored);
   assert.deepEqual(Buffer.from(decrypted),original);
  }finally{restored.close();}
  await writeFile(archive,body.replace(/\{"type":"complete"[^\n]*\n$/,''));
  await assert.rejects(restoreRecovery(archive,join(folder,'truncated')),/Incomplete/);
 }finally{db.sqlite.close();await rm(folder,{recursive:true,force:true});}
});

test('Supplier email queue uses one message per approved recipient and never retries an ambiguous send',async()=>{
 const {claimSupplierMail,confirmSupplierMail}=await import('../lib/supplier-mail.ts');
 const db=database();try{
  const owner=await login(db,'10001');
  const partner={id:crypto.randomUUID(),revision:0,kind:'coating',name:'Покраска А',region:'',city:'',contact:'',phone:'',email:'supplier@example.test',website:'',assortment:'',note:''};
  assert.equal((await call(db,'directory-save',partner,owner)).status,200);
  const id=crypto.randomUUID(),order={id,action:'create',orderId:'',profile:'Профиль',color:'RAL 7040',quantity:'100 м',deadline:'2026-12-15',pickup:'Закрытый адрес',suppliers:[partner.id]};
  assert.equal((await call(db,'coating-save',order,owner)).status,200);
  assert.equal((await call(db,'supplier-mail-claim',{},owner)).status,403);
  for(const expected of [1,0]){
   const r=await call(db,'supplier-mail-queue',{id,revision:1},owner);
   assert.equal(r.status,200);assert.equal((await r.json() as {queued:number}).queued,expected);
  }
  const [one,two]=await Promise.all([claimSupplierMail(db),claimSupplierMail(db)]);
  const message=one??two;
  assert.ok(message);assert.equal(message.to,partner.email);assert.doesNotMatch(message.body,/Закрытый адрес/);
  assert.equal(Number(!!one)+Number(!!two),1);
  await confirmSupplierMail(db,{id:message.id,status:'unknown'});
  assert.equal(await claimSupplierMail(db),null);
  assert.equal((await (await call(db,'coating',undefined,owner)).json() as {rows:{mail:{state:string}[]}[]}).rows[0].mail[0].state,'unknown');
 }finally{db.sqlite.close();}
});

test('Generated bills freeze President requisites and 22 percent VAT, preserve retries and isolate private profiles',async()=>{
 const {claimBillMail,confirmBillMail}=await import('../lib/billing-mail.ts');
 const db=database();try{
  const x=await installerSetup(db);
  const seller={legalForm:'ИП',name:'ИП Тестовый',taxId:'123456789012',kpp:'',address:'Адрес исполнителя',bank:'Банк исполнителя',bik:'000000021',account:'00000000000000000028',correspondent:'00000000000000000026',email:'own@example.test',phone:'+79000000000'};
  assert.equal((await call(db,'bill-party-save',{party:seller},x.installer)).status,200);
  const raw={id:crypto.randomUUID(),date:'2030-03-20',due:'2030-03-27',orderId:'',seller,vatRate:'22',note:'Договор 1',lines:[{name:'Монтаж',unit:'м²',quantity:2,price:610}]};
  assert.equal((await call(db,'bill-create',raw,x.installer)).status,200);
  assert.equal((await call(db,'bill-create',raw,x.installer)).status,200);
  assert.equal((await call(db,'bill-create',{...raw,note:'Изменённый договор'},x.installer)).status,409);
  assert.equal((await call(db,'bill-create',{...raw,id:crypto.randomUUID(),vatRate:'20'},x.installer)).status,400);
  assert.equal((await call(db,'bill-create',{...raw,id:crypto.randomUUID(),lines:[{name:'Ошибка',unit:'шт',quantity:-1,price:610}]},x.installer)).status,400);
  const own=await (await call(db,'billing',undefined,x.installer)).json() as {bills:{total:number;vat:number;buyer:{taxId:string};number:string}[];buyer:import('../lib/billing-shared.ts').BillParty};
  assert.equal(own.bills.length,1);assert.equal(own.bills[0].total,122000);assert.equal(own.bills[0].vat,22000);assert.equal(own.bills[0].buyer.taxId,'0000000030');
  assert.equal(own.bills[0].number,'P1-2030-00001');
  const other=await (await call(db,'billing',undefined,x.other)).json() as {bills:unknown[];ownParty:unknown};assert.deepEqual(other.bills,[]);assert.equal(other.ownParty,null);
  const finance=await (await call(db,'billing',undefined,x.accountant)).json() as {bills:unknown[]};assert.equal(finance.bills.length,1);
  assert.equal((await call(db,'bill-mail-queue',{id:raw.id,to:'arbitrary@example.test'},x.other)).status,404);
  assert.equal((await call(db,'bill-mail-queue',{id:raw.id,to:'arbitrary@example.test'},x.installer)).status,403);
  const queued=await call(db,'bill-mail-queue',{id:raw.id,to:'billing@example.invalid'},x.installer);assert.equal(queued.status,200);
  await call(db,'bill-mail-queue',{id:raw.id,to:'billing@example.invalid'},x.installer);
  const claimed=await claimBillMail(db);assert.ok(claimed);assert.ok(claimed.id);assert.match(claimed.body,/0000000030/);assert.equal(claimed.to,'billing@example.invalid');
  assert.equal(await claimBillMail(db),null);
  await confirmBillMail(db,{id:claimed.id,status:'sent',messageId:'gmail_12345'});
  assert.equal(await claimBillMail(db),null);
  const sent=await (await call(db,'billing',undefined,x.accountant)).json() as {mail:{state:string}[]};assert.equal(sent.mail[0].state,'sent');
  const buyer={...own.buyer,bank:'Банк после обновления'};
  assert.equal((await call(db,'company-party-save',{party:buyer,revision:0},x.manager)).status,403);
  assert.equal((await call(db,'company-party-save',{party:buyer,revision:0},x.owner)).status,200);
  const frozen=await (await call(db,'billing',undefined,x.accountant)).json() as {buyer:{bank:string};bills:{buyer:{bank:string}}[]};
  assert.equal(frozen.buyer.bank,'Банк после обновления');assert.notEqual(frozen.bills[0].buyer.bank,frozen.buyer.bank);
  assert.equal((await call(db,'company-party-save',{party:buyer,revision:0},x.owner)).status,409);
  const cfg={...config,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const doc=await handleWork(accountingFileRequest(x.installer,'party_document','tg-10008','requisites.docx','requisites'),['party-file-upload'],db,cfg);
  assert.equal(doc.status,200,await doc.clone().text());const {id:docId}=await doc.json() as {id:string};
  assert.equal((await call(db,'party-file/'+docId,undefined,x.other,cfg)).status,404);
  assert.equal((await call(db,'party-file/'+docId,undefined,x.manager,cfg)).status,404);
  assert.equal(await (await call(db,'party-file/'+docId,undefined,x.installer,cfg)).text(),'requisites');
  assert.equal((await call(db,'bill-create',{...raw,id:crypto.randomUUID(),lines:Array.from({length:30},()=>({name:'Длинное наименование '.repeat(10),unit:'шт',quantity:1,price:122}))},x.installer)).status,200);

 }finally{db.sqlite.close()}
});

test('Only authorized finance staff edit contractor contacts while preserving bank and Telegram details',async()=>{
 const db=database();try{
  const x=await installerSetup(db);
  const raw={id:x.profile.id,revision:1,name:x.profile.name,phone:x.profile.phone,email:'work@example.test',car:'Обновлённый автомобиль',legalStatus:x.profile.legalStatus,companyName:'',notes:'Рабочие данные'};
  assert.equal((await call(db,'installer-contact-save',{...raw,account:'00000000000000000000'},x.manager)).status,403);
  assert.equal((await call(db,'installer-contact-save',raw,x.accountant)).status,200);
  const finance=await (await call(db,'installers',undefined,x.accountant)).json() as {profiles:{account:string;telegramActorId:string;email:string}[]};
  assert.equal(finance.profiles[0].account,x.profile.account);assert.equal(finance.profiles[0].telegramActorId,x.profile.telegramActorId);
  assert.equal(finance.profiles[0].email,'work@example.test');
  assert.equal((await call(db,'installers',undefined,x.manager)).status,403);
 }finally{db.sqlite.close()}
});

test('Every approved role has a private calendar, reminders are delivered once and cancelled events are suppressed',async()=>{
 const {runNotifications}=await import('../lib/notifications.ts');
 const {calendarIcs}=await import('../lib/calendar.ts');
 const db=database();try{
  const x=await installerSetup(db);
  const more:string[]=[];
  for(const [id,role] of [['10004','engineer'],['10005','production'],['10012','partner'],['10011','customer']]){const token=await login(db,id);await approve(db,x.owner,id,role);more.push(token);}
  const date='2030-03-20T09:00:00+03:00';
  const raw={id:crypto.randomUUID(),revision:0,title:'Перезвонить клиенту',start:date,note:'Проверить срок',remindMinutes:0};
  for(const token of [x.owner,x.manager,x.accountant,x.installer,x.other,...more]){
   const id=crypto.randomUUID();
   assert.equal((await call(db,'calendar-save',{...raw,id},token)).status,200);
   const own=await (await call(db,'calendar',undefined,token)).json() as {items:{personal:boolean;id:string}[]};
   assert.equal(own.items.filter((e:{personal:boolean})=>e.personal).length,1);
   assert.equal(own.items.find((e:{personal:boolean})=>e.personal)!.id,id);
   if(token===x.installer)raw.id=id;
  }
  assert.equal((await call(db,'calendar-save',{...raw,revision:1,title:'Чужое событие'},x.other)).status,404);
  const installerData=await (await call(db,'calendar',undefined,x.installer)).json() as {items:import('../lib/calendar.ts').CalendarItem[]};
  const exported=calendarIcs(installerData.items);
  assert.match(exported,/BEGIN:VALARM/);assert.match(exported,/Перезвонить/);
  const sent:TestMessage[]=[],runtime=notificationRuntime(body=>{sent.push(body);return Response.json({ok:true,result:{message_id:77}})});
  await connectNotifications(db,x.owner,runtime);
  const cancelledId=crypto.randomUUID();
  await call(db,'calendar-save',{...raw,id:cancelledId,title:'Отменённое напоминание'},x.installer);
  await call(db,'calendar-save',{id:cancelledId,revision:1,action:'status',status:'cancelled'},x.installer);
  const now=Date.parse(date)+1000;
  await runNotifications(db,runtime,{now,max:10});await runNotifications(db,runtime,{now,max:10});
  const personal=sent.filter(m=>m.text.includes('Перезвонить клиенту'));
  assert.equal(personal.length,9);assert.ok(sent.every(m=>!m.text.includes('Отменённое напоминание')));assert.ok(personal.some(m=>m.chat_id===10008));
  assert.equal((await call(db,'calendar-save',{id:raw.id,revision:1,action:'status',status:'cancelled'},x.installer)).status,200);
  const changed=await call(db,'calendar-save',{...raw,revision:1},x.installer);assert.equal(changed.status,409);
 }finally{db.sqlite.close()}
});

test('Department roles isolate tasks and files, director accepts reports, deputy cannot grant access',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),marketing=await login(db,'10020'),lawyer=await login(db,'10021'),deputy=await login(db,'10022');
  for(const [id,role] of [['10020','marketing'],['10021','lawyer'],['10022','deputy']])await approve(db,owner,id,role);
  const id=crypto.randomUUID(),raw={id,revision:0,department:'marketing',title:'Фотоотчёт по сайту',description:'Приложить фотографии',channel:'Сайт',assigneeId:'tg-10020',due:'2030-12-02T15:00:00+03:00'};
  const response=await call(db,'department-task-save',raw,owner);assert.equal(response.status,200,await response.clone().text());
  const view=await handleWork(req('departments?department=marketing',undefined,marketing),['departments'],db,config);assert.equal(view.status,200);assert.equal((await view.json() as {tasks:unknown[]}).tasks.length,1);
  assert.equal((await handleWork(req('departments?department=marketing',undefined,lawyer),['departments'],db,config)).status,403);
  assert.equal((await call(db,'department-task-save',{id,revision:1,action:'report',report:'Чужой отчёт',status:'review'},lawyer)).status,404);
  assert.equal((await call(db,'department-task-save',{id,revision:1,action:'report',report:'Фото готовы',status:'review'},marketing)).status,200);
  assert.equal((await call(db,'department-task-save',{id,revision:2,action:'accept'},marketing)).status,403);
  assert.equal((await call(db,'department-task-save',{id,revision:2,action:'accept'},owner)).status,200);
  assert.equal((await call(db,'approve',{telegramId:'10020',role:'manager'},deputy)).status,403);
  assert.equal((await call(db,'overview',undefined,deputy)).status,200);
  assert.equal((await call(db,'billing',undefined,marketing)).status,200);
  assert.equal((await call(db,'legal',undefined,lawyer)).status,200);
  assert.equal((await call(db,'legal',undefined,marketing)).status,403);
  assert.equal((await call(db,'secretary-command',{id:crypto.randomUUID(),query:'Напомни завтра'},marketing)).status,503);
 }finally{db.sqlite.close()}
});

test('Outgoing invoices use company as seller, preserve buyer details and block unauthorized issuance',async()=>{
 const {createBill}=await import('../lib/billing.ts'),{presidentParty}=await import('../lib/billing-shared.ts');
 const s:import("../lib/billing.ts").BillingState={orders:[],actors:[],grants:[],audit:[],notices:[]},a:import("../lib/model.ts").Actor={id:'head',name:'Директор',role:'director',active:true};
 const raw={id:crypto.randomUUID(),direction:'outgoing',date:'2030-01-01',due:'2030-01-02',seller:{...presidentParty,name:'ИП Контрагент'},lines:[{name:'Доставка',unit:'усл',quantity:1,price:122}]};
 createBill(s,a,raw);assert.equal(s.generatedBills![0].seller.name,presidentParty.name);assert.equal(s.generatedBills![0].buyer.name,'ИП Контрагент');assert.equal(s.generatedBills![0].vat,2200);assert.equal(s.billParties,undefined);
 assert.throws(()=>createBill(s,{...a,id:'marketer',role:'marketing'},{...raw,id:crypto.randomUUID()}));
});

test('Approved roles and their document access remain restricted even with a stale team review setting',async()=>{
 const db=database();try{
  const cfg={...config,teamReview:true},owner=await login(db,'10001'),lawyer=await login(db,'10032'),engineer=await login(db,'10033'),pending=await login(db,'10034');
  await approve(db,owner,'10032','lawyer');await approve(db,owner,'10033','engineer');
  const raw={id:crypto.randomUUID(),revision:0,kind:'supply_contract',title:'Договор поставки',number:'Тест-1',date:'2030-01-01',counterparty:'Контрагент',orderId:'',note:''};
  assert.equal((await call(db,'register-document-save',raw,lawyer,cfg)).status,200);
  const legal=await call(db,'legal',undefined,lawyer,cfg);
  assert.equal(legal.status,200);
  const data=await legal.json() as {documents:{id:string}[];canLegalTasks:boolean;fileStorage:boolean;directory:unknown[]};
  assert.ok(data.documents.some((r:{id:string})=>r.id==='register:'+raw.id));
  assert.equal(data.canLegalTasks,true);
  assert.equal(data.fileStorage,false);
  assert.deepEqual(data.directory,[]);
  assert.equal((await call(db,'directory',undefined,lawyer,cfg)).status,403);
  for(const route of ['legal','accounting','processors'])assert.equal((await call(db,route,undefined,engineer,cfg)).status,403);
  assert.equal((await call(db,'legal',undefined,pending,cfg)).status,403);
  assert.equal((await call(db,'team-review-settings',{enabled:true},owner,cfg)).status,403);
 }finally{db.sqlite.close()}
});

test('Legal register supports first arbitrary file upload and owner processor archives stay private even in team review',async()=>{
 const db=database();try{const x=await installerSetup(db),cfg={...config,teamReview:true,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}},id=crypto.randomUUID();
  assert.equal((await call(db,'register-document-save',{id,revision:0,kind:'installation_contract',title:'Поставка с монтажом',counterparty:'Заказчик'},x.manager,cfg)).status,200);
  async function upload(route:string,kind:string,recordId:string,token:string){const form=new FormData();form.set('kind',kind);form.set('recordId',recordId);form.set('file',new File(['arbitrary archive bytes'],'contracts.zip'));return handleWork(new Request('https://crm.test/api/work/'+route,{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+token},body:form}),[route],db,cfg)}
  const response=await upload('register-file-upload','register_document',id,x.manager);assert.equal(response.status,200,await response.clone().text());const f=(await response.json() as {id:string}).id;assert.equal(await(await call(db,'register-file/'+f,undefined,x.manager,cfg)).text(),'arbitrary archive bytes');assert.equal((await call(db,'register-file/'+f,undefined,x.installer,cfg)).status,403);
  const archive=await upload('processor-file-upload','processor_document','archive',x.owner);assert.equal(archive.status,200);const archiveId=(await archive.json() as {id:string}).id;assert.equal((await call(db,'processor-file/'+archiveId,undefined,x.manager,cfg)).status,403);assert.equal((await call(db,'register-file/'+archiveId,undefined,x.manager,cfg)).status,404);
 }finally{db.sqlite.close()}
});

test('Personal partners, relationship history and NDA files remain owner-only during team review',async()=>{
 const db=database();try{const x=await installerSetup(db),cfg={...config,teamReview:true,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}},id=crypto.randomUUID();
  assert.equal((await call(db,'private-partners',undefined,x.manager,cfg)).status,403);
  assert.equal((await call(db,'private-partner-save',{id,revision:0,name:'Личный партнёр',kind:'Производитель профиля',legalForm:'ООО',region:'Татарстан',contact:'Иван',phone:'+79990000000'},x.owner,cfg)).status,200);
  assert.equal((await call(db,'private-partner-save',{id:crypto.randomUUID(),revision:0,name:'Чужая карточка'},x.manager,cfg)).status,403);
  const event={id:crypto.randomUUID(),partnerId:id,kind:'Договорённость',title:'Подписан NDA',text:'Условия сотрудничества',at:'2026-11-28T12:00:00+03:00'};
  assert.equal((await call(db,'private-partner-event',event,x.owner,cfg)).status,200);assert.equal((await call(db,'private-partner-event',event,x.owner,cfg)).status,200);
  const form=new FormData();form.set('kind','private_partner_document');form.set('recordId',id+':nda');form.set('file',new File(['signed NDA original'],'nda.docx'));
  const response=await handleWork(new Request('https://crm.test/api/work/private-partner-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+x.owner},body:form}),['private-partner-file-upload'],db,cfg);assert.equal(response.status,200,await response.clone().text());const file=(await response.json() as {id:string}).id;
  assert.equal(await(await call(db,'private-partner-file/'+file,undefined,x.owner,cfg)).text(),'signed NDA original');
  const {chief}=await accountingSetup(db);
  for(const token of [x.manager,x.accountant,x.installer,chief]){
   assert.equal((await call(db,'private-partner-file/'+file,undefined,token,cfg)).status,403);
   assert.equal((await call(db,'accounting-file/'+file,undefined,token,cfg)).status,token===chief?404:403);
   assert.equal((await call(db,'processor-file/'+file,undefined,token,cfg)).status,403);
   const accounting=await call(db,'accounting',undefined,token,cfg);
   if(token===chief){assert.equal(accounting.status,200);assert.ok(!(await accounting.json() as {files:{id:string}[]}).files.some((f:{id:string})=>f.id===file));}
   else assert.equal(accounting.status,403);
  }
  const data=await(await call(db,'private-partners',undefined,x.owner,cfg)).json() as {rows:{contact:string}[];events:unknown[];history:unknown[];files:unknown[]};assert.equal(data.rows[0].contact,'Иван');assert.equal(data.events.length,1);assert.equal(data.history.length,1);assert.equal(data.files.length,1);
  assert.equal((await call(db,'private-partner-save',{...data.rows[0],revision:0,name:'Устаревшая правка'},x.owner,cfg)).status,409);
  assert.equal((await call(db,'private-partner-save',{...data.rows[0],name:'Обновлённый партнёр'},x.owner,cfg)).status,200);
  const legal=await(await call(db,'legal',undefined,x.manager,cfg)).json();assert.ok(!JSON.stringify(legal).includes('Личный партнёр'));
 }finally{db.sqlite.close()}
});

test('Read-only accountant and sales previews can open legal register without mutations or private partner access',async()=>{
 const db=database();try{const x=await installerSetup(db);async function view(role:string,path:string,body?:unknown){const request=req(path,body,x.owner);request.headers.set('X-P1-View-Role',role);return handleWork(request,path.split('/'),db,config);}
  for(const role of ['accountant','manager']){const response=await view(role,'legal');assert.equal(response.status,200,await response.clone().text());const data=await response.json() as {canLegalTasks:boolean};assert.equal(data.canLegalTasks,false);assert.equal((await view(role,'register-document-save',{id:crypto.randomUUID()})).status,403);assert.equal((await view(role,'private-partners')).status,403);}
 }finally{db.sqlite.close()}
});

test('Role requests preserve assigned permissions until the director approves',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),staff=await login(db,'10002');
  function department(role:string,token:string,preview=false){
   const request=req('departments?department='+role,undefined,token);
   if(preview)request.headers.set('X-P1-View-Role',role);
   return handleWork(request,['departments'],db,config);
  }
  assert.equal((await call(db,'role-request',{role:'director'},staff)).status,400);
  assert.equal((await call(db,'role-request',{role:'manager',telegramId:'10001'},staff)).status,400);
  assert.equal((await call(db,'role-request',{role:'manager'},staff)).status,200);
  assert.equal((await call(db,'overview',undefined,staff)).status,403);
  assert.equal((await call(db,'approve',{telegramId:'10002',role:'manager'},staff)).status,403);
  const roster=await(await call(db,'team',undefined,owner)).json() as {members:{telegramId:string;requestedRole:string|null}[]};
  assert.equal(roster.members.find((member:{telegramId:string})=>member.telegramId==='10002')!.requestedRole,'manager');

  await approve(db,owner,'10002','manager');
  const manage=await(await call(db,'me',undefined,staff)).json() as {member:{role:string;requestedRole:string|null}};
  assert.equal(manage.member.role,'manager');
  assert.equal(manage.member.requestedRole,null);
  assert.equal((await call(db,'role-request',{role:'lawyer'},staff)).status,200);
  assert.equal((await department('lawyer',staff)).status,403);
  assert.equal((await call(db,'role-request',{role:'manager'},staff)).status,200);
  assert.equal((await(await call(db,'me',undefined,staff)).json() as {member:{requestedRole:string|null}}).member.requestedRole,null);

  for(const role of ['lawyer','marketing']){
   assert.equal((await call(db,'role-request',{role},staff)).status,200);
   await approve(db,owner,'10002',role);
   assert.equal((await department(role,staff)).status,200);
   assert.equal((await department(role,owner,true)).status,200);
  }
  assert.equal((await call(db,'revoke',{telegramId:'10002'},owner)).status,200);
  assert.equal((await call(db,'role-request',{role:'manager'},staff)).status,401);
 }finally{db.sqlite.close()}
});

test('A separately signed-in deputy can request the sales role without changing the director account',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),staff=await login(db,'10002');
  await approve(db,owner,'10002','deputy');
  assert.equal((await call(db,'role-request',{role:'manager'},owner)).status,403);
  assert.equal((await call(db,'role-request',{role:'manager'},staff)).status,200);
  const member=async()=>((await(await call(db,'me',undefined,staff)).json() as {member:{role:string;requestedRole:string|null}})).member;
  assert.equal((await member()).role,'deputy');
  assert.equal((await member()).requestedRole,'manager');
  assert.equal((await call(db,'role-request',{role:null},staff)).status,200);
  assert.equal((await member()).requestedRole,null);
  assert.equal((await call(db,'role-request',{role:'manager'},staff)).status,200);
  await approve(db,owner,'10002','manager');
  assert.equal((await member()).role,'manager');
  assert.equal((await member()).requestedRole,null);
  assert.equal(((await(await call(db,'me',undefined,owner)).json() as {member:{role:string}})).member.role,'director');
 }finally{db.sqlite.close()}
});

test('New owner notifications allow screenshots while employee messages retain protection',async()=>{
 const db=database();try{const owner=await login(db,'10001'),sent:TestMessage[]=[];const runtime=notificationRuntime(body=>{sent.push(body);return Response.json({ok:true,result:{message_id:88}})}),cfg=await connectNotifications(db,owner,runtime);const r=await call(db,'notifications-test',{id:crypto.randomUUID()},owner,cfg);assert.equal(r.status,200,await r.clone().text());assert.equal(sent.length,1);assert.equal(sent[0].chat_id,10001);assert.equal(sent[0].protect_content,false);
 }finally{db.sqlite.close()}
});


test('Password login is independent, cookie-only, rate limited, same-account and revoked immediately',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),staff=await login(db,'10002');await approve(db,owner,'10002','lawyer');
  assert.equal((await call(db,'password-settings',{login:'legal.user',password:'test-password-12345'},staff)).status,200);
  const row=db.sqlite.prepare('SELECT * FROM work_password_accounts').get()!;assert.notEqual(row.verifier,'test-password-12345');assert.equal(row.telegram_id,'10002');
  const r=await call(db,'password-auth',{login:'LEGAL.USER',password:'test-password-12345'});assert.equal(r.status,200,await r.clone().text());assert.match(r.headers.get('set-cookie')!,/HttpOnly; SameSite=Lax; Max-Age=604800; Secure/);const info=await r.json() as {member:{role:string;telegramId:string};session:string};assert.equal(info.member.role,'lawyer');assert.equal(info.member.telegramId,'10002');assert.equal(info.session,undefined);
  const cookie=r.headers.get('set-cookie')!.split(';')[0];const me=await handleWork(new Request('https://crm.test/api/work/me',{headers:{cookie}}),['me'],db,config);assert.equal(me.status,200);
  const noTelegram={...config,botId:''};assert.equal((await call(db,'password-auth',{login:'legal.user',password:'test-password-12345'},'',noTelegram)).status,200);
  assert.equal((await handleWork(req('password-auth',{login:'legal.user',password:'test-password-12345'},'','https://evil.test'),['password-auth'],db,config)).status,403);
  assert.equal((await call(db,'password-settings',{login:'legal.user',password:'other-password-12345'},staff)).status,401);
  assert.equal((await call(db,'password-settings',{login:'legal.user',password:'other-password-12345',currentPassword:'test-password-12345'},staff)).status,200);
  assert.equal((await handleWork(new Request('https://crm.test/api/work/me',{headers:{cookie}}),['me'],db,config)).status,401);
  for(let i=0;i<5;i++)assert.equal((await call(db,'password-auth',{login:'legal.user',password:'wrong'})).status,401);
  assert.equal((await call(db,'password-auth',{login:'legal.user',password:'other-password-12345'})).status,429);
  db.sqlite.prepare('DELETE FROM work_login_limits').run();await call(db,'revoke',{telegramId:'10002'},owner);
  assert.equal((await call(db,'password-auth',{login:'legal.user',password:'other-password-12345'})).status,401);
 }finally{db.sqlite.close()}
});
test('Shared presentation actions allow approved internal roles and cannot overwrite legal or private documents',async()=>{
 const db=database();try{
 const owner=await login(db,'10001'),employee=await login(db,'10002'),external=await login(db,'10003');await approve(db,owner,'10002','production');await approve(db,owner,'10003','partner');
 const p={id:crypto.randomUUID(),revision:0,kind:'presentation',title:'Общая презентация',number:'',date:'',counterparty:'',orderId:'',parentId:'',note:'Материалы компании'};
 assert.equal((await call(db,'presentation-save',p,employee)).status,200);
 const overview=await (await call(db,'presentations',undefined,employee)).json() as {documents:{title:string}[]};assert.equal(overview.documents.length,1);assert.equal(overview.documents[0].title,p.title);
 assert.equal((await call(db,'presentations',undefined,external)).status,403);
 assert.equal((await call(db,'presentation-save',{...p,id:crypto.randomUUID(),kind:'supply_contract'},employee)).status,400);
 const legal={...p,id:crypto.randomUUID(),kind:'supply_contract'};assert.equal((await call(db,'register-document-save',legal,owner)).status,200);
 assert.equal((await call(db,'presentation-save',{...p,id:legal.id,revision:1},employee)).status,400);
 assert.equal((await call(db,'presentations')).status,401);
 }finally{db.sqlite.close()}
});


test('Maintenance document import requires dispatch authorization, preserves exact bytes and retries without duplicates',async()=>{
 const db=database();try{const owner=await login(db,'10001');await call(db,'overview',undefined,owner);const bucket=fakeBucket(),key='a'.repeat(64),cfg={...config,notifications:{runnerKey:key,encryptionKey:notificationKey},accountingFiles:{bucket,encryptionKey:notificationKey}};
 const bytes=Buffer.from('NDA: полный исходный текст'),hash=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex'),body={document:{id:crypto.randomUUID(),revision:0,kind:'nda',title:'NDA для юриста',number:'',date:'',counterparty:'Контрагент',orderId:'',parentId:'',note:'Проект'},file:{name:'nda.txt',base64:bytes.toString('base64'),sha256:hash}};
 assert.equal((await call(db,'register-document-import',body,'',cfg)).status,403);
 const run=(b:unknown)=>handleWork(new Request('https://crm.test/api/work/register-document-import',{method:'POST',headers:{origin:'https://crm.test','content-type':'application/json','X-P1-Dispatch-Key':key},body:JSON.stringify(b)}),['register-document-import'],db,cfg);
 assert.equal((await run({...body,file:{...body.file,sha256:'0'.repeat(64)}})).status,400);
 const first=await run(body);assert.equal(first.status,200,await first.clone().text());const a=await first.json() as {verified:boolean;sha256:string;fileId:string};assert.equal(a.verified,true);assert.equal(a.sha256,hash);
 const second=await run(body);assert.equal(second.status,200);const b=await second.json() as {fileId:string};assert.equal(b.fileId,a.fileId);assert.equal(bucket.objects.size,1);
 const invoice={...body,document:{...body.document,id:crypto.randomUUID(),kind:'invoice',title:'Счёт для контрагента'}};
 const stored=await (await run(invoice)).json() as {fileId:string};
 const contract={...body,document:{...body.document,id:crypto.randomUUID(),kind:'supply_contract',title:'Договор поставки'}};
 assert.equal((await call(db,'register-document-save',contract.document,owner)).status,200);
 const relinked=await (await run({...invoice,document:{...invoice.document,parentId:contract.document.id}})).json() as {parentId:string;fileId:string};
 assert.equal(relinked.parentId,contract.document.id);
 assert.equal(relinked.fileId,stored.fileId);
 assert.equal(bucket.objects.size,2);
 }finally{db.sqlite.close()}
});

test('Call login requires provider proof, binds the exact account and cannot replay confirmation',async()=>{
 const db=database();let sequence=0,providerStatus=400,statusChecks=0;
 const cfg={...config,sms:{encryptionKey:notificationKey,fetch:async(url:unknown,options?:RequestInit)=>{
  assert.equal(options?.redirect,'manual');
  const form=options.body as URLSearchParams;
  assert.equal(form.get('api_id'),'a'.repeat(32));
  if(String(url).endsWith('/add')){sequence++;assert.equal(form.get('phone'),'79000000001');return Response.json({status:'OK',status_code:100,check_id:'check-'+sequence,call_phone:'+78005000001'});}
  assert.equal(String(url),'https://sms.ru/callcheck/status');statusChecks++;
  return Response.json({status:'OK',status_code:100,check_status:String(providerStatus)});
 }}};
 try{
  const owner=await login(db,'10001'),employee=await login(db,'10002');await approve(db,owner,'10002','engineer');
  assert.equal((await call(db,'sms-settings',{apiId:'a'.repeat(32)},owner,cfg)).status,200);
  assert.equal((await call(db,'sms-auth-start',{phone:'79000000001'},'',cfg)).status,401);
  assert.equal((await call(db,'call-auth-start',{phone:'79000000001'},'',cfg)).status,401);assert.equal(sequence,0);
  db.sqlite.prepare('DELETE FROM work_sms_limits').run();
  const first=await (await call(db,'call-bind-start',{phone:'+7 900 000-00-01'},employee,cfg)).json() as {callPhone:string;provider_id:string;challenge:string};
  assert.equal(first.callPhone,'+78005000001');assert.equal(first.provider_id,undefined);assert.equal(sequence,1);
  assert.equal((await call(db,'call-bind-start',{phone:'79000000001'},employee,cfg)).status,429);
  assert.equal((await call(db,'call-auth-finish',{challenge:first.challenge},'',cfg)).status,401);
  const pending=await (await call(db,'call-bind-finish',{challenge:first.challenge},employee,cfg)).json() as {pending:boolean};assert.equal(pending.pending,true);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_phone_accounts').get()!.n,0);
  providerStatus=401;
  assert.equal((await call(db,'call-bind-finish',{challenge:first.challenge},owner,cfg)).status,401);
  assert.equal((await call(db,'call-bind-finish',{challenge:first.challenge},employee,cfg)).status,200);
  assert.equal((await call(db,'call-bind-finish',{challenge:first.challenge},employee,cfg)).status,401);
  db.sqlite.prepare('DELETE FROM work_sms_limits').run();
  const second=await (await call(db,'call-auth-start',{phone:'79000000001'},'',cfg)).json() as {challenge:string};
  const responses=await Promise.all([call(db,'call-auth-finish',{challenge:second.challenge},'',cfg),call(db,'call-auth-finish',{challenge:second.challenge},'',cfg)]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,401]);
  const response=responses.find(r=>r.status===200)!;assert.match(response.headers.get('set-cookie')!,/HttpOnly; SameSite=Lax/);
  assert.equal(((await response.json() as {member:{telegramId:string}})).member.telegramId,'10002');
  db.sqlite.prepare('DELETE FROM work_sms_limits').run();
  const third=await (await call(db,'call-auth-start',{phone:'79000000001'},'',cfg)).json() as {challenge:string};
  await call(db,'revoke',{telegramId:'10002'},owner,cfg);const before=statusChecks;
  assert.equal((await call(db,'call-auth-finish',{challenge:third.challenge},'',cfg)).status,403);assert.equal(statusChecks,before);
 }finally{db.sqlite.close()}
});

test('Call login rejects malformed destinations, provider failures and expired challenges',async()=>{
 const db=database();let state='bad';
 const cfg={...config,sms:{encryptionKey:notificationKey,fetch:async(url:unknown)=>{
  if(state==='network')throw new Error('network');
  if(String(url).endsWith('/add'))return Response.json({status:'OK',status_code:100,check_id:'check-1',call_phone:state==='bad'?'javascript:alert(1)':'+78005000001'});
  return Response.json({status:'OK',status_code:100,check_status:'402'});
 }}};
 try{
  const owner=await login(db,'10001');await call(db,'sms-settings',{apiId:'a'.repeat(32)},owner,cfg);
  assert.equal((await call(db,'call-bind-start',{phone:'79000000001'},owner,cfg)).status,503);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_call_challenges').get()!.n,0);
  db.sqlite.prepare('DELETE FROM work_sms_limits').run();state='network';assert.equal((await call(db,'call-bind-start',{phone:'79000000001'},owner,cfg)).status,503);
  db.sqlite.prepare('DELETE FROM work_sms_limits').run();state='ok';const start=await (await call(db,'call-bind-start',{phone:'79000000001'},owner,cfg)).json() as {challenge:string};
  assert.equal((await call(db,'call-bind-finish',{challenge:start.challenge},owner,cfg)).status,401);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM work_phone_accounts').get()!.n,0);
 }finally{db.sqlite.close()}
});

 test('Private calendar notes support past dates without reminder alarms and reject other employees',async()=>{
 const db=database();try{const x=await installerSetup(db);const id=crypto.randomUUID();
 const body={id,revision:0,title:'Личная запись',note:'Идея',start:'2025-01-01T12:00:00+03:00',remindMinutes:-1,entryType:'note'};
 assert.equal((await call(db,'calendar-save',body,x.manager)).status,200);
 const own=await (await call(db,'calendar',undefined,x.manager)).json() as {items:import('../lib/calendar.ts').CalendarItem[]};
 const note=own.items.find((e:{id:string})=>e.id===id)!;assert.equal(note.kind,'Личная заметка');
 const {calendarIcs}=await import('../lib/calendar.ts');assert.doesNotMatch(calendarIcs([note]),/VALARM/);
 const other=await (await call(db,'calendar',undefined,x.accountant)).json() as {items:{id:string}[]};assert.equal(other.items.some((e:{id:string})=>e.id===id),false);
 assert.equal((await call(db,'calendar-save',{...body,revision:1},x.accountant)).status,404);
 }finally{db.sqlite.close()}
});

test('Director approval and assigned roles apply even when legacy team review is enabled',async()=>{
 const db=database();
 try{
  const cfg={...config,teamReview:true};
  const owner=await login(db,'10001');
  for(const [index,role] of ['manager','engineer','accountant','lawyer','marketing','production','installer','deputy'].entries()){
   const id=String(11000+index);let session=await login(db,id);
   assert.equal((await call(db,'overview',undefined,session,cfg)).status,403);
   assert.equal((await call(db,'approve',{telegramId:id,role},session,cfg)).status,403);
   if(role==='accountant')session=await accountantSession(db,owner,id);else await approve(db,owner,id,role);
   assert.equal((await call(db,'overview',undefined,session,cfg)).status,200);
   assert.equal((await call(db,'team',undefined,session,cfg)).status,403);
   assert.equal((await call(db,'revoke',{telegramId:id},owner,cfg)).status,200);
   assert.equal((await call(db,'overview',undefined,session,cfg)).status,401);
  }
  assert.equal((await call(db,'team-review-settings',{enabled:true},owner,cfg)).status,403);
 }finally{db.sqlite.close()}
});

test('Corporate mail uses the current company details and sends only after authorized owner setup',async()=>{
 const {presidentParty}=await import('../lib/billing-shared.ts');
 const {SmtpFailure}=await import('../lib/corporate-smtp.ts');
 const db=database();
 try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),partner=await login(db,'10003');
  await approve(db,owner,'10002','manager');await approve(db,owner,'10003','partner');
  const password='synthetic-mail-application-password';
  const sent:import('../lib/corporate-smtp.ts').CorporateMessage[]=[];
  const cfg:WorkConfig={...config,corporateMail:{encryptionKey:notificationKey,async transport(secret,message){
   if(secret==='service-refusal')throw new SmtpFailure('rejected');
   if(secret!==password)throw new SmtpFailure('credentials');
   if(message)sent.push(message);
  }}};
  assert.equal((await call(db,'corporate-mail',undefined,'',cfg)).status,401);
  assert.equal((await call(db,'corporate-mail',undefined,partner,cfg)).status,403);
  assert.equal((await call(db,'corporate-mail-connect',{password},manager,cfg)).status,403);
  const initial=await (await call(db,'corporate-mail',undefined,manager,cfg)).json() as {sender:string;connected:boolean;canConnect:boolean};
  assert.equal(initial.sender,'sender@example.invalid');assert.equal(initial.connected,false);assert.equal(initial.canConnect,false);
  const id=crypto.randomUUID();
  async function send(token:string,fields:Record<string,string>={},requestId=id){
   const form=new FormData();
   for(const [name,value] of Object.entries({id:requestId,to:'client@example.test',subject:'Реквизиты',body:'Добрый день!',requisites:'yes',revision:'0',...fields}))form.set(name,value);
   form.set('file',new File(['original bytes'],'Документ.txt'));
   return handleWork(new Request('https://crm.test/api/work/corporate-mail-send',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+token},body:form}),['corporate-mail-send'],db,cfg);
  }
  assert.equal((await send(manager)).status,400);
  const rejected=await call(db,'corporate-mail-connect',{password:'wrong'},owner,cfg);
  assert.equal(rejected.status,400);
  assert.match(await rejected.text(),/Только отправка писем/);
  const serviceRefusal=await call(db,'corporate-mail-connect',{password:'service-refusal'},owner,cfg);
  assert.equal(serviceRefusal.status,502);
  assert.doesNotMatch(await serviceRefusal.text(),/пароль/i);
  assert.equal((await call(db,'corporate-mail-connect',{password},owner,cfg)).status,200);
  assert.doesNotMatch(JSON.stringify(db.sqlite.prepare('SELECT * FROM work_corporate_mail_settings').all()),new RegExp(password));
  assert.equal((await send(partner)).status,403);
  assert.equal((await send(manager,{to:'one@example.test,two@example.test'})).status,400);
  const company={...presidentParty,account:'1'.repeat(20)};
  assert.equal((await call(db,'company-party-save',{party:company,revision:0},owner,cfg)).status,200);
  assert.equal((await send(manager)).status,409);
  const accepted=await send(manager,{revision:'1'});
  assert.equal(accepted.status,200);
  assert.deepEqual(await accepted.json(),{status:'sent'});
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,'client@example.test');
  assert.match(sent[0].body,/Расчётный счёт: 11111111111111111111/);
  assert.equal(new TextDecoder().decode(sent[0].attachment?.bytes),'original bytes');
  assert.deepEqual(await (await send(manager,{revision:'1'})).json(),{status:'sent'});
  assert.equal(sent.length,1);
  assert.equal((await call(db,'corporate-mail-status/'+id,undefined,owner,cfg)).status,404);
  assert.deepEqual(await (await call(db,'corporate-mail-status/'+id,undefined,manager,cfg)).json(),{status:'sent'});
 }finally{db.sqlite.close();}
});

test('Corporate SMTP waits for the server receipt and treats lost confirmation as unknown',async()=>{
 const {createCorporateSmtp}=await import('../lib/corporate-smtp.ts');
 const {Buffer}=await import('node:buffer');
 const writes:string[]=[];
 function create(mode:'sent'|'unknown'|'rejected'|'credentials'|'busy'){
  return createCorporateSmtp(()=>{
   let responses:ReadableStreamDefaultController<Uint8Array>;
   const encoder=new TextEncoder();
   const readable=new ReadableStream<Uint8Array>({start(controller){responses=controller;controller.enqueue(encoder.encode('220 ready\r\n'))}});
   const writable=new WritableStream<Uint8Array>({write(bytes){
    const command=new TextDecoder().decode(bytes);writes.push(command);
    let response='250 OK\r\n';
    if(command.startsWith('EHLO'))response='250-example.test\r\n250 AUTH LOGIN PLAIN\r\n';
    if(command.startsWith('AUTH PLAIN'))response=mode==='credentials'?'535 auth failed\r\n':mode==='busy'?'454 unavailable\r\n':'235 OK\r\n';
    if(command==='DATA\r\n')response='354 continue\r\n';
    if(command.startsWith('From:')&&mode==='unknown'){responses.close();return;}
    if(command.startsWith('From:')&&mode==='rejected')response='550 rejected\r\n';
    responses.enqueue(encoder.encode(response));
   }});
   return {readable,writable,opened:Promise.resolve(),closed:Promise.resolve(),async close(){}};
  });
 }
 const message={id:crypto.randomUUID(),to:'client@example.test',subject:'Реквизиты',body:'Добрый день!\r\n.',attachment:{name:'Договор.pdf',bytes:new TextEncoder().encode('example')}};
 await create('sent')('synthetic',message);
 assert.equal(writes[2],'MAIL FROM:<sender@example.invalid>\r\n');
 assert.equal(writes[3],'RCPT TO:<client@example.test>\r\n');
 assert.match(writes[5],/Subject: =\?UTF-8\?B\?/);
 assert.match(writes[5],/\.\r\n$/);
 assert.ok(writes[5].includes(Buffer.from(message.body).toString('base64')));
 assert.ok(writes[5].includes(Buffer.from('example').toString('base64')));
 await assert.rejects(create('credentials')('synthetic'),{kind:'credentials'});
 await assert.rejects(create('busy')('synthetic'),{kind:'unavailable'});
 await assert.rejects(create('unknown')('synthetic',message),{kind:'unknown'});
 await assert.rejects(create('rejected')('synthetic',message),{kind:'rejected'});
});

test('Deputy can request full work access, and SMS requires an approved account and a single confirmation',async()=>{
 const db=database();
 let code='';
 const phone='79000000002';
 const cfg={...config,sms:{encryptionKey:notificationKey,fetch:async(_url:unknown,init?:RequestInit)=>{
  const body=init?.body as URLSearchParams;
  code=body.get('msg')?.match(/\d{6}/)?.[0]||'';
  assert.equal(body.get('to'),phone);
  return Response.json({status_code:100,sms:{[phone]:{status_code:100}}});
 }}};
 try{
  const owner=await login(db,'10001'),deputy=await login(db,'10002');
  assert.equal((await call(db,'sms-settings',{apiId:'a'.repeat(32)},owner,cfg)).status,200);
  assert.equal((await call(db,'sms-bind-start',{phone},deputy,cfg)).status,403);
  assert.equal((await call(db,'role-request',{role:'deputy'},deputy,cfg)).status,200);
  assert.equal((await call(db,'overview',undefined,deputy,cfg)).status,403);
  const marketer=await login(db,'10003');
  assert.equal((await call(db,'role-request',{role:'marketing'},marketer,cfg)).status,200);
  await approve(db,owner,'10003','marketing');
  assert.equal((await handleWork(req('departments?department=marketing',undefined,marketer),['departments'],db,cfg)).status,200);
  assert.equal((await call(db,'procurement-suppliers',undefined,marketer,cfg)).status,403);
  await approve(db,owner,'10002','deputy');
  const overview=await (await call(db,'overview',undefined,deputy,cfg)).json() as {actor:{role:string};orders:unknown[]};
  assert.equal(overview.actor.role,'director');
  assert.deepEqual(overview.orders,[]);
  assert.equal((await call(db,'procurement-suppliers',undefined,deputy,cfg)).status,200);
  assert.equal((await call(db,'team',undefined,deputy,cfg)).status,403);
  assert.equal((await call(db,'password-settings',{login:'director',password:'example-only-123'},owner,cfg)).status,403);
  const binding=await (await call(db,'sms-bind-start',{phone},deputy,cfg)).json() as {challenge:string};
  assert.match(code,/^\d{6}$/);
  assert.equal((await call(db,'sms-auth-finish',{challenge:binding.challenge,code},'',cfg)).status,401);
  assert.equal((await call(db,'sms-bind-finish',{challenge:binding.challenge,code},deputy,cfg)).status,200);
  db.sqlite.prepare("DELETE FROM work_sms_limits WHERE id LIKE 'sms-minute:%'").run();
  const loginChallenge=await (await call(db,'sms-auth-start',{phone},'',cfg)).json() as {challenge:string};
  const result=await call(db,'sms-auth-finish',{challenge:loginChallenge.challenge,code},'',cfg);
  assert.equal(result.status,200,await result.clone().text());
  assert.equal((await result.json() as {member:{role:string}}).member.role,'deputy');
  assert.match(result.headers.get('set-cookie')||'',/HttpOnly/);
  assert.equal((await call(db,'sms-auth-finish',{challenge:loginChallenge.challenge,code},'',cfg)).status,401);
 }finally{db.sqlite.close();}
});

test('Telegram client chats reject unsigned updates, deduplicate messages and follow staff assignment',async(t)=>{
 const db=database(),owner=await login(db,'10001'),employee=await login(db,'10002');
 await approve(db,owner,'10002','manager');
 const engineer=await login(db,'10005'),deputy=await login(db,'10006');
 await approve(db,owner,'10005','engineer');
 await approve(db,owner,'10006','deputy');
 const token='88888:abcdefghijklmnopqrstuvwxyz';
 const cfg={...config,telegramChatToken:token};
 const payload={message:{chat:{id:80001,type:'private',first_name:'Клиент'},message_id:1,text:'Нужно остекление',date:1800000000}};
 const secret=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('p1-customer-telegram:'+token))),byte=>byte.toString(16).padStart(2,'0')).join('');
 const webhook=(signature:string)=>handleWork(new Request('https://crm.test/api/work/telegram-chat-webhook',{
  method:'POST',headers:{'Content-Type':'application/json','X-Telegram-Bot-Api-Secret-Token':signature},body:JSON.stringify(payload),
 }),['telegram-chat-webhook'],db,cfg);
 assert.equal((await webhook('invalid')).status,403);
 assert.equal((await webhook(secret)).status,200);
 assert.equal((await webhook(secret)).status,200);
 const chat='telegram-chat?chat=80001';
 const read=(session:string)=>handleWork(req(chat,undefined,session),['telegram-chat'],db,cfg);
 assert.equal((await read(employee)).status,404);
 assert.equal((await read(engineer)).status,403);
 const history=await (await read(owner)).json() as {messages:{body:string}[]};
 assert.deepEqual(history.messages.map(m=>m.body),['Нужно остекление']);
 assert.equal((await call(db,'telegram-chat-assign',{chat:'80001',assignee:'tg-10002'},owner,cfg)).status,200);
 assert.equal((await read(employee)).status,200);
 const message={chat:'80001',id:'out:12345678-1234-1234-1234-123456789abc',text:'Добрый день'};
 const sent=t.mock.method(globalThis,'fetch',async (url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.telegram.org/bot'+token+'/sendMessage');
  assert.deepEqual(JSON.parse(String(init?.body)),{chat_id:'80001',text:'Добрый день'});
  return Response.json({ok:true,result:{message_id:2}});
 });
 assert.equal((await call(db,'telegram-chat-send',message,employee,cfg)).status,200);
 assert.equal((await call(db,'telegram-chat-send',message,employee,cfg)).status,200);
 assert.equal(sent.mock.callCount(),1);
 const after=await (await read(employee)).json() as {messages:{body:string;status:string}[]};
 assert.equal(after.messages.find(row=>row.body===message.text)?.status,'sent');
 assert.equal((await call(db,'telegram-chat-assign',{chat:'80001',assignee:null},employee,cfg)).status,403);
 assert.equal((await call(db,'telegram-chat-assign',{chat:'80001',assignee:null},owner,cfg)).status,200);
 assert.equal((await read(employee)).status,404);
 const manager=await login(db,'10003'),second=await login(db,'10004');
 await approve(db,owner,'10003','manager');
 await approve(db,owner,'10004','manager');
 const queue=await (await call(db,'telegram-chats',undefined,manager,cfg)).json() as {threads:{chat_id:string}[]};
 assert.deepEqual(queue.threads.map(thread=>thread.chat_id),['80001']);
 const claim={chat:'80001'};
 assert.equal((await call(db,'telegram-chat-claim',claim,engineer,cfg)).status,403);
 const results=await Promise.all([manager,second].map(session=>call(db,'telegram-chat-claim',claim,session,cfg)));
 assert.deepEqual(results.map(result=>result.status).sort(),[200,409]);
 const winner=results[0].status===200?manager:second;
 assert.equal((await read(winner)).status,200);
 assert.equal((await read(winner===manager?second:manager)).status,404);

 const list=async(session:string)=>(await (await call(db,'telegram-chats',undefined,session,cfg)).json() as {threads:{worked:number;updated_at:number}[]}).threads;
 const [before]=await list(winner);
 assert.equal(before.worked,0);
 assert.equal((await call(db,'telegram-chat-status',{chat:claim.chat,worked:true,updatedAt:before.updated_at},winner,cfg)).status,200);
 assert.equal((await list(deputy))[0].worked,1);
 payload.message.message_id++;
 payload.message.date++;
 assert.equal((await webhook(secret)).status,200);
 assert.equal((await list(deputy))[0].worked,0);

});

test('Telegram sales requests appear once in the shared new lead queue and belong to the first manager to record a result',async()=>{
 const {mergeTelegramSales}=await import('../lib/work-telegram-sales.ts');
 const {executeInquiry,inquiryProjection}=await import('../lib/inquiries.ts');
 const lead={id:'8abc1234-1234-4abc-8abc-123456789abc',receipt:'С-8ABC1234',at:new Date().toISOString(),name:'Частный заказчик',username:'sample_client',text:'Нужно окно, ответ в Telegram',files:0};
 const manager={id:'sales-a',active:true,name:'Менеджер',role:'manager' as const};
 const other={...manager,id:'sales-b'};
 const state={orders:[],actors:[manager,other],grants:[],audit:[],notices:[]};
 assert.equal(mergeTelegramSales(state,[lead]),1);
 assert.equal(mergeTelegramSales(state,[lead]),0);
 assert.equal(salesCards([],inquiryProjection(state,manager),[])[0].stage,'Новая заявка');
 assert.equal(inquiryProjection(state,other).length,1);
 assert.equal(inquiryProjection(state,{...manager,role:'engineer'}).length,0);
 const row=inquiryProjection(state,manager)[0];
 executeInquiry(state,manager,'inquiry-update',{id:row.id,revision:row.revision,client:row.client,phone:'',source:row.source,subject:row.subject,status:'Новое',callback:'',note:'Ответил в Telegram'});
 assert.equal(inquiryProjection(state,other).length,0);
 assert.equal(inquiryProjection(state,manager)[0].managerId,manager.id);
});
test('Register isolates managers and retries identical document and attachment writes',async()=>{
 const db=database();
 try{
  const {owner,manager,orderId}=await installerSetup(db);
  const other=await login(db,'10003');
  await approve(db,owner,'10003','manager');
  const bucket=fakeBucket(),cfg={...config,accountingFiles:{bucket,encryptionKey:notificationKey}};
  const draft={id:crypto.randomUUID(),revision:0,kind:'quotation',title:'КП менеджера',orderId};
  async function save(body:unknown,token=manager){return call(db,'register-document-save',body,token,cfg);}
  const first=await save(draft);
  assert.equal(first.status,200,await first.clone().text());
  assert.deepEqual(await (await save(draft)).json(),{id:draft.id,revision:1});
  assert.equal((await save({...draft,revision:1},other)).status,404);
  assert.equal((await save({...draft,id:crypto.randomUUID()},other)).status,400);
  assert.equal((await save({...draft,id:crypto.randomUUID(),orderId:'',parentId:draft.id},other)).status,400);
  const uploadId=crypto.randomUUID();
  async function upload(token:string,content:string){
   const form=new FormData();
   form.set('kind','register_document');
   form.set('recordId',draft.id);
   form.set('uploadId',uploadId);
   form.set('file',new File([content],'quote.pdf'));
   const r=new Request('https://crm.test/api/work/register-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+token},body:form});
   return handleWork(r,['register-file-upload'],db,cfg);
  }
  const repeated=await Promise.all([upload(manager,'first PDF'),upload(manager,'first PDF')]);
  for(const response of repeated){
   assert.equal(response.status,200,await response.clone().text());
   assert.deepEqual(await response.json(),{id:uploadId});
  }
  assert.equal(bucket.objects.size,1);
  assert.equal((await upload(manager,'other PDF')).status,409);
  assert.equal((await upload(other,'first PDF')).status,400);
  const own=await (await call(db,'legal',undefined,manager,cfg)).json() as {registerHistory:unknown[];registerFiles:unknown[];orders:unknown[]};
  assert.equal(own.registerHistory.length,1);
  assert.equal(own.registerFiles.length,1);
  assert.equal(own.orders.length,1);
  const foreign=await (await call(db,'legal',undefined,other,cfg)).json() as Record<string,unknown>;
  for(const key of ['documents','registerDocuments','registerHistory','registerFiles','orders','clients','parties','bills'])assert.deepEqual(foreign[key],[],key);
  assert.equal((await call(db,'register-file/'+uploadId,undefined,other,cfg)).status,404);
  assert.equal(await (await call(db,'register-file/'+uploadId,undefined,owner,cfg)).text(),'first PDF');
 }finally{db.sqlite.close()}
});

test('Owner previews legal, marketing, production, installation and deputy without changing membership',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001');
  const employee=await login(db,'10002');
  await approve(db,owner,'10002','marketing');
  function preview(token:string,role:string,path:string,body?:unknown,member?:string){
   const request=req(path,body,token);
   request.headers.set('X-P1-View-Role',role);
   if(member)request.headers.set('X-P1-View-Member',member);
   return handleWork(request,path.split('/'),db,config);
  }
  for(const role of ['lawyer','marketing','production','installer','deputy']){
   assert.equal((await preview(owner,role,'overview')).status,200,role);
   assert.equal((await preview(owner,role,'calendar-save',{})).status,403,role);
  }
  assert.equal((await preview(owner,'marketing','overview',undefined,'10002')).status,200);
  assert.equal((await preview(owner,'lawyer','overview',undefined,'10002')).status,403);
  assert.equal((await preview(employee,'deputy','overview')).status,403);
 }finally{db.sqlite.close()}
});

test('System control reports an authenticated scheduler run only to the owner',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),employee=await login(db,'10002');
  await approve(db,owner,'10002','manager');
  assert.equal((await call(db,'system-control',undefined,employee)).status,403);
  const before=await call(db,'system-control',undefined,owner);
  assert.equal(before.status,200);
  assert.equal((await before.json() as {scheduler:null}).scheduler,null);
  const {scheduledNotifications}=await import('../lib/notifications.ts');
  await scheduledNotifications(db,undefined);
  const report=await (await call(db,'system-control',undefined,owner)).json() as {scheduler:{started:number};bot:string;errors:unknown[]};
  assert.ok(report.scheduler.started>0);
  assert.equal(report.bot,'Не настроен');
  assert.deepEqual(report.errors,[]);
 }finally{db.sqlite.close()}
});

test('One Telegram receipt routes to one manager and survives repeated imports and a confirmed reply',async()=>{
 const db=database(),originalFetch=globalThis.fetch;
 const compare=Object.getOwnPropertyDescriptor(crypto.subtle,'timingSafeEqual');
 try{
  if(!compare)Object.defineProperty(crypto.subtle,'timingSafeEqual',{value:(a:Uint8Array,b:Uint8Array)=>Buffer.from(a).equals(Buffer.from(b)),configurable:true});
  const owner=await login(db,'10001'),manager=await login(db,'10002');
  await approve(db,owner,'10002','manager');
  await call(db,'overview',undefined,owner);
  const sent:TestMessage[]=[];
  const runtime=notificationRuntime(body=>{sent.push(body);return Response.json({ok:true,result:{message_id:100}})});
  const cfg={...await connectNotifications(db,owner,runtime),salesBridgeKey:'local-test'};
  const lead={id:crypto.randomUUID(),receipt:'С-ACCE2026',name:'Приёмка',text:'Тест окон',at:new Date(Date.now()-125000).toISOString(),username:'',files:0};
  db.sqlite.prepare('UPDATE work_notification_config SET enabled_at=?').run(Date.now()-200000);
  globalThis.fetch=async()=>Response.json({ok:true,leads:[lead]});
  for(let n=0;n<2;n++){
   const request=req('telegram-sales-import',{leads:[lead]});
   request.headers.set('Authorization','Bearer local-test');
   const r=await handleWork(request,['telegram-sales-import'],db,cfg);
   assert.equal(r.status,200,await r.clone().text());
  }
  for(const token of [manager,owner]){
   const data=await (await call(db,'overview',undefined,token,cfg)).json() as {inquiries:{managerId:string;source:string}[]};
   assert.equal(data.inquiries.length,1);
   assert.equal(data.inquiries[0].managerId,'tg-10002');
   assert.ok(data.inquiries[0].source.includes(lead.receipt));
  }
  assert.equal(sent.filter(m=>m.text.includes(lead.receipt)&&m.chat_id===10002).length,1);
  assert.equal((await call(db,'telegram-chat-send',{chat:lead.id,id:'out:'+crypto.randomUUID(),text:'Ответ по заявке'},manager,cfg)).status,200);
  const inbox=await (await call(db,'telegram-chats',undefined,owner,cfg)).json() as {threads:{name:string;responded:number;received:number}[]};
  assert.equal(inbox.threads.length,1);
  const t=inbox.threads[0];
  assert.ok(t.name.includes(lead.receipt)&&t.responded-t.received>=120000);
 }finally{
  globalThis.fetch=originalFetch;
  if(!compare)Reflect.deleteProperty(crypto.subtle,'timingSafeEqual');
  db.sqlite.close();
 }
});

test('Private registers require owner approval of the exact accountant phone and a verified call session',async()=>{
 const db=database();
 const phone='79000000001';
 const cfg={...config,sms:{encryptionKey:notificationKey,fetch:async(url:unknown)=>Response.json(String(url).endsWith('/add')?{status:'OK',status_code:100,check_id:'test-check',call_phone:'+78005000001'}:{status:'OK',status_code:100,check_status:'401'})}};
 try{
  const owner=await login(db,'10001'),candidate=await login(db,'10002');
  const approveBody={telegramId:'10002',role:'accountant',phone};
  assert.equal((await call(db,'installers',undefined,candidate)).status,403);
  assert.equal((await call(db,'approve',approveBody,candidate)).status,403);
  assert.equal((await call(db,'approve',{telegramId:'10002',role:'accountant'},owner)).status,400);
  assert.equal((await call(db,'approve',approveBody,owner)).status,200);
  const telegram=await login(db,'10002');
  assert.equal((await call(db,'procurement-buyers',undefined,telegram)).status,403);
  await call(db,'sms-settings',{apiId:'a'.repeat(32)},owner,cfg);
  const start=await (await call(db,'call-auth-start',{phone},'',cfg)).json() as {challenge:string};
  const finish=await call(db,'call-auth-finish',{challenge:start.challenge},'',cfg);
  assert.equal(finish.status,200,await finish.clone().text());
  const token=finish.headers.get('set-cookie')!.split(';')[0].split('=')[1];
  for(const route of ['procurement-buyers','procurement-suppliers','installers'])assert.equal((await call(db,route,undefined,token)).status,200,route);
  const uploads=db.sqlite.prepare("INSERT INTO work_installer_files VALUES(?, 'profile','','passport',?,'image/jpeg',1,'key','iv','now',?)");
  for(const id of ['10001','10002','10003','10004'])uploads.run(id,id+'.jpg','tg-'+id);
  const visible=async(session:string)=>{
   const response=await call(db,'visible-uploads',undefined,session);
   assert.equal(response.status,200);
   return (await response.json() as {id:string}[]).map(row=>row.id).sort();
  };
  assert.deepEqual(await visible(owner),['10001','10002','10003','10004']);
  assert.deepEqual(await visible(token),['10001','10002']);
  assert.equal((await call(db,'visible-upload/work_installer_files/10004',undefined,token)).status,404);
  const manager=await login(db,'10004');await approve(db,owner,'10004','manager');
  assert.deepEqual(await visible(manager),['10004']);
  await call(db,'revoke',{telegramId:'10002'},owner);
  assert.equal((await call(db,'installers',undefined,token)).status,401);
  const deputy=await login(db,'10003');await approve(db,owner,'10003','deputy');
  assert.deepEqual(await visible(deputy),['10001','10003']);
  for(const route of ['procurement-buyers','procurement-suppliers','installers'])assert.equal((await call(db,route,undefined,deputy)).status,200,route);
 }finally{db.sqlite.close()}
});

test('Phoenix pilot isolates deals from head office and requires the actual owner',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');await approve(db,owner,'10002','manager');
  const route='partner-pilot-phoenix',deal={id:crypto.randomUUID(),title:'Тестовый объект',stage:'Новая заявка',revision:0};
  assert.equal((await call(db,route,undefined,manager)).status,403);
  assert.equal((await call(db,route,deal,manager)).status,403);
  assert.equal((await call(db,route,deal,owner)).status,200);
  const moved={...deal,stage:'Расчёт КП',revision:1};
  assert.equal((await call(db,route,moved,owner)).status,200);
  assert.equal((await call(db,route,moved,owner)).status,409);
  const pilot=await (await call(db,route,undefined,owner)).json() as {deals:{stage:string}[]};
  assert.equal(pilot.deals[0].stage,moved.stage);
  assert.equal((await (await call(db,'overview',undefined,owner)).text()).includes(deal.id),false);
 }finally{db.sqlite.close()}
});

test('Phoenix secretary and Telegram inbox stay inside the partner pilot; webhook retries create one deal',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');await approve(db,owner,'10002','manager');
  const route='phoenix-assistant',deal={id:crypto.randomUUID(),title:'Тест партнёра',stage:'Новая заявка',revision:0};
  await call(db,'partner-pilot-phoenix',deal,owner);
  assert.equal((await call(db,route,undefined,manager)).status,403);
  const body={action:'remind',command:'Напомни завтра в 10:00 позвонить',id:crypto.randomUUID(),deal:deal.id};
  assert.equal((await call(db,route,{...body,deal:crypto.randomUUID()},owner)).status,404);
  for(let i=0;i<2;i++){const r=await call(db,route,body,owner);assert.equal(r.status,200,await r.clone().text());assert.equal(((await r.json() as {events:unknown[]})).events.length,1)}
  assert.equal((await call(db,'phoenix-hook',{},'')).status,403);
  db.sqlite.prepare("INSERT INTO phoenix_bot VALUES(1,'x','y','test_bot','secret')").run();
  for(let i=0;i<2;i++){
   const req=new Request('https://crm.test/api/work/phoenix-hook',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'secret'},body:JSON.stringify({update_id:12,message:{chat:{type:'private',id:10},text:'Запрос партнёру'}})});
   assert.equal((await handleWork(req,['phoenix-hook'],db,config)).status,200);
  }
  assert.equal((await (await call(db,route,undefined,owner)).json() as {messages:unknown[]}).messages.length,1);
  assert.equal((await (await call(db,'partner-pilot-phoenix',undefined,owner)).json() as {deals:unknown[]}).deals.length,2);
  assert.equal((await (await call(db,'overview',undefined,owner)).text()).includes('Запрос партнёру'),false);
 }finally{db.sqlite.close()}
});

test('Head office and Phoenix keep independent deals, calendars, exports and roles when both are active',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),partner=await login(db,'10012');
  await approve(db,owner,'10012','partner');
  const head='HEAD-OFFICE-ONLY',pilot='PHOENIX-ONLY';
  const headDeal=await call(db,'create',{...object,title:head},owner);
  assert.equal(headDeal.status,200);const {id}=await headDeal.json() as {id:string};
  assert.equal((await call(db,'calendar-save',{id:crypto.randomUUID(),revision:0,title:head,start:'2030-03-20T09:00:00+03:00',note:'',remindMinutes:0},owner)).status,200);
  const assistant='phoenix-assistant',space='partner-pilot-phoenix';
  // Connect a simulated bot before anyone opens the partner deals screen.
  assert.equal((await call(db,assistant,undefined,owner)).status,200);
  db.sqlite.prepare("INSERT INTO phoenix_bot VALUES(1,'x','y','test_bot','phoenix-test')").run();
  const webhook=(secret:string)=>handleWork(new Request('https://crm.test/api/work/phoenix-hook',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':secret},body:JSON.stringify({update_id:123,message:{chat:{type:'private',id:456},text:pilot}})}),['phoenix-hook'],db,config);
  assert.equal((await webhook('other-bot')).status,403);
  assert.equal((await webhook('phoenix-test')).status,200);
  assert.equal((await webhook('phoenix-test')).status,200);
  const pilotDeals=await (await call(db,space,undefined,owner)).json() as {deals:{title:string;id:string}[]};
  assert.deepEqual(pilotDeals.deals.map((d:{title:string})=>d.title),[pilot]);
  const reminder={action:'remind',id:crypto.randomUUID(),command:'Напомни завтра в 10:00 '+pilot,deal:id};
  assert.equal((await call(db,assistant,reminder,owner)).status,404);
  assert.equal((await call(db,assistant,{...reminder,deal:pilotDeals.deals[0].id},owner)).status,200);
  for(const route of [assistant,space]){
   const response=await call(db,route,undefined,owner);
   assert.equal(response.status,200);assert.ok(!(await response.text()).includes(head));
   assert.equal((await call(db,route,undefined,partner)).status,403);
   assert.equal((await viewCall(db,owner,'manager',route)).status,403);
  }
  for(const route of ['overview','calendar','backup']){
   const response=await call(db,route,undefined,owner);
   assert.equal(response.status,200);const result=await response.text();
   assert.ok(result.includes(head),route);assert.ok(!result.includes(pilot),route);
  }
 }finally{db.sqlite.close()}
});

test('Phoenix mailbox sends via the brand address without exposing the shared inbox',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');await approve(db,owner,'10002','manager');
  let delivered=0;
  const cfg={...config,corporateMail:{encryptionKey:notificationKey,transport:async(p:string,m?:unknown)=>{assert.equal(p,'test-only');if(m)delivered++}}};
  const get=async()=>await (await call(db,'phoenix-mail',undefined,owner,cfg)).json() as {party:{taxId:string;email:string};connected:boolean};
  assert.equal((await get()).party.taxId,'0000000032');
  assert.equal((await get()).connected,false);
  assert.equal((await call(db,'corporate-mail-connect',{password:'test-only'},owner,cfg)).status,200);
  assert.equal((await get()).connected,true);assert.equal((await get()).party.email,'sender@example.invalid');
  assert.equal((await call(db,'phoenix-mail-inbox',undefined,manager,cfg)).status,403);
  assert.equal((await call(db,'phoenix-mail-inbox',undefined,owner,cfg)).status,404);
  const form=new FormData();for(const [k,v] of Object.entries({id:crypto.randomUUID(),to:'test@example.org',subject:'КП',body:'Тест'}))form.set(k,v);
  form.set('file',new Blob(['test']),'offer.pdf');
  for(let i=0;i<2;i++){const r=await handleWork(new Request('https://crm.test/api/work/phoenix-mail-send',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+owner},body:form}),['phoenix-mail-send'],db,cfg);assert.equal(r.status,200,await r.clone().text())}
  assert.equal(delivered,1);assert.equal(db.sqlite.prepare('SELECT sender FROM work_corporate_mail_settings').get()!.sender,'sender@example.invalid');
 }finally{db.sqlite.close()}
});

test('Phoenix director preview uses the same order workflow with isolated records',async()=>{
 const db=database(),owner=await login(db,'10001'),prefix='partner-workspace/phoenix/';
 const staff=await login(db,'10002');
 await approve(db,owner,'10002');
 assert.equal((await call(db,prefix+'overview',undefined,staff)).status,403);
 assert.equal((await call(db,prefix+'backup',undefined,owner)).status,403);
 const created=await call(db,prefix+'create',object,owner);
 assert.equal(created.status,200,await created.clone().text());
 const id=((await created.json() as {id:string})).id;
 const partner=await (await call(db,prefix+'overview',undefined,owner)).json() as {orders:{id:string}[];staff:unknown[]};
 assert.equal(partner.orders[0].id,id);
 assert.equal(partner.staff.length,1);
 const main=await (await call(db,'overview',undefined,owner)).json() as {orders:unknown[]};
 assert.equal(main.orders.length,0);
});

test('Registered partners with identical names have separate CRM records',async()=>{
 const db=database(), owner=await login(db,'10001');
 const ids=[crypto.randomUUID(),crypto.randomUUID()];
 for(const id of ids)assert.equal((await call(db,'private-partner-save',{id,revision:0,name:'Партнёр'},owner)).status,200);
 const endpoint=(id:string,route:string)=>'partner-workspace/'+id+'/'+route;
 assert.equal((await call(db,endpoint(ids[0],'create'),object,owner)).status,200);
 for(const [index,id] of ids.entries()){
  const data=await (await call(db,endpoint(id,'overview'),undefined,owner)).json() as {orders:unknown[]};
  assert.equal(data.orders.length,index===0?1:0);
 }
 assert.equal((await call(db,endpoint(crypto.randomUUID(),'overview'),undefined,owner)).status,403);
});

test('VIDNAL import attaches a supplier PDF once and holds unknown orders for the director',async()=>{
 const db=database(),owner=await login(db,'10001');
 const created=await call(db,'create',object,owner),{id}=await created.json() as {id:string};
 const file='%PDF-1.4\nexample';
 const cfg:WorkConfig={...config,installerFiles:{encryptionKey:notificationKey,bucket:fakeBucket()},corporateMail:{
  encryptionKey:notificationKey,transport:async()=>{},inbox:async(_password,_verify,consumer)=>{
   if(consumer)for(const subject of [id,'unlinked']){
    if(await consumer.processed(subject))continue;
    const raw=['From: VIDNAL <partner@example.invalid>','Subject: '+subject,'MIME-Version: 1.0','Content-Type: application/pdf','Content-Disposition: attachment; filename="example.pdf"','Content-Transfer-Encoding: base64','',btoa(file)].join('\r\n');
    await consumer.receive(subject,new TextEncoder().encode(raw));
   }
   return [];
  }
 }};
 await call(db,'corporate-mail-connect',{password:'test-only'},owner,cfg);
 const sync=await call(db,'vidnal-sync',{},owner,cfg);assert.equal(sync.status,200,await sync.clone().text());
 assert.deepEqual(await sync.json(),{attached:1,pending:1});
 assert.deepEqual(await (await call(db,'vidnal-sync',{},owner,cfg)).json(),{attached:0,pending:0});
 const engineering=await (await call(db,'engineering',undefined,owner,cfg)).json() as {vidnalPending:unknown[];files:{id:string}[]};
 assert.equal(engineering.vidnalPending.length,1);
 const download=await call(db,'engineering-file/'+engineering.files[0].id,undefined,owner,cfg);
 assert.equal(await download.text(),file);
});

test('Workshop release requires confirmed full payment and readiness, survives reload and retry',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004');
  await approve(db,owner,'10004','engineer');
  const {id}=await (await call(db,'create',{...object,engineerId:'tg-10004'},owner)).json() as {id:string};
  executionFixture(db,id);
  const op=(name:string,revision:number,fields={},user=owner)=>call(db,name,{orderId:id,revision,...fields},user);
  assert.equal((await op('commercial',1,{quote:1000,contract:1000})).status,200);
  assert.equal((await op('payment-plan',2,{plan:'split'},engineer)).status,403);
  assert.equal((await op('payment-plan',2,{plan:'split'})).status,200);
  assert.equal((await op('payment',3,{amount:800,requestId:crypto.randomUUID()})).status,200);
  assert.equal((await op('shipment-release',4,{},engineer)).status,409);
  assert.equal((await op('payment',4,{amount:200,requestId:crypto.randomUUID()})).status,200);
  assert.equal((await op('shipment-release',5,{},engineer)).status,409);
  assert.equal((await op('readiness',5,{value:100})).status,200);
  assert.equal((await op('shipment-release',6,{},engineer)).status,409);
  await completePack(db,id,owner,6);
  assert.equal((await op('shipment-release',10,{},engineer)).status,200);
  assert.equal((await op('shipment-release',10,{},engineer)).status,200);
  const data=await (await call(db,'overview',undefined,engineer)).json() as {orders:{paidPercent:number | null;paymentPlan:unknown;shipment:{by:string};revision:number;contract:number}[]};
  assert.equal(data.orders[0].paidPercent,undefined);assert.equal(data.orders[0].paymentPlan,undefined);assert.equal(data.orders[0].shipment.by,'tg-10004');assert.equal(data.orders[0].revision,11);
  assert.equal(data.orders[0].contract,undefined);
 }finally{db.sqlite.close()}
});

test('Each required attachment independently blocks shipment and closure, including withdrawal after release',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),{id}=await(await call(db,'create',object,owner)).json() as {id:string};
  executionFixture(db,id);
  await call(db,'commercial',{orderId:id,quote:100,contract:100,revision:1},owner);
  await call(db,'payment',{orderId:id,amount:100,requestId:crypto.randomUUID(),revision:2},owner);
  await call(db,'readiness',{orderId:id,value:100,revision:3},owner);
  await completePack(db,id,owner,4);
  for(const f of db.sqlite.prepare('SELECT id,kind,status FROM work_engineering_files WHERE order_id=?').all(id)){
   if(typeof f.kind!=='string')assert.fail('Expected document type');
   db.sqlite.prepare("UPDATE work_engineering_files SET status='withdrawn' WHERE id=?").run(f.id);
   const row=(await(await call(db,'overview',undefined,owner)).json() as {orders:{missingPack:unknown[]}[]}).orders[0];
   if(f.kind==='expense_production'||f.kind==='client_act'){assert.deepEqual(row.missingPack,[]);db.sqlite.prepare('UPDATE work_engineering_files SET status=? WHERE id=?').run(f.status,f.id);continue}
   assert.equal(row.missingPack.length,1,f.kind);
   for(const [action,extra] of [['shipment-release',{}],['status',{stage:'Завершён'}],['workflow',{pipeline:'execution',stage:'Завершено'}]] as const){
    assert.equal((await call(db,action,{orderId:id,revision:8,...extra},owner)).status,409,f.kind);
   }
   db.sqlite.prepare('UPDATE work_engineering_files SET status=? WHERE id=?').run(f.status,f.id);
  }
  assert.equal((await call(db,'shipment-release',{orderId:id,revision:8},owner)).status,200);
  db.sqlite.prepare("UPDATE work_engineering_files SET status='withdrawn' WHERE order_id=? AND kind='client_act'").run(id);
  assert.equal((await call(db,'workflow',{orderId:id,revision:9,pipeline:'execution',stage:'Завершено'},owner)).status,409);
 }finally{db.sqlite.close()}
});
test('Assigned staff can attach and reopen documents permitted for their role',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),engineer=await login(db,'10004'),deputy=await login(db,'10006'),accountant=await accountantSession(db,owner,'10005');
  await approve(db,owner,'10002','manager');await approve(db,owner,'10004','engineer');await approve(db,owner,'10006','deputy');
  const {id}=await(await call(db,'create',{...object,managerId:'tg-10002',engineerId:'tg-10004'},owner)).json() as {id:string};
  executionFixture(db,id);
  const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  for(const token of [owner,deputy,manager,accountant,engineer]){
   assert.equal((await call(db,'object-documents/'+id,undefined,token,cfg)).status,200);
   for(const kind of ['contract','contract_appendix','client_invoice','client_act','expense_glass','expense_paint','expense_material','expense_production']){
    const fileId=crypto.randomUUID(),form=new FormData(),bytes='%PDF-1.7\n'+fileId;
    for(const [k,v] of Object.entries({id:fileId,orderId:id,kind,title:kind}))form.set(k,v);
    form.set('file',new File([bytes],kind+'.pdf'));
    const req=new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+token},body:form});
    const res=await handleWork(req,['engineering-file-upload'],db,cfg);
    if(token===engineer){assert.equal(res.status,403);continue}
    assert.equal(res.status,200,kind+' '+await res.clone().text());
    assert.equal((await call(db,'engineering-file/'+fileId,undefined,engineer,cfg)).status,404);
    assert.equal(await(await call(db,'engineering-file/'+fileId,undefined,token,cfg)).text(),bytes);
   }
  }
 }finally{db.sqlite.close()}
});

test('Монтаж по адресу показывает только свободную работу и сохраняет один отклик',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),installer=await login(db,'10021');
  await approve(db,owner,'10021','installer');
  const created=await call(db,'create',{...object,installationMode:'with',installationFee:33000},owner);
  const {id}=await created.json() as {id:string};
  await call(db,'create',{...object,installationMode:'without'},owner);
  const list=async(token:string)=>(await(await call(db,'installation-objects',undefined,token)).json() as {objects:{id:string;installationFee:number;phone:string;client:string;applicants:unknown[]}[]}).objects;
  const jobs=await list(installer);assert.equal(jobs.length,1);assert.equal(jobs[0].id,id);
  assert.equal(jobs[0].installationFee,33000);assert.equal(jobs[0].phone,'');assert.equal(jobs[0].client,'');
  for(let i=0;i<2;i++)assert.equal((await call(db,'installation-interest',{orderId:id},installer)).status,200);
  assert.equal((await list(owner))[0].applicants.length,1);
 }finally{db.sqlite.close()}
});
test('Привязка документов учитывает адрес и уточняет совпадающие объекты',async()=>{
 const {addressedOrders}=await import('../lib/object-address.ts');
 const objects=[{id:'P1-ABCD1234',address:'Чехов, ул. Мира, д. 1'},{id:'P1-ABCD1235',address:'Чехов, ул. Мира, д. 11'}];
 assert.deepEqual(addressedOrders(objects,'Счёт за стекло Чехов улица Мира дом 11'),[objects[1]]);
 assert.equal(addressedOrders([...objects,{...objects[1],id:'X'}],'Чехов Мира 11').length,2);
 assert.deepEqual(addressedOrders(objects,'P1-ABCD1234 Чехов Мира 11'),[]);
});

test('Две отгрузки инженера: логист видит доставку и встречающего, самовывоз исключён',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004'),dispatcher=await login(db,'10028');
  await approve(db,owner,'10004','engineer');await approve(db,owner,'10028','logistician');
  const queue=async()=>{const r=await call(db,'logistics',undefined,dispatcher);assert.equal(r.status,200);return (await r.json() as {deliveries:{id:string;receiverName:string;cargo:string;address:string;released:string;contract?:never}[]}).deliveries};
  assert.equal((await call(db,'accounting',undefined,dispatcher)).status,403);
  for(const mode of ['delivery','pickup']){
   const response=await call(db,'create',{...object,deliveryMode:mode,receiverName:'Анна',receiverPhone:'+7 900 000-00-14',engineerId:'tg-10004'},owner);
   assert.equal(response.status,200);const {id}=await response.json() as {id:string};executionFixture(db,id);
   const op=(route:string,revision:number,fields={},user=owner)=>call(db,route,{orderId:id,revision,...fields},user);
   const before=await queue();assert.equal(before.length,1);if(mode==='delivery')assert.equal(before[0].released,'');
   for(const [route,rev,fields] of [['commercial',1,{quote:100,contract:100}],['payment',2,{amount:100,requestId:crypto.randomUUID()}],['readiness',3,{value:100}]] as const)assert.equal((await op(route,rev,fields)).status,200);
   await completePack(db,id,owner,4);
   for(let i=0;i<2;i++)assert.equal((await op('shipment-release',8,{},engineer)).status,200);
   const jobs=await queue();assert.equal(jobs.length,1);assert.ok(jobs[0].released);
   assert.equal(jobs[0].receiverName,'Анна');assert.equal(jobs[0].address,object.address);assert.ok(jobs[0].cargo.includes(object.system));assert.equal(jobs[0].contract,undefined);
   if(mode==='pickup')assert.notEqual(jobs[0].id,id);
   else{
    const driver={id:crypto.randomUUID(),revision:0,kind:'driver',name:'Тестовый водитель',region:'',city:'',contact:'',phone:'+79000000000',email:'',website:'',assortment:'',note:'',legalForm:'ИП',telegramActorId:''};
    assert.equal((await call(db,'directory-save',driver,owner)).status,200);
    const trip={id:crypto.randomUUID(),action:'create',kind:'site',orderId:id,releaseDispatch:true,driverId:driver.id,pickup:'Цех',deadline:'2030-03-20'};
    for(let i=0;i<2;i++)assert.equal((await call(db,'logistics-save',trip,dispatcher)).status,200);
    assert.equal((await call(db,'logistics-save',{...trip,id:crypto.randomUUID()},dispatcher)).status,409);
    const result=await(await call(db,'logistics',undefined,dispatcher)).json() as {rows:{destination:string;note:string}[];deliveries:{tripStatus:string}[]};
    assert.equal(result.rows.length,1);assert.equal(result.rows[0].destination,object.address);assert.equal(result.rows[0].note,'Анна · +7 900 000-00-14');
    assert.equal(result.deliveries[0].tripStatus,'planned');
    const board=await (await call(db,'dispatch-board',undefined,dispatcher)).json() as {person:string;order:string}[];
    assert.equal(board.length,1);assert.equal(board[0].person,driver.name);assert.equal(board[0].order,id);
    const calendar=await (await call(db,'calendar',undefined,dispatcher)).json() as {items:{id:string}[]};
    assert.ok(calendar.items.some((item:{id:string})=>item.id==='trip:'+trip.id));
   }
  }
 }finally{db.sqlite.close()}
});

test('Бухгалтерия по адресу: расчёт, выпуск без акта клиента, списание, реализация по подписанному файлу',async()=>{
 const db=database();try{
  const {owner,chief,manager}=await accountingSetup(db);
  const cfg={...config,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const {id}=await(await call(db,'create',object,owner)).json() as {id:string};
  const card=async()=>{const response=await call(db,'accounting',undefined,chief,cfg);assert.equal(response.status,200);return (await response.json() as AccountingData).objects.find((o:{id:string})=>o.id===id)!};
  const initial=await card();assert.equal(initial.address,object.address);assert.equal(initial.status,'Предварительный расчёт');assert.deepEqual(initial.actions,[]);
  assert.equal((await call(db,'accounting',undefined,manager)).status,403);
  executionFixture(db,id);
  for(const [route,revision,args] of [['commercial',1,{quote:100,contract:100}],['payment',2,{amount:100,requestId:crypto.randomUUID()}],['readiness',3,{value:100}]] as const)assert.equal((await call(db,route,{orderId:id,revision,...args},owner)).status,200);
  assert.ok((await card()).actions.length);
  await completePack(db,id,owner,4);
  db.sqlite.prepare("UPDATE work_engineering_files SET status='withdrawn' WHERE order_id=? AND kind='client_act'").run(id);
  assert.equal((await call(db,'shipment-release',{orderId:id,revision:8},owner)).status,200);
  let current=await card();assert.equal(current.total,4800);assert.equal(current.canWrite,true);assert.equal(current.realization,null);
  const write={orderId:id,revision:current.revision,fingerprint:current.fingerprint};
  assert.equal((await call(db,'accounting-writeoff',write,chief)).status,200);
  assert.equal((await call(db,'accounting-writeoff',write,chief)).status,409);
  const act={...accountingDoc('act'),orderId:id};assert.equal((await call(db,'accounting-record-save',act,chief)).status,200);
  assert.equal((await call(db,'accounting-record-status',{id:act.id,revision:1,status:'signed'},chief)).status,200);
  assert.equal((await card()).closed,false);
  assert.equal((await handleWork(accountingFileRequest(chief,'act',act.id,'Подписанный акт.pdf'),['accounting-file-upload'],db,cfg)).status,200);
  current=await card();assert.equal(current.closed,true);assert.equal(current.realization,act.date);assert.equal(current.status,'Закрыт');assert.deepEqual(current.actions,[]);
  assert.equal((await call(db,current.registry.find((r:{id:string})=>r.id===act.id)!.docs[0].path,undefined,chief,cfg)).status,200);
 }finally{db.sqlite.close()}
});

test('Комплект расходов подтверждается атомарно, чужой заказ и счёт без первички отклоняются',async()=>{
 const db=database();try{
  const {owner,chief,manager}=await accountingSetup(db);
  const {id}=await(await call(db,'create',{...object,managerId:'tg-10002'},owner)).json() as {id:string};
  await completePack(db,id,owner,1);
  const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const invoice=crypto.randomUUID(),receipt=crypto.randomUUID();
  async function upload(fileId:string,kind:string,title:string){
   const form=new FormData();for(const [k,v] of Object.entries({id:fileId,orderId:id,kind,title}))form.set(k,v);
   form.set('file',new File(['%PDF-1.7\nOBJECT'],'test.pdf'));
   return handleWork(new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+manager},body:form}),['engineering-file-upload'],db,cfg);
  }
  assert.equal((await upload(invoice,'expense_material','Новый счёт алюминий')).status,200);
  assert.equal((await call(db,'readiness',{orderId:id,revision:5,value:100},owner)).status,200);
  const card=async()=>(await(await call(db,'accounting',undefined,chief,cfg)).json() as {objects:{purchases:{id:string}[];fingerprint:string;total:number}[]}).objects[0];
  const first=await card();assert.ok(first.purchases.some((p:{id:string})=>p.id===invoice));
  const payload={orderId:id,revision:6,fingerprint:first.fingerprint,amounts:[{id:invoice,receiptId:receipt,kopecks:7500}]};
  assert.equal((await call(db,'accounting-writeoff',payload,chief,cfg)).status,409);
  assert.equal((await upload(receipt,'supplier_receipt',invoice)).status,200);
  assert.equal((await call(db,'engineering-file/'+receipt,undefined,chief,cfg)).status,200);
  assert.equal((await call(db,'accounting-writeoff',{...payload,amounts:[...payload.amounts,{id:crypto.randomUUID(),kopecks:99}]},chief,cfg)).status,409);
  assert.equal((await card()).total,4800);
  assert.equal((await call(db,'accounting-writeoff',payload,chief,cfg)).status,200);
  assert.equal((await card()).total,12300);
 }finally{db.sqlite.close()}
});

test('Менеджер сохраняет проект из шаблона, бухгалтер открывает тот же DOCX у адреса',async()=>{
 const db=database();
 try{
  const {manager,chief}=await accountingSetup(db);
  const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const {id}=await(await call(db,'create',object,manager)).json() as {id:string};
  for(const kind of ['supply','install']){
   const path='object-documents/'+id+'/contract-template';
   const template=await handleWork(req(path+'?kind='+kind,undefined,manager),path.split('/'),db,cfg);
   assert.equal(template.status,200);
   const data=await template.json() as {address:string;document:string};assert.equal(data.address,object.address);
   const bytes=Buffer.from(data.document,'base64');
   const form=new FormData();const fileId=crypto.randomUUID();
   for(const [key,value] of Object.entries({orderId:id,id:fileId,kind:'contract_draft',title:kind}))form.set(key,value);
   form.set('file',new Blob([bytes]),'Проект.docx');
   const upload=new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+manager},body:form});
   const saved=await handleWork(upload,['engineering-file-upload'],db,cfg);assert.equal(saved.status,200,await saved.clone().text());
   const card=(await(await call(db,'accounting',undefined,chief,cfg)).json() as {objects:{id:string;status:string;commercial:{kind:string;id:string}[]}[]}).objects.find((o:{id:string})=>o.id===id)!;
   assert.equal(card.status,'Предварительный расчёт');assert.ok(card.commercial.some((f:{id:string;kind:string})=>f.kind==='contract_draft'&&f.id===fileId));
   const copy=await call(db,'engineering-file/'+fileId,undefined,chief,cfg);assert.equal(copy.status,200);assert.deepEqual(Buffer.from(await copy.arrayBuffer()),bytes);
  }
 }finally{db.sqlite.close()}
});

test('Supplier card retains bank details and keeps contracts scoped to the assigned company',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),manager=await login(db,'10201');
  await approve(db,owner,'10201');
  const cfg={...config,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const rows=await (await call(db,'glass-catalog-rows',undefined,owner,cfg)).json() as {key:string;name:string}[];
  const company=rows[0].key,base='supplier-dossier/'+company;
  assert.equal((await call(db,base,undefined,manager,cfg)).status,403);
  assert.equal((await call(db,'catalog-access',{company,manager:'10201',allow:true},owner,cfg)).status,200);
  const save={fields:{legalName:'Тестовое предприятие',account:'01234567890123456789'},revision:0};
  assert.equal((await call(db,base+'/save',save,manager,cfg)).status,200);
  assert.equal((await call(db,base+'/save',save,owner,cfg)).status,409);
  const form=new FormData();form.set('recordId',company+'/contract');form.set('kind','register_document');form.set('uploadId',crypto.randomUUID());form.set('file',new File(['sample contract'],'contract.pdf'));
  const route=base+'/upload';
  const uploaded=await handleWork(new Request('https://crm.test/api/work/'+route,{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+owner},body:form}),route.split('/'),db,cfg);
  assert.equal(uploaded.status,200,await uploaded.clone().text());
  const card=await (await call(db,base,undefined,manager,cfg)).json() as {fields:{account:string};files:{id:string}[]};
  assert.equal(card.fields.account,save.fields.account);
  assert.equal(card.files.length,1);
  const file='/file/'+card.files[0].id;
  assert.equal(await (await call(db,base+file,undefined,manager,cfg)).text(),'sample contract');
  assert.equal((await call(db,'supplier-dossier/'+rows[1].key+file,undefined,owner,cfg)).status,404);
  await call(db,'catalog-access',{company,manager:'10201',allow:false},owner,cfg);
  assert.equal((await call(db,base+file,undefined,manager,cfg)).status,403);
 }finally{db.sqlite.close()}
});

test('Dictated supplier phone and email lookup work without AI and survive replay',async()=>{
 const db=database();
 try{
  const token=await login(db,'10001');
  const inn='0000000034';
  assert.equal((await call(db,'procurement-supplier-save',{revision:0,name:'ПК ТРИОКРАС ООО',inn},token)).status,200);
  const command={id:crypto.randomUUID(),query:'Есть у нас компания три окраса ИНН 000 00 00 034 Нужно заполнить его данные номер телефона 8 900 000-00-36 всё сейчас всё будет запомню Почту мне дай'};
  for(let n=0;n<2;n++){
   const response=await call(db,'secretary-command',command,token);
   assert.equal(response.status,200,await response.clone().text());
   assert.match((await response.json() as {answer:string}).answer,/почта в карточке не указана/i);
  }
  const card=db.sqlite.prepare('SELECT revision,payload FROM work_procurement_suppliers').get()!;
  assert.equal(card.revision,2);
  assert.equal(JSON.parse(card.payload as string).phone,'+79000000036');
 }finally{db.sqlite.close()}
});

test('Secretary finds Демосвет by name for incomplete add command with no AI connection',async()=>{
 const db=database();try{
  const token=await login(db,'10001'),command={id:crypto.randomUUID(),query:'Найди компанию демосвет и добавь'};
  const result=await call(db,'secretary-command',command,token);
  assert.equal(result.status,200,await result.clone().text());
  const entry=await result.json() as {answer:string;catalogKey:string};assert.match(entry.answer,/Что добавить/);assert.match(entry.answer,/demo1@example.invalid/);
  const rows=await (await call(db,'glass-catalog-rows',undefined,token)).json() as {key:string;name:string}[];
  assert.equal(rows.find(r=>r.key===entry.catalogKey)?.name,'ООО «ДЕМОСВЕТ»');
 }finally{db.sqlite.close()}
});

for(const take of [true,false])test(String(take)+' Sales inbox preserves files, groups replies, rejects duplicates and restricts downloads',async()=>{
 const db=database(),owner=await login(db,'10001'),bucket=fakeBucket();
 const cfg:WorkConfig={...config,installerFiles:{encryptionKey:notificationKey,bucket},corporateMail:{
  encryptionKey:notificationKey,transport:async()=>{},inbox:async(_p,_v,c)=>{
   if(c)for(const n of [1,2,3]){
    if(await c.processed(String(n)))continue;
    const raw=['From: Client <client@example.test>','Message-ID: <'+n+'@example.test>',...(n===2?['In-Reply-To: <1@example.test>']:[]),'Subject: '+(n===1?'Threads - house':n===2?'Re: details':'Newsletter'),'MIME-Version: 1.0','Content-Type: application/pdf','Content-Disposition: attachment; filename="project.pdf"','Content-Transfer-Encoding: base64','',btoa('%PDF-1.4 test')].join('\r\n');
    await c.receive(String(n),new TextEncoder().encode(raw));
   }
   return [];
  }
 }};
 await call(db,'corporate-mail-connect',{password:'test-only'},owner,cfg);
 const sync=async()=>await (await call(db,'sales-mail-sync',{},owner,cfg)).json();
 assert.deepEqual(await sync(),{created:1,continued:1,attachments:2,ignored:1});
 assert.deepEqual(await sync(),{created:0,continued:0,attachments:0,ignored:0});
 const info=await (await call(db,'overview',undefined,owner,cfg)).json() as {inquiries:{createdBy:string;history:{id:string}[];id:string}[]};
 const lead=info.inquiries.find((x:{createdBy:string})=>x.createdBy==='sales-mail')!;
 assert.equal(lead.history.length,2);
 const path='sales-mail-file/'+lead.history[0].id+'/';
 assert.equal(await (await call(db,path+'0',undefined,owner,cfg)).text(),'%PDF-1.4 test');
 assert.match(await (await call(db,path+'original',undefined,owner,cfg)).text(),/project.pdf/);
 assert.notEqual((await call(db,path+'0',undefined,'invalid',cfg)).status,200);
 const manager=await login(db,'10002');await approve(db,owner,'10002');
 const sent:TestMessage[]=[];
 const runtime=notificationRuntime(msg=>{sent.push(msg);return Response.json({ok:true,result:{message_id:81}})});
 await connectNotifications(db,owner,runtime);
 cfg.notifications=runtime;
 await sync();await sync();
 const view=await (await call(db,'overview',undefined,manager,cfg)).json() as {inquiries:{id:string;managerId:string;revision:number}[]};
 assert.equal(view.inquiries.find((i:{id:string})=>i.id===lead.id)!.managerId,'tg-10002');
 assert.equal(await (await call(db,path+'0',undefined,manager,cfg)).text(),'%PDF-1.4 test');
 assert.equal(sent.length,2);assert.deepEqual(sent.map(x=>x.chat_id).sort(),[10001,10002]);
 assert.match(sent.find(x=>x.chat_id===10001)!.text,/Вложений: 2/);
 const {runNotifications}=await import('../lib/notifications.ts');
 const due=Number((db.sqlite.prepare("SELECT next_at FROM work_notification_outbox WHERE kind='mail-late'").get()!).next_at);
 const run=(now:number)=>runNotifications(db,{...runtime,ownerId:'10001'},{now,mailOnly:true});
 await run(due-1);assert.equal(sent.length,2);
 const payload={id:lead.id,revision:view.inquiries.find((i:{id:string})=>i.id===lead.id)!.revision};
 assert.notEqual((await call(db,'inquiry-take',payload,owner,cfg)).status,200);
 if(take)assert.equal((await call(db,'inquiry-take',payload,manager,cfg)).status,200);
 await run(due);await run(due+10000);
 assert.equal(sent.length,take?2:3);
 if(!take){assert.equal(sent[2].chat_id,10001);assert.match(sent[2].text,/Прошло 5 минут/)}
});

test('Mail polling shares a five-minute gate between owner and manager',async()=>{
 const db=database(),owner=await login(db,'10001'),manager=await login(db,'10002');
 await approve(db,owner,'10002');
 let reads=0;
 const cfg:WorkConfig={...config,installerFiles:{encryptionKey:notificationKey,bucket:fakeBucket()},corporateMail:{encryptionKey:notificationKey,transport:async()=>{},inbox:async(_p,_v,c)=>{if(c)reads++;return []}}};
 await call(db,'corporate-mail-connect',{password:'test-only'},owner,cfg);
 const poll=async(t:string)=>await (await call(db,'sales-mail-poll',{},t,cfg)).json() as {checked:boolean;delay:number};
 const a=await poll(owner);assert.equal(a.checked,true,JSON.stringify(a));assert.ok(a.delay>295000&&a.delay<=300200);
 assert.equal((await poll(manager)).checked,false);assert.equal(reads,1);
 db.sqlite.prepare('UPDATE work_mail_clock SET next_at=0').run();
 assert.equal((await poll(manager)).checked,true);assert.equal(reads,2);
 assert.notEqual((await call(db,'sales-mail-poll',{},'invalid',cfg)).status,200);
});
test('Social inbox: channel separation, history, files, assignment and alerts',async()=>{
 const db=database(),owner=await login(db,'10001'),manager=await login(db,'10002');
 await approve(db,owner,'10002');
 const sent:TestMessage[]=[];
 const runtime=notificationRuntime(msg=>{sent.push(msg);return Response.json({ok:true,result:{message_id:91}})});
 await connectNotifications(db,owner,runtime);
 const token='88888:abcdefghijklmnopqrstuvwxyz';
 const cfg={...config,telegramChatToken:token,installerFiles:{encryptionKey:notificationKey,bucket:fakeBucket()},notifications:runtime};
 await call(db,"overview",undefined,owner,cfg);
 const ig=async(key:string)=>{
  const r=req('instagram-inbox',{username:'test.ig',key,text:'Прошу расчёт',filename:'drawing.pdf',base64:btoa('%PDF-test')});
  r.headers.set('X-P1-Dispatch-Key',runtime.runnerKey);
  return await (await handleWork(r,['instagram-inbox'],db,cfg)).json() as {created:boolean;duplicate:boolean;id:string};
 };
 assert.equal((await call(db,'instagram-inbox',{},manager,cfg)).status,403);
 const first=await ig('ig1');assert.ok(first.created,JSON.stringify(first));assert.ok((await ig('ig1')).duplicate);assert.equal((await ig('ig2')).id,first.id);
 const {digest}=await import('../lib/api.ts');
 for(const text of ['Нужно остекление','Высота 2 м','Высота 2 м']){
  const r=req('telegram-chat-webhook',{message:{chat:{id:80001,type:'private',first_name:'Test'},message_id:text.startsWith('Н')?1:2,text,date:1800000000}});
  r.headers.set('X-Telegram-Bot-Api-Secret-Token',await digest('p1-customer-telegram:'+token));
  assert.equal((await handleWork(r,['telegram-chat-webhook'],db,cfg)).status,200);
 }
 const info=await (await call(db,'overview',undefined,manager,cfg)).json() as {inquiries:{managerId:string;createdBy:string;id:string;history:{id:string}[]}[]};
 const leads=info.inquiries.filter((i:{createdBy:string})=>i.createdBy==='social-inbox');
 assert.equal(leads.length,2);
 for(const lead of leads){assert.equal(lead.managerId,'tg-10002');assert.equal(lead.history.length,2)}
 const path='sales-mail-file/'+leads.find((i:{id:string})=>i.id===first.id)!.history[0].id+'/0';
 assert.equal(await (await call(db,path,undefined,manager,cfg)).text(),'%PDF-test');
 assert.deepEqual(sent.map(x=>x.chat_id).sort(),[10001,10001,10002,10002]);
});
test('Telegram PDF is received through the bot file endpoint and can be read by the assigned manager',async t=>{
 const db=database(),owner=await login(db,'10001'),manager=await login(db,'10002');
 await approve(db,owner,'10002');
 const token='88888:abcdefghijklmnopqrstuvwxyz';
 const cfg={...config,telegramChatToken:token,installerFiles:{encryptionKey:notificationKey,bucket:fakeBucket()}};
 await call(db,'overview',undefined,owner,cfg);
 const {digest}=await import('../lib/api.ts');
 t.mock.method(globalThis,'fetch',async(url:string,opt:RequestInit)=>{
  if(url.endsWith('/getFile'))return Response.json({ok:true,result:{file_path:'documents/1.pdf',file_size:9}});
  assert.equal(opt.redirect,'manual');return new Response('%PDF-test');
 });
 const r=req('telegram-chat-webhook',{message:{chat:{id:80002,type:'private'},message_id:1,document:{file_id:'test',file_name:'1.pdf'},caption:'ТЕСТ расчёт',date:1800000000}});
 r.headers.set('X-Telegram-Bot-Api-Secret-Token',await digest('p1-customer-telegram:'+token));
 assert.equal((await handleWork(r,['telegram-chat-webhook'],db,cfg)).status,200);
 const view=await (await call(db,'overview',undefined,manager,cfg)).json() as {inquiries:{source:string;history:{id:string}[]}[]};
 const event=view.inquiries.find((i:{source:string})=>i.source==='Telegram')!.history[0];
 assert.equal(await (await call(db,'sales-mail-file/'+event.id+'/0',undefined,manager,cfg)).text(),'%PDF-test');
});

test('inbox clock rejects missing or invalid scheduler credentials before database access', async()=>{
 for(const key of ['', 'invalid-clock-key']){
  const request=req('inbox-clock',{},'');
  if(key)request.headers.set('X-P1-Clock',key);
  const response=await handleWork(request,['inbox-clock'],{} as D1Database,config);
  assert.equal(response.status,403);
 }
});

test('P1 sales assistants separate discovery and technical drafts from leads',async()=>{
 const a=await import('../lib/p1-assist.ts');
 assert.equal(a.commandReply('Нужен портал'),'');
 assert.match(a.commandReply('/expert портал'),/прохода/);
 assert.match(a.commandReply('/start'),/Производство/);
 assert.match(a.commandReply('/calculate'),/город/);
 assert.deepEqual(a.engineer('окно 1200х1500 мм').sizes,['1200х1500 мм']);
 assert.deepEqual(a.hunter('Продаю окна\nИщем окна Москва\nСтроим дом'),['Ищем окна Москва','Строим дом']);
 assert.ok(!a.supply('портал Иван +79991112233').includes('7999'));
 assert.match(a.marketing('фасад'),/стойкам/);
 assert.match(a.director([{client:'Иван',status:'Новое',createdAt:new Date(0).toISOString(),managerId:''}],300000),/Иван/);
});
test('P1 customer command is delivered once across webhook replay without a lead',async t=>{
 const db=database(),token='88888:abcdefghijklmnopqrstuvwxyz';
 const {digest}=await import('../lib/api.ts');
 const {receiveTelegramChat}=await import('../lib/work-telegram-chat.ts');
 const send=t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true,result:{message_id:33}}));
 for(let k=0;k<2;k++){
  const r=req('telegram-chat-webhook',{message:{chat:{id:80001,type:'private'},message_id:10,text:'/expert портал',date:1800000000}});
  r.headers.set('X-Telegram-Bot-Api-Secret-Token',await digest('p1-customer-telegram:'+token));
  assert.deepEqual(await receiveTelegramChat(r,db,token,'12345',{encryptionKey:notificationKey,bucket:fakeBucket()}),{ok:true});
 }
 assert.equal(send.mock.callCount(),1);
});

test('Sales board moves the original inquiry and routes a single task to the responsible employee',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),engineer=await login(db,'10004'),installer=await login(db,'10005');
  await approve(db,owner,'10002','manager');
  await approve(db,owner,'10004','engineer');
  const body=inquiryInput();
  assert.equal((await call(db,'inquiry-create',body,manager)).status,200);
  const move={id:body.id,revision:1,stage:'Замер / ТЗ'};
  assert.equal((await call(db,'inquiry-stage',move,engineer)).status,403);
  assert.equal((await call(db,'inquiry-stage',{...move,stage:'Выиграна'},manager)).status,400);
  assert.equal((await call(db,'inquiry-stage',move,manager)).status,200);
  assert.equal((await call(db,'inquiry-stage',move,manager)).status,200);
  const overview=await (await call(db,'overview',undefined,manager)).json() as SalesView;
  const lead=salesCards(overview.orders,overview.inquiries,overview.tasks)[0];
  assert.equal(lead.id,body.id); assert.equal(lead.stage,'Замер / ТЗ'); assert.equal(overview.orders.length,0);
  assert.equal(overview.inquiries[0].managerId,'tg-10002');
  const engineerTasks=await (await handleWork(req('departments?department=team',undefined,engineer),['departments'],db,config)).json() as {tasks:{assigneeId:string;title:string}[]};
  assert.equal(engineerTasks.tasks.length,1);
  assert.equal(engineerTasks.tasks[0].assigneeId,'tg-10004');
  assert.match(engineerTasks.tasks[0].title,/замер/);
  assert.equal((await call(db,'inquiry-stage',{...move,stage:'Расчёт КП'},manager)).status,409);
  await approve(db,owner,'10005','installer');
  assert.equal((await call(db,'inquiry-stage',{...move,revision:2,stage:'Расчёт КП'},manager)).status,200);
  assert.equal((await call(db,'inquiry-stage',{...move,revision:3},manager)).status,409);
  assert.equal((await call(db,'inquiry-stage',{...move,revision:3,assigneeId:'tg-10005'},manager)).status,200);
  const installerTasks=await (await handleWork(req('departments?department=team',undefined,installer),['departments'],db,config)).json() as {tasks:{status:string}[]};
  assert.equal(installerTasks.tasks.length,1);
  assert.equal(installerTasks.tasks[0].status,'open');
  const after=await (await handleWork(req('departments?department=team',undefined,engineer),['departments'],db,config)).json() as {tasks:{status:string}[]};
  assert.deepEqual(after.tasks.map((t:{status:string})=>t.status),['cancelled','cancelled']);
  const conversion={id:body.id,revision:4,title:'Веранда клиента',address:'Москва, адрес клиента',system:'Тёплый алюминий',quantity:3,area:23,due:'2026-12-15'};
  assert.equal((await call(db,'inquiry-convert',conversion,manager)).status,200);
  const converted=await (await call(db,'overview',undefined,manager)).json() as SalesView;
  assert.equal(salesCards(converted.orders,converted.inquiries,converted.tasks)[0].stage,'Замер / ТЗ');
  assert.equal(salesCards(converted.orders,converted.inquiries,converted.tasks).length,1);
  const order=converted.orders[0];
  assert.equal((await call(db,'workflow',{orderId:order.id,revision:order.revision,pipeline:'sales',stage:'Расчёт КП'},manager)).status,200);
  const installerAfter=await (await handleWork(req('departments?department=team',undefined,installer),['departments'],db,config)).json() as {tasks:{status:string}[]};
  assert.equal(installerAfter.tasks[0].status,'cancelled');
 }finally{db.sqlite.close()}
});

test('SEO monitoring keeps the latest observation and limits access to marketing and directors',async()=>{
 const db=database(),owner=await login(db,'10001'),marketing=await login(db,'10002'),manager=await login(db,'10003');
 await approve(db,owner,'10002','marketing');
 await approve(db,owner,'10003','manager');
 assert.equal((await call(db,'seo-monitoring')).status,401);
 assert.equal((await call(db,'seo-monitoring',undefined,manager)).status,403);
 const initial=await call(db,'seo-monitoring',undefined,marketing);
 assert.equal(initial.status,200);
 const baseline=await initial.json() as {queries:{id:number}[];results:unknown[]};
 assert.equal(new Set(baseline.queries.map(query=>query.id)).size,110);
 assert.deepEqual(baseline.results,[]);
 const observation={id:crypto.randomUUID(),queryId:1,engine:'chatgpt',status:'cited',citation:'https://proizvodstvo1.ru/',competitors:'',evidence:'Тестовая выдержка',period:'Декабрь, тестовый источник',visits:0,leads:null};
 assert.equal((await call(db,'seo-monitoring',{...observation,citation:''},marketing)).status,400);
 assert.equal((await call(db,'seo-monitoring',observation,manager)).status,403);
 const saved=await call(db,'seo-monitoring',observation,marketing);
 assert.equal(saved.status,200,await saved.clone().text());
 assert.equal((await call(db,'seo-monitoring',observation,marketing)).status,200);
 assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM work_seo_checks').get()!.n,1);
 const next=await call(db,'seo-monitoring',{...observation,id:crypto.randomUUID(),status:'absent',citation:'',visits:null,period:''},owner);
 assert.equal(next.status,200);
 const current=await next.json() as {results:{status:string}[]};
 assert.equal(current.results.length,1);
 assert.equal(current.results[0].status,'absent');
});

test('Assigned engineer can prepare drawings before handoff and link delivery without gaining access to client contracts',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004'),other=await login(db,'10014'),logistician=await login(db,'10016');
  for(const [id,role] of [['10004','engineer'],['10014','engineer'],['10016','logistician']])await approve(db,owner,id,role);
  const created=await call(db,'create',{...object,phone:'+7 900 000 00 42',email:'test@example.org',engineerId:'tg-10004'},owner);
  assert.equal(created.status,200,await created.clone().text());
  const {id:orderId}=await created.json() as {id:string};
  const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const get=async(token:string)=>(await (await call(db,'engineering',undefined,token,cfg)).json() as {objects:{client:string;email:string;inExecution:boolean;address:string}[];files:{orderId:string;kind:string}[]});
  assert.equal((await get(engineer)).objects[0].client,object.client);
  assert.equal((await get(engineer)).objects[0].email,'test@example.org');
  assert.equal((await get(engineer)).objects[0].inExecution,false);
  assert.doesNotMatch(JSON.stringify(await get(engineer)),/"contract"|"paid"/);
  assert.deepEqual((await get(other)).objects,[]);
  const upload=await handleWork(engineeringUpload(engineer,orderId),['engineering-file-upload'],db,cfg);
  assert.equal(upload.status,200,await upload.clone().text());
  const {id:fileId}=await upload.json() as {id:string};
  assert.equal((await call(db,'engineering-file/'+fileId,undefined,other,cfg)).status,404);
  assert.equal((await call(db,'engineering-file-status',{id:fileId,revision:1,status:'released'},engineer,cfg)).status,404);
  for(const kind of ['specification','cutting']){
   const original=engineeringUpload(engineer,orderId);
   const form=await original.formData();
   form.set('kind',kind);
   const req=new Request(original.url,{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+engineer},body:form});
   const result=await handleWork(req,['engineering-file-upload'],db,cfg);
   assert.equal(result.status,200);
   const saved=await result.json() as {id:string};
   assert.equal((await call(db,'engineering-file/'+saved.id,undefined,engineer,cfg)).status,200);
  }
  const reopened=await get(engineer);
  assert.deepEqual(reopened.files.filter((f:{orderId:string})=>f.orderId===orderId).map((f:{kind:string})=>f.kind).sort(),['cutting','drawing','specification']);
  const request={orderId,revision:1,receiverName:'Получатель',receiverPhone:'+7 900 000 00 43',deliveryDue:'2026-12-28',deliveryAddress:'Адрес доставки'};
  assert.equal((await call(db,'engineering-delivery-save',request,other,cfg)).status,404);
  assert.equal((await call(db,'engineering-delivery-save',request,engineer,cfg)).status,200);
  const delivery=await (await call(db,'logistics',undefined,logistician,cfg)).json() as {deliveries:{id:string;address:string;due:string}[]};
  assert.equal(delivery.deliveries[0].id,orderId);
  assert.equal(delivery.deliveries[0].address,request.deliveryAddress);
  assert.equal(delivery.deliveries[0].due,request.deliveryDue);
  assert.equal((await get(engineer)).objects[0].address,object.address);
 }finally{db.sqlite.close()}
});

test('Workshop receipt publishes uploaded pages once and scopes photos and review to authorized roles',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),{chief:accountant}=await accountingSetup(db),deputy=await login(db,'10017');
  await approve(db,x.owner,'10017','deputy');
  const cfg={...config,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const receipt={id:crypto.randomUUID(),orderId:x.orderId,date:'2026-12-16',note:'Помята упаковка'};
  const start=await call(db,'workshop-receipt-start',receipt,x.engineer,cfg);
  assert.equal(start.status,200,await start.clone().text());
  const fileIds=[crypto.randomUUID(),crypto.randomUUID()];
  for(const id of fileIds){
   const form=new FormData();form.set('kind','stock_receipt');form.set('recordId',receipt.id);form.set('uploadId',id);
   form.set('file',new File(['%PDF-1.7 PHOTODOC'],'page.pdf'));
   for(let i=0;i<2;i++){
    const request=new Request('https://crm.test/api/work/stock-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+x.engineer},body:form});
    const uploaded=await handleWork(request,['stock-file-upload'],db,cfg);
    assert.equal(uploaded.status,200,await uploaded.clone().text());
   }
  }
  assert.equal((await call(db,'stock-file/'+fileIds[0],undefined,accountant,cfg)).status,404);
  const publish={id:receipt.id,action:'publish',fileIds};
  for(let i=0;i<2;i++)assert.equal((await call(db,'workshop-receipt-update',publish,x.engineer,cfg)).status,200);
  for(const [role,token] of [['director',x.owner],['deputy',deputy],['accountant',accountant]]){
   const stock=await (await call(db,'stock',undefined,token,cfg)).json() as {rows:{workshopReceipt:{fileIds:string[]}}[];files:{id:string;record_id:string}[];balances:unknown[]};
   assert.equal(stock.rows.length,1);assert.equal(stock.files.length,2,role+JSON.stringify(stock));assert.equal(stock.balances.length,0);
   const {receiptPages}=await import('../lib/receipt-pages.ts');
   assert.deepEqual(receiptPages(stock.files,receipt.id,stock.rows[0].workshopReceipt.fileIds).map(f=>f.id),fileIds,role);
   assert.equal((await call(db,'stock-file/'+fileIds[0],undefined,token,cfg)).status,200);
  }
  assert.equal((await call(db,'stock-file/'+fileIds[0],undefined,x.other,cfg)).status,404);
  const review={id:receipt.id,action:'review',status:'verified',reviewAt:''};
  assert.equal((await call(db,'workshop-receipt-update',review,x.engineer,cfg)).status,403);
  assert.equal((await call(db,'workshop-receipt-update',review,accountant,cfg)).status,200);
  const summary=await (await call(db,'workshop-receipt-summary',undefined,deputy,cfg)).json() as {count:number};
  assert.equal(summary.count,0);
 }finally{db.sqlite.close()}
});

test('Workshop roster and timesheet keep contacts, roles and actual worked minutes scoped',async()=>{
 const db=database();try{
  const {owner,chief:accountant}=await accountingSetup(db);
  const engineer=await login(db,'10004'),manager=await login(db,'10002'),worker=await login(db,'10016'),deputy=await login(db,'10017');
  await approve(db,owner,'10004','engineer');await approve(db,owner,'10016','production');await approve(db,owner,'10017','deputy');
  const employeeId=crypto.randomUUID(),directorId=crypto.randomUUID(),day='2026-11-15';
  const contact={id:employeeId,revision:0,name:'Тестовый мастер',position:'Сборщик',phone:'+7 900 000 00 00',additionalPhone:'',email:'',active:true};
  assert.equal((await call(db,'workshop-contact-save',contact,owner)).status,200);
  assert.equal((await call(db,'workshop-contact-save',{...contact,id:directorId,name:'Тестовый директор',position:'Генеральный директор'},owner)).status,200);
  const cfg={...config,workshopRoster:JSON.stringify([
   {id:crypto.randomUUID(),name:'Мастер Тестовый',position:'Сборщик'},
   {id:crypto.randomUUID(),name:'Тестовый инженер',position:'Главный инженер'},
  ])};
  const workshop=await (await call(db,'workshop',undefined,engineer,cfg)).json() as {contacts:{id:string;phone:string}[]};
  assert.equal(workshop.contacts.length,2);
  assert.equal(workshop.contacts.find((item:{id:string})=>item.id===employeeId)!.phone,contact.phone);
  assert.ok(!workshop.contacts.some((item:{id:string})=>item.id===directorId));
  const read=(token:string)=>handleWork(req('workshop-timesheet?month=2026-11',undefined,token),['workshop-timesheet'],db,cfg);
  for(const token of [manager,worker])assert.equal((await read(token)).status,403);
  const base={employeeId,day,status:'working',start:'08:00',end:'',nextDay:false,breakMinutes:0,revision:0};
  assert.equal((await call(db,'workshop-attendance-save',base,accountant,cfg)).status,403);
  assert.equal((await call(db,'workshop-attendance-save',{...base,employeeId:directorId},engineer,cfg)).status,404);
  const open=await (await call(db,'workshop-attendance-save',base,engineer,cfg)).json() as {minutes:number|null};
  assert.equal(open.minutes,null);
  const saved=await (await call(db,'workshop-attendance-save',{...base,end:'17:15',breakMinutes:45,revision:1},engineer,cfg)).json() as {minutes:number};
  assert.equal(saved.minutes,510);
  assert.equal((await call(db,'workshop-attendance-save',{...base,end:'17:00',revision:1},engineer,cfg)).status,409);
  const night=await (await call(db,'workshop-attendance-save',{...base,day:'2026-11-16',start:'22:00',end:'06:00',nextDay:true,breakMinutes:30},engineer,cfg)).json() as {minutes:number};
  assert.equal(night.minutes,450);
  assert.equal((await call(db,'workshop-attendance-save',{...base,day:'2026-11-17',end:'06:00'},engineer,cfg)).status,400);
  const sick=await (await call(db,'workshop-attendance-save',{...base,day:'2026-11-17',status:'sick'},engineer,cfg)).json() as {minutes:number};
  assert.equal(sick.minutes,0);
  const planned=await (await call(db,'workshop-attendance-save',{...base,day:'2096-02-29',manualMinutes:480},engineer,cfg)).json() as {planned:boolean;minutes:number|null;manualMinutes:number};
  assert.equal(planned.planned,true);
  assert.equal(planned.minutes,null);
  assert.equal(planned.manualMinutes,480);
  const manualContact={...contact,id:crypto.randomUUID(),name:'Новый сотрудник',phone:''};
  assert.equal((await call(db,'workshop-contact-save',manualContact,engineer,cfg)).status,200);
  const manual={...base,employeeId:manualContact.id,day:'2026-11-18',manualMinutes:450};
  assert.equal((await call(db,'workshop-attendance-save',{...manual,manualMinutes:1441},engineer,cfg)).status,400);
  const manualResult=await (await call(db,'workshop-attendance-save',manual,engineer,cfg)).json() as {minutes:number;start:string};
  assert.equal(manualResult.minutes,450);
  assert.equal(manualResult.start,'');
  const preview=req('workshop-contact-save',{...manualContact,revision:1},owner);
  preview.headers.set('X-P1-View-Role','engineer');
  assert.equal((await handleWork(preview,['workshop-contact-save'],db,cfg)).status,403);
  assert.equal((await call(db,'workshop-attendance-save',base,deputy,cfg)).status,403);
  for(const token of [owner,accountant,deputy]){
   const result=await (await read(token)).json() as {employees:object[];canEdit:boolean;entries:{minutes:number}[]};
   assert.ok(result.employees.every((employee:object)=>!('position' in employee)));
   assert.equal(result.canEdit,false);
   assert.equal(result.entries.length,4);
   assert.equal(result.entries.reduce((sum:number,entry:{minutes:number})=>sum+entry.minutes,0),1410);
   assert.equal(result.employees.length,3);
  }
 }finally{db.sqlite.close()}
});

test('Engineer creates scheduled team tasks for production, and Secretary can assign one without AI',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004'),production=await login(db,'10015'),manager=await login(db,'10002');
  await approve(db,owner,'10004','engineer');await approve(db,owner,'10015','production');await approve(db,owner,'10002','manager');
  db.sqlite.prepare('UPDATE work_members SET name=? WHERE telegram_id=?').run('Иван Петров','10015');
  const team=await handleWork(req('departments?department=team',undefined,engineer),['departments'],db,config);
  const data=await team.json() as {staff:{role:string}[]};
  assert.deepEqual(data.staff.map((person:{role:string})=>person.role).sort(),['engineer','production']);
  const task={id:crypto.randomUUID(),department:'team',assigneeId:'tg-10015',revision:0,title:'Проверить раскрой',description:'Комплект проёмов',due:'2027-02-12T11:00:00+03:00'};
  assert.equal((await call(db,'department-task-save',{...task,assigneeId:'tg-10002'},engineer)).status,400);
  assert.equal((await call(db,'department-task-save',task,engineer)).status,200);
  for(const token of [engineer,production]){
   const calendar=await (await call(db,'calendar',undefined,token)).json() as {items:{title:string;assigneeName:string}[]};
   assert.equal(calendar.items[0].title,task.title);
   assert.equal(calendar.items[0].assigneeName,'Иван Петров');
  }
  assert.equal((await call(db,'department-task-save',{...task,revision:1,action:'cancel'},production)).status,403);
  assert.equal((await call(db,'department-task-save',{...task,revision:1,action:'report',status:'review',report:'Готово'},production)).status,200);
  assert.equal((await call(db,'department-task-save',{...task,revision:2,action:'accept'},engineer)).status,200);
  const command={id:crypto.randomUUID(),query:'Поставь задачу Иван Петров на завтра в 12:00: проверить стекло'};
  for(let i=0;i<2;i++){
   const response=await call(db,'secretary-command',command,engineer);
   assert.equal(response.status,200,await response.clone().text());
   assert.match((await response.json() as {answer:string}).answer,/Иван Петров/);
  }
  const calendar=await (await call(db,'calendar',undefined,production)).json() as {items:{title:string}[]};
  assert.equal(calendar.items.length,1);
  assert.equal(calendar.items[0].title,'проверить стекло');
  assert.deepEqual((await (await call(db,'calendar',undefined,manager)).json() as {items:unknown[]}).items,[]);
 }finally{db.sqlite.close()}
});

test('Object coordination gives the assigned engineer work contacts and scoped logistics and installation tasks',async()=>{
 const db=database();try{
  const x=await installerSetup(db),engineer=await login(db,'10004'),otherEngineer=await login(db,'10014'),logistician=await login(db,'10016'),otherLogistician=await login(db,'10017');
  for(const [id,role] of [['10004','engineer'],['10014','engineer'],['10016','logistician'],['10017','logistician']])await approve(db,x.owner,id,role);
  assert.equal((await call(db,'assign',{orderId:x.orderId,engineerId:'tg-10004',revision:1},x.owner)).status,200);
  assert.equal((await call(db,'visit-save',visitInput(x.profile.id,x.orderId),x.manager)).status,200);
  const get=(token:string)=>handleWork(req('object-coordination?orderId='+x.orderId,undefined,token),['object-coordination'],db,config);
  assert.equal((await get(otherEngineer)).status,404);
  assert.equal((await get(x.manager)).status,403);
  const assigned=await (await get(engineer)).json() as {installers:{phone:string}[];visits:unknown[]};
  assert.equal(assigned.installers[0].phone,x.profile.phone);
  assert.equal(assigned.visits.length,1);
  assert.doesNotMatch(JSON.stringify(assigned),/taxId|bank|account|Тестовый банк/);
  const base={id:crypto.randomUUID(),orderId:x.orderId,kind:'logistics',assigneeId:'tg-10016',title:'Забрать профиль',description:'Четыре пачки',pickup:'Склад в Вешках',destination:'Объект в Москве',due:'2027-02-12T12:00:00+03:00'};
  assert.equal((await call(db,'object-coordination-save',base,otherEngineer)).status,404);
  assert.equal((await call(db,'object-coordination-save',{...base,pickup:''},engineer)).status,400);
  for(let i=0;i<2;i++)assert.equal((await call(db,'object-coordination-save',base,engineer)).status,200);
  assert.equal((await call(db,'object-coordination-save',{...base,kind:'installation',id:crypto.randomUUID(),assigneeId:'tg-10009'},engineer)).status,400);
  assert.equal((await call(db,'object-coordination-save',{...base,kind:'installation',id:crypto.randomUUID(),assigneeId:'tg-10008'},engineer)).status,200);
  const readLogistics=async(token:string)=>(await (await call(db,'logistics',undefined,token)).json() as {objectTasks:{description:string}[]}).objectTasks;
  const tasks=await readLogistics(logistician);
  assert.equal(tasks.length,1);assert.match(tasks[0].description,/Вешках[\s\S]*Москве/);
  assert.deepEqual(await readLogistics(otherLogistician),[]);
  const report={id:base.id,revision:1,status:'review',report:'Согласовано время выезда'};
  assert.equal((await call(db,'logistics-object-task-report',report,otherLogistician)).status,404);
  assert.equal((await call(db,'logistics-object-task-report',report,logistician)).status,200);
  const updates=await (await get(engineer)).json() as {tasks:{id:string;report:string}[]};
  assert.equal(updates.tasks.find((task:{id:string})=>task.id===base.id)!.report,report.report);
  const calendar=await (await call(db,'calendar',undefined,x.installer)).json() as {items:{kind:string}[]};
  assert.equal(calendar.items.filter((item:{kind:string})=>item.kind==='Задача команды').length,1);
  assert.equal((await call(db,'department-task-save',{id:base.id,revision:2,action:'accept'},engineer)).status,200);
 }finally{db.sqlite.close()}
});

test('Engineer registers new crews and independently assigns and replaces them on their own object',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),installer=await login(db,'10008');await approve(db,x.owner,'10008','installer');
  const profile=installerInput();
  assert.equal((await call(db,'installer-save',profile,x.owner)).status,200);
  const body={id:crypto.randomUUID(),revision:0,name:'Новая бригада',phone:'+79000000012',email:'crew@example.test',car:'Газель',legalStatus:'Физлицо',companyName:'',notes:'Рабочая карточка'};
  assert.equal((await call(db,'installer-contact-save',body,x.engineer)).status,200);
  assert.equal((await call(db,'installer-contact-save',{...body,revision:1,notes:'Бригада доступна с понедельника'},x.engineer)).status,200);
  assert.equal((await call(db,'installer-contact-save',{...body,revision:2,account:'1'.repeat(20)},x.engineer)).status,400);
  assert.equal((await call(db,'installer-save',profile,x.engineer)).status,403);
  const get=(token:string)=>(handleWork(req('object-coordination?orderId='+x.orderId,undefined,token),['object-coordination'],db,config));
  const before=await (await get(x.engineer)).json() as {crewOptions:unknown[];assignment:{revision:number}};
  assert.equal(before.crewOptions.length,2);
  assert.equal((await get(x.other)).status,404);
  const assign={orderId:x.orderId,profileId:body.id,revision:before.assignment.revision};
  assert.equal((await call(db,'installer-assign',assign,x.other)).status,404);
  assert.equal((await call(db,'installer-assign',assign,x.engineer)).status,200);
  assert.equal((await call(db,'installer-assign',assign,x.engineer)).status,200);
  const first=await (await get(x.engineer)).json() as {assignment:{profileId:string;revision:number};installers:{name:string;actorId:string}[]};
  assert.equal(first.assignment.profileId,body.id);
  assert.equal(first.installers[0].name,body.name);
  assert.equal(first.installers[0].actorId,'');
  const visit=visitInput(body.id,x.orderId);
  assert.equal((await call(db,'visit-save',visit,x.engineer)).status,200);
  const replace={orderId:x.orderId,profileId:profile.id,revision:first.assignment.revision};
  assert.equal((await call(db,'installer-assign',replace,x.engineer)).status,409);
  assert.equal((await call(db,'installer-assign',{...replace,cancelPreviousVisits:true},x.engineer)).status,200);
  const next=await (await get(x.engineer)).json() as {assignment:{profileId:string};visits:unknown[];installers:{actorId:string}[]};
  assert.equal(next.assignment.profileId,profile.id);
  assert.equal(next.visits.length,0);
  assert.equal(next.installers[0].actorId,'tg-10008');
  const nextVisit=visitInput(profile.id,x.orderId);
  assert.equal((await call(db,'visit-save',nextVisit,x.engineer)).status,200);
  assert.equal((await call(db,'visit-confirm',{id:nextVisit.id,revision:1},installer)).status,200);
  const view=await (await call(db,'installation-work',undefined,x.engineer)).json() as {profiles:{id:string;notes:string}[];visits:{id:string;status:string}[]};
  assert.equal(view.profiles.find((entry:{id:string})=>entry.id===body.id)!.notes,'Бригада доступна с понедельника');
  assert.equal(view.visits.find((entry:{id:string})=>entry.id===visit.id)!.status,'cancelled');
  assert.doesNotMatch(JSON.stringify(view),/taxId|bankName|account|Тестовый банк/);
 }finally{db.sqlite.close()}
});

test('Engineer visit sends its exact Telegram card past the backlog and records the authenticated confirmation',async()=>{
 const db=database();try{
  const x=await installerSetup(db),engineer=await login(db,'10004');
  await approve(db,x.owner,'10004','engineer');
  assert.equal((await call(db,'assign',{orderId:x.orderId,engineerId:'tg-10004',revision:1},x.owner)).status,200);
  db.sqlite.prepare("UPDATE work_members SET name=? WHERE telegram_id='10008'").run('Алексей Проверка');
  const sent:TestMessage[]=[],runtime=notificationRuntime(body=>{sent.push(body);return Response.json({ok:true,result:{message_id:90}})});
  const cfg=await connectNotifications(db,x.owner,runtime);
  const insert=db.sqlite.prepare("INSERT INTO work_notification_outbox(id,kind,entity_id,recipient_id,due,state,attempts,next_at,created_at,updated_at) VALUES(?, 'test', ?, 'tg-10001', ?, 'pending', 0, ?, ?, ?)");
  const earlier=Date.now()-60000;
  for(let i=0;i<25;i++)insert.run('old-'+i,String(i),earlier,earlier,earlier,earlier);
  const v=visitInput(x.profile.id,x.orderId);
  const created=await call(db,'visit-save',v,engineer,cfg);
  assert.equal(created.status,200,await created.clone().text());
  assert.equal((await created.json() as {delivery:string}).delivery,'sent');
  assert.equal(sent.length,1);
  assert.equal(sent[0].chat_id,10008);
  assert.match(sent[0].text,/Адрес: Тестовый адрес монтажа, дом 7/);
  assert.match(sent[0].text,/Начало: .*09:00 МСК/);
  assert.match(sent[0].text,/Задание: Установить раздвижные конструкции/);
  const button=sent[0].reply_markup.inline_keyboard[0][0];
  assert.equal(button.text,'Подтвердить выезд');
  assert.equal(new URL(button.web_app.url).searchParams.get('visit'),v.id);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1},x.other,cfg)).status,404);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1,confirmedBy:'Подмена'},x.installer,cfg)).status,400);
  const read=async()=>((await (await handleWork(req('object-coordination?orderId='+x.orderId,undefined,engineer),['object-coordination'],db,cfg)).json() as {visits:{delivery:string;confirmedByName:string;confirmedAt:string}[]})).visits[0];
  assert.equal((await read()).delivery,'sent');
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1},x.installer,cfg)).status,200);
  const confirmed=await read();
  assert.equal(confirmed.confirmedByName,'Алексей Проверка');
  assert.ok(confirmed.confirmedAt);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1},x.installer,cfg)).status,200);
  assert.equal((await read()).confirmedAt,confirmed.confirmedAt);
  const reschedule={...v,revision:1,start:'2030-03-20T10:00:00+03:00'};
  const moved=await call(db,'visit-save',reschedule,engineer,cfg);
  assert.equal(moved.status,200,await moved.clone().text());
  assert.equal((await moved.json() as {delivery:string}).delivery,'sent');
  assert.equal((await read()).confirmedByName,undefined);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1},x.installer,cfg)).status,409);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:2},x.installer,cfg)).status,200);
  assert.equal((await read()).confirmedByName,'Алексей Проверка');
 }finally{db.sqlite.close()}
});

test('Monthly roster follows new contacts and preserves corrections to imported shifts',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),engineer=await login(db,'10004');
  await approve(db,owner,'10004','engineer');
  const id=crypto.randomUUID();
  const cfg={...config,attendanceImport:JSON.stringify({month:'2026-12',importedAt:new Date().toISOString(),
   days:[1,2,3],rows:[{id,name:'Мастер тест',position:'Мастер',hours:[8,0,'О']}]})};
  async function sheet(month:string){
   const res=await handleWork(req('workshop-timesheet?month='+month,undefined,owner),['workshop-timesheet'],db,cfg);
   assert.equal(res.status,200);
   return await res.json() as {employees:{id:string}[];entries:{minutes:number;status:string}[]};
  }
  const december=await sheet('2026-12');
  assert.deepEqual(december.entries.map(e=>e.status),['working','absent','leave']);
  assert.equal((await call(db,'workshop-attendance-save',{employeeId:id,day:'2026-12-01',revision:1,status:'working',manualMinutes:420},engineer,cfg)).status,200);
  const fresh={id:crypto.randomUUID(),revision:0,name:'Новый мастер',position:'',phone:'',additionalPhone:'',email:'',active:true};
  assert.equal((await call(db,'workshop-contact-save',fresh,engineer,cfg)).status,200);
  for(const month of ['2027-01','2028-02']){
   const next=await sheet(month);
   assert.deepEqual(next.employees.map(e=>e.id).sort(),[id,fresh.id].sort());
   assert.equal(next.entries.length,0);
  }
  const saved=await sheet('2026-12');
  assert.equal(saved.entries.length,3);
  assert.equal(saved.entries[0].minutes,420);
 }finally{db.sqlite.close()}
});

test('An imported roster keeps the renamed employee and historical hours after promotion',async()=>{
 const db=database();
 try{
  const {owner,chief}=await accountingSetup(db);
  const engineer=await login(db,'10004'),deputy=await login(db,'10017');
  await approve(db,owner,'10004','engineer');
  await approve(db,owner,'10017','deputy');
  const id=crypto.randomUUID(),rosterId=crypto.randomUUID(),attendanceId=crypto.randomUUID();
  const contact={id,revision:0,name:'Тестов Семён Сергеевич',position:'Мастер',phone:'+79000000000',additionalPhone:'',email:'',active:true};
  assert.equal((await call(db,'workshop-contact-save',contact,engineer)).status,200);
  const cfg={...config,
   workshopRoster:JSON.stringify([{id:rosterId,name:'Семен Сергеевич Тестов',position:'Мастер'}]),
   attendanceImport:JSON.stringify({month:'2026-12',importedAt:'2026-12-14T15:00:00Z',days:[14],
    rows:[{id:attendanceId,name:contact.name,position:'Мастер',hours:[8]}]}),
  };
  const day='2026-12-14';
  const work={employeeId:id,day,revision:1,status:'working',manualMinutes:435};
  const name='Тестов Семён Александрович';
  assert.equal((await call(db,'workshop-contact-save',{...contact,revision:1,name},engineer,cfg)).status,200);
  assert.equal((await call(db,'workshop-attendance-save',work,engineer,cfg)).status,200);
  async function read(token:string,month='2026-12'){
   const res=await handleWork(req('workshop-timesheet?month='+month,undefined,token),['workshop-timesheet'],db,cfg);
   assert.equal(res.status,200);
   return await res.json() as {canEdit:boolean;employees:{id:string;name:string;active:boolean}[];entries:{employeeId:string;minutes:number}[]};
  }
  assert.deepEqual((await read(engineer)).employees,[{id,name,active:true}]);
  assert.equal((await call(db,'workshop-contact-save',{...contact,revision:2,name,position:'Генеральный директор'},owner,cfg)).status,200);
  for(const token of [engineer,owner,chief,deputy]){
   const sheet=await read(token);
   assert.deepEqual(sheet.employees,[{id,name,active:false}]);
   assert.deepEqual(sheet.entries.map(e=>[e.employeeId,e.minutes]),[[id,435]]);
   assert.deepEqual((await read(token,'2026-11')).employees,[]);
  }
  assert.equal((await call(db,'workshop-attendance-save',{...work,day:'2026-12-13',revision:0},engineer,cfg)).status,404);
  assert.equal((await call(db,'workshop-attendance-save',{...work,revision:2,manualMinutes:450},engineer,cfg)).status,200);
  assert.equal((await read(chief)).entries[0].minutes,450);
 }finally{db.sqlite.close()}
});

test('Manager and owner create automatic technical cards by address without exposing client finances',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),engineer=await login(db,'10004');
  await approve(db,owner,'10002','manager');
  await approve(db,owner,'10004','engineer');
  const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const cards=async()=>await (await call(db,'engineering',undefined,engineer,cfg)).json() as {objects:{id:string;address:string;client:string;email:string;phone:string;installationMode:string;executionStage:string;managerName:string}[];files:{orderId:string}[]};
  const ids:string[]=[];
  for(const token of [manager,owner]){
   const address='Улица Тестовая, '+(ids.length+1);
   const response=await call(db,'create',{...object,address,phone:'+79000000001',email:'qa@example.org',installationMode:'with',installationFee:123456},token);
   assert.equal(response.status,200,await response.clone().text());
   const {id}=await response.json() as {id:string};
   ids.push(id);
   const card=(await cards()).objects.find((o:{id:string})=>o.id===id)!;
   assert.equal(card.address,address);
   assert.equal(card.client,object.client);
   assert.equal(card.email,'qa@example.org');
   assert.equal(card.phone,'+79000000001');
   assert.equal(card.installationMode,'with');
   assert.ok(card.executionStage);
   if(token===manager){
    assert.ok(card.managerName);
    assert.equal((await call(db,'details',{orderId:id,email:'updated@example.org',revision:1},manager)).status,200);
    assert.deepEqual((await cards()).objects.filter((o:{id:string})=>o.id===id).map((o:{email:string})=>o.email),['updated@example.org']);
   }
   assert.equal((await handleWork(sourceUpload(token,id),['engineering-file-upload'],db,cfg)).status,200);
  }
  assert.equal((await handleWork(engineeringUpload(engineer,ids[0]),['engineering-file-upload'],db,cfg)).status,200);
  const result=await cards();
  assert.deepEqual(result.files.map((file:{orderId:string})=>file.orderId),[ids[0]]);
  assert.doesNotMatch(JSON.stringify(result),/"contract"|"paid"|"quote"|"cost"|"installationFee"|123456|contract_appendix/);
  const montage=await call(db,'installation-objects',undefined,engineer,cfg);
  assert.doesNotMatch(await montage.text(),/installationFee|123456/);
  assert.equal((await call(db,'billing',undefined,engineer,cfg)).status,403);
 }finally{db.sqlite.close()}
});

test('Object attachments go from manager to engineer and back, including trash and restore',async()=>{
 const db=database();
 try{
  const x=await engineeringSetup(db);
  const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  for(const [author,reader,name,bytes] of [
   [x.manager,x.engineer,'Замер.xyz',new TextEncoder().encode('A-17')],
   [x.engineer,x.manager,'Фото.png',new Uint8Array(readFileSync(new URL('../public/p1-icon-192.png',import.meta.url)))]
  ] as const){
   const id=crypto.randomUUID(),form=new FormData();
   for(const [key,value] of Object.entries({id,orderId:x.orderId,kind:'object_attachment',title:name}))form.set(key,value);
   form.set('file',new File([bytes],name));
   const req=new Request('https://crm.test/api/work/engineering-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+author},body:form});
   const result=await handleWork(req,['engineering-file-upload'],db,cfg);
   assert.equal(result.status,200,await result.clone().text());
   const download=(token:string)=>call(db,'engineering-file/'+id,undefined,token,cfg);
   const status=(token:string,revision:number,status:string)=>call(db,'engineering-file-status',{id,revision,status},token,cfg);
   assert.deepEqual(new Uint8Array(await (await download(reader)).arrayBuffer()),bytes);
   assert.equal((await download(x.other)).status,404);
   assert.equal((await status(reader,1,'withdrawn')).status,404);
   assert.equal((await status(author,1,'withdrawn')).status,200);
   assert.equal((await download(reader)).status,404);
   assert.equal((await status(author,2,'draft')).status,200);
   assert.deepEqual(new Uint8Array(await (await download(reader)).arrayBuffer()),bytes);
  }
 }finally{db.sqlite.close()}
});

test('Engineer enters attendance once, other roles share actuals and plans with no automatic hours',async()=>{
 const db=database();
 try{
  const {owner,chief}=await accountingSetup(db);
  const engineer=await login(db,'10004'),deputy=await login(db,'10017');
  await approve(db,owner,'10004','engineer');await approve(db,owner,'10017','deputy');
  const id=crypto.randomUUID(),name='Тестов Артём Павлович';
  const cfg={...config,attendanceImport:JSON.stringify({month:'2096-01',days:[5,6],importedAt:'2026-12-16T10:00:00Z',rows:[{id,name,position:'Мастер',hours:[8,0]}]})};
  async function read(token:string,month:string){
   const res=await handleWork(req('workshop-timesheet?month='+month,undefined,token),['workshop-timesheet'],db,cfg);
   assert.equal(res.status,200);return await res.json() as {month:string;canEdit:boolean;employees:{id:string;name:string}[];entries:{minutes:number|null;planned?:boolean;manualMinutes:number}[]};
  }
  const write=(token:string,day:string,manualMinutes:number,revision=0)=>call(db,'workshop-attendance-save',{employeeId:id,day,status:'working',revision,manualMinutes},token,cfg);
  for(const token of [engineer,owner,chief,deputy]){
   const sheet=await read(token,'2096-01');
   assert.equal(sheet.canEdit,token===engineer);
   assert.equal(sheet.employees.find(e=>e.id===id)?.name,name);
   assert.deepEqual(sheet.entries,[]);
   if(token!==engineer)assert.equal((await write(token,'2026-12-15',480)).status,403);
  }
  assert.equal((await write(engineer,'2026-12-15',480)).status,200);
  assert.equal((await write(engineer,'2026-12-15',450,1)).status,200);
  // Simulate an old import that incorrectly persisted a future shift as worked.
  const state=JSON.parse(db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!.payload as string);
  state.attendance['2096-01-05']={[id]:{...state.attendance['2026-12-15'][id],day:'2096-01-05',manualMinutes:480,minutes:480,revision:1,updatedBy:'Перенос из табеля',updatedAt:'2026-12-16T10:00:00Z'}};
  db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify(state));
  for(const token of [engineer,owner,chief,deputy])assert.deepEqual((await read(token,'2096-01')).entries,[]);
  assert.equal((await write(engineer,'2096-01-05',480)).status,200);
  for(const token of [engineer,owner,chief,deputy]){
   const actual=await read(token,'2026-12'),plan=await read(token,'2096-01');
   assert.deepEqual(actual.entries.map(e=>e.minutes),[450]);
   assert.deepEqual(plan.entries.map(e=>[e.minutes,e.manualMinutes,e.planned]),[[null,480,true]]);
   assert.deepEqual((await read(token,'2096-02')).entries,[]);
  }
 }finally{db.sqlite.close()}
});

test('Owner uploads a receipt for an unassigned object and the engineer reopens its original',async()=>{
 const db=database();
 try{
  const x=await engineeringSetup(db);
  const cfg={...config,accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
  const {id:orderId}=await (await call(db,'create',{...object,address:'Тестовая 208'},x.owner,cfg)).json() as {id:string};
  assert.ok(orderId);
  const id=crypto.randomUUID(),fileId=crypto.randomUUID();
  const stale=new Request('https://crm.test/api/work/workshop-receipt-start',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+x.owner,'Content-Type':'application/json','X-P1-Expected-Member':'tg-10004'},body:JSON.stringify({id,orderId,date:'2026-12-16',note:''})});
  assert.equal((await handleWork(stale,['workshop-receipt-start'],db,cfg)).status,401);
  assert.equal((await call(db,'workshop-receipt-start',{id,orderId,date:'2026-12-16',note:''},x.owner,cfg)).status,200);
  const bytes=new Uint8Array(readFileSync(new URL('../public/p1-icon-192.png',import.meta.url)));
  const form=new FormData();
  for(const [k,v] of Object.entries({kind:'stock_receipt',recordId:id,uploadId:fileId}))form.set(k,v);
  form.set('file',new File([bytes],'Накладная.png'));
  const req=new Request('https://crm.test/api/work/stock-file-upload',{method:'POST',headers:{origin:'https://crm.test',authorization:'Bearer '+x.owner},body:form});
  assert.equal((await handleWork(req,['stock-file-upload'],db,cfg)).status,200);
  assert.equal((await call(db,'stock-file/'+fileId,undefined,x.engineer,cfg)).status,404);
  assert.equal((await call(db,'workshop-receipt-update',{id,action:'publish',fileIds:[fileId]},x.owner,cfg)).status,200);
  const stock=await (await call(db,'stock',undefined,x.engineer,cfg)).json() as {rows:{orderId:string;id:string}[]};
  assert.ok(stock.rows.some((r:{id:string;orderId:string})=>r.orderId===orderId&&r.id===id));
  assert.deepEqual(new Uint8Array(await (await call(db,'stock-file/'+fileId,undefined,x.engineer,cfg)).arrayBuffer()),bytes);
 }finally{db.sqlite.close()}
});

test('Engineer creates manual receipt without files, owner credentials or storage, visible for review once',async()=>{
 const db=database();try{
  const x=await engineeringSetup(db),{chief}=await accountingSetup(db),deputy=await login(db,'10017');
  await approve(db,x.owner,'10017','deputy');
  const receipt={id:crypto.randomUUID(),manual:true,orderId:x.orderId,date:'2026-12-16',counterparty:'Тестовый поставщик',document:'Т-209',contents:'Профиль — 12 шт.',note:'',authorId:'tg-10001'};
  const save=(body:unknown)=>call(db,'workshop-receipt-start',body,x.engineer);
  assert.equal((await save({...receipt,contents:' '})).status,400);
  assert.equal((await call(db,'workshop-receipt-start',receipt,x.other)).status,404);
  for(let n=0;n<2;n++)assert.equal((await save(receipt)).status,200);
  for(const token of [x.engineer,x.owner,chief,deputy]){
   const stock=await (await call(db,'stock',undefined,token)).json() as {rows:{orderId:string;workshopReceipt:{authorId:string;at:string;contents:string}}[];balances:unknown[]};
   assert.equal(stock.rows.length,1);
   const row=stock.rows[0];
   assert.equal(row.orderId,x.orderId);assert.equal(row.workshopReceipt.authorId,'tg-10004');
   assert.ok(row.workshopReceipt.at);assert.equal(row.workshopReceipt.contents,receipt.contents);
   assert.equal(stock.balances.length,0);
  }
  assert.equal((await call(db,'workshop-receipt-update',{id:receipt.id,action:'review',status:'verified',reviewAt:''},chief)).status,200);
 }finally{db.sqlite.close()}
});

test('Technical queue: engineer can track own task without accessing sales or another engineer’s work',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),engineer=await login(db,'10004'),other=await login(db,'10005');
  await approve(db,owner,'10002','manager');
  for(const id of ['10004','10005'])await approve(db,owner,id,'engineer');
  const {id:orderId}=await (await call(db,'create',object,manager)).json() as {id:string};
  const task={id:crypto.randomUUID(),orderId,title:'Проверить чертёж',due:'2027-01-11T10:00:00+03:00',assigneeId:'tg-10004',revision:1};
  assert.equal((await call(db,'task-create',{...task,assigneeId:'tg-10002'},engineer)).status,403);
  assert.equal((await call(db,'task-create',task,engineer)).status,200);
  const read=async(token:string)=>await (await call(db,'overview',undefined,token)).json() as {tasks:{id:string;status:string}[];orders:unknown[];taskObjects:unknown[]};
  const own=await read(engineer);
  assert.deepEqual(own.orders,[]);
  assert.deepEqual(own.taskObjects,[{id:orderId,title:object.title,revision:2}]);
  assert.deepEqual(own.tasks.map(t=>t.id),[task.id]);
  assert.deepEqual((await read(other)).tasks,[]);
  const shift={taskId:task.id,taskRevision:1,revision:2,orderId,due:'2027-01-12T11:00:00+03:00'};
  assert.equal((await call(db,'task-reschedule',shift,other)).status,403);
  assert.equal((await call(db,'task-reschedule',shift,engineer)).status,200);
  assert.equal((await call(db,'task-complete',{orderId,taskId:task.id,taskRevision:2,revision:3,result:'Проверено'},engineer)).status,200);
  assert.equal((await read(engineer)).tasks[0].status,'done');
  const assigned=await (await call(db,'create',{...object,engineerId:'tg-10005',managerId:'tg-10002'},owner)).json() as {id:string};
  assert.equal((await call(db,'task-create',{...task,id:crypto.randomUUID(),orderId:assigned.id},engineer)).status,404);
 }finally{db.sqlite.close()}
});

test('Director alerts are private and record denied export and distinct bulk downloads',async()=>{
 const db=database();
 try{
  const {guard}=await import('../lib/control-events.ts');
  const owner=await login(db,'10001'),engineer=await login(db,'10004'),other=await login(db,'10005');
  await approve(db,owner,'10004','engineer');await approve(db,owner,'10005','deputy');
  assert.equal((await call(db,'backup',undefined,engineer)).status,403);
  assert.equal((await call(db,'security-feed',undefined,other)).status,403);
  const m={telegram_id:'10004',name:'Test',role:'engineer'};
  for(let i=0;i<11;i++)await guard(db,m,false,'engineering-file/'+i,['engineering-file',String(i%10)]);
  await assert.rejects(()=>guard(db,m,false,'engineering-file/11',['engineering-file','11']),{status:429});
  const res=await call(db,'security-feed',undefined,owner);
  assert.equal(res.status,200);
  const alerts=await res.json() as {actor:string;reason:string}[];
  assert.deepEqual(alerts.map(a=>a.actor),['10004','10004']);
  assert.match(alerts[1].reason,/Выгрузка/);
 }finally{db.sqlite.close()}
});

test('Dispatch and receipt scan reject unrelated roles, scoped schedule reports conflicts',async()=>{
 const db=database();
 try{
  const {receiptFields}=await import('../lib/read-receipt.ts');
  assert.deepEqual(receiptFields('{"document":"21","counterparty":"Поставка","contents":"5 шт.","price":100}'),{document:'21',counterparty:'Поставка',contents:'5 шт.'});
  assert.throws(()=>receiptFields('invalid'));
  const owner=await login(db,'10001'),engineer=await login(db,'10004'),other=await login(db,'10002');
  await approve(db,owner,'10004','engineer');await approve(db,owner,'10002','manager');
  assert.equal((await call(db,'receipt-read',{},other)).status,403);
  assert.equal((await call(db,'receipt-read',{},engineer)).status,503);
  const {id}=await (await call(db,'create',object,owner)).json() as {id:string};
  const s=JSON.parse(db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!.payload as string);
  s.installationVisits=['a','b'].map(key=>({id:key,profileId:'x',address:'Тест',orderId:id,start:'2027-01-10T08:00:00Z',end:'2027-01-10T09:00:00Z',status:'planned'}));
  db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify(s));
  const jobs=await (await call(db,'dispatch-board',undefined,engineer)).json() as {conflict:boolean}[];
  assert.deepEqual(jobs.map(j=>j.conflict),[true,true]);
  assert.deepEqual(await (await call(db,'dispatch-board',undefined,other)).json(),[]);
 }finally{db.sqlite.close()}
});

test('Dispatch keeps assigned crew names, scopes visits and calendar, and follows changes',async()=>{
 const db=database();try{
  const x=await installerSetup(db),engineer=await login(db,'10004');
  await approve(db,x.owner,'10004','engineer');
  assert.equal((await call(db,'assign',{orderId:x.orderId,engineerId:'tg-10004',revision:1},x.owner)).status,200);
  const v=visitInput(x.profile.id,x.orderId);
  const list=async(token:string,route='dispatch-board')=>{
   const response=await call(db,route,undefined,token);
   assert.equal(response.status,200);
   type VisitRow={id:string;person:string;address:string;status:string;start:string;confirmed:string};
   if(route!=='calendar')return await response.json() as VisitRow[];
   return (await response.json() as {items:VisitRow[]}).items.filter(i=>i.id==='visit:'+v.id);
  };
  assert.equal((await call(db,'visit-save',v,engineer)).status,200);
  for(const who of [x.owner,x.manager,engineer,x.installer]){
   const rows=await list(who);
   assert.equal(rows.length,1);assert.equal(rows[0].person,x.profile.name);
   assert.equal(rows[0].address,v.address);assert.equal(rows[0].status,'Ждём подтверждения');
   assert.doesNotMatch(JSON.stringify(rows),/taxId|bankName|account|telegramActorId|phone/);
  }
  assert.equal((await list(x.installer,'calendar')).length,1);
  for(const route of ['dispatch-board','calendar'])assert.deepEqual(await list(x.other,route),[]);
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:1},x.installer)).status,200);
  for(const token of [x.installer,engineer,x.manager,x.owner]){
   const [job]=await list(token);assert.equal(job.confirmed,'Staff 10008');assert.equal(job.status,'Подтверждено');
  }
  const next={...v,revision:1,start:'2030-03-21T09:00:00+03:00',end:'2030-03-21T18:00:00+03:00'};
  assert.equal((await call(db,'visit-save',next,engineer)).status,200);
  const [job]=await list(x.installer);assert.equal(job.start,new Date(next.start).toISOString());assert.equal(job.confirmed,'');
  assert.equal((await call(db,'visit-confirm',{id:v.id,revision:2},x.installer)).status,200);
  assert.equal((await call(db,'visit-save',{...next,revision:2,status:'cancelled'},engineer)).status,200);
  for(const token of [x.installer,engineer,x.manager,x.owner])assert.deepEqual(await list(token),[]);
 }finally{db.sqlite.close()}
});

test('Logistician has a private calendar and secretary without finance, export or directory access',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),a=await login(db,'10016'),other=await login(db,'10017');
  for(const id of ['10016','10017'])await approve(db,owner,id,'logistician');
  type Screens={'dispatch-board':unknown[];secretary:{history:unknown[]};calendar:{items:import('../lib/calendar.ts').CalendarItem[]}};
  const get=async<R extends keyof Screens>(route:R,who=a)=>{
   const res=await call(db,route,undefined,who);assert.equal(res.status,200);return await res.json() as Screens[R];
  };
  assert.deepEqual(await get('dispatch-board'),[]);
  for(const path of ['accounting','directory','installers','backup','security-feed'])assert.equal((await call(db,path,undefined,a)).status,403);
  const event={id:crypto.randomUUID(),title:'Склад',revision:0,note:'',start:'2030-03-20T11:00:00+03:00',remindMinutes:-1,entryType:'note'};
  assert.equal((await call(db,'calendar-save',event,a)).status,200);
  assert.equal((await call(db,'calendar-save',{...event,revision:1,title:'Другой склад'},other)).status,404);
  assert.equal((await call(db,'calendar-save',{...event,revision:1,title:'Приёмка'},a)).status,200);
  for(const query of ['Напомни завтра в 10:00 проверить рейс','Поставь задачу себе завтра в 11:00 оформить пропуск']){
   const command={id:crypto.randomUUID(),query};
   for(let i=0;i<2;i++)assert.equal((await call(db,'secretary-command',command,a)).status,200);
  }
  assert.equal((await get('secretary')).history.length,2);
  assert.equal((await get('calendar')).items.length,3);
  assert.ok((await get('calendar')).items.some((e:{title:string})=>e.title==='Приёмка'));
  assert.deepEqual((await get('secretary',other)).history,[]);
  assert.deepEqual((await get('calendar',other)).items,[]);
 }finally{db.sqlite.close()}
});

test('Only owner acknowledges real alerts, persistent across sign-in and monotonic across devices',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),a=await login(db,'10004');await approve(db,owner,'10004','engineer');
  const latest=async(token:string)=>((await (await call(db,'security-feed',undefined,token)).json() as {seenThrough:number;id:number}[]))[0];
  const mark=async(through:number,token=owner)=>(await call(db,'security-read',{through},token)).status;
  assert.equal((await call(db,'backup',undefined,a)).status,403);
  const first=await latest(owner);assert.equal(first.seenThrough,0);
  assert.equal(await mark(first.id,a),403);assert.equal(await mark(first.id+1000),404);
  assert.equal(await mark(first.id),200);
  const again=await login(db,'10001');
  assert.equal((await latest(again)).seenThrough,first.id);
  assert.equal((await call(db,'backup',undefined,a)).status,403);
  const fresh=await latest(again);assert.ok(fresh.id>fresh.seenThrough);
  assert.equal(await mark(fresh.id,again),200);assert.equal(await mark(first.id,again),200);
  assert.equal((await latest(again)).seenThrough,fresh.id);
 }finally{db.sqlite.close()}
});

test('Calendar scopes notes, history and ICS by type independently of alarms',async()=>{
 const {calendarView,calendarIcs,personalEntryType}=await import('../lib/calendar.ts');
 assert.equal(personalEntryType({remindMinutes:-1}),'note');
 assert.equal(personalEntryType({remindMinutes:0}),'reminder');
 const db=database();
 try{
  const owner=await login(db,'10001');
  for(const [user,role] of [['10028','logistician'],['10004','engineer'],['10005','manager'],['10006','accountant'],['10001','director']]){
   const token=role==='director'?owner:role==='accountant'?await accountantSession(db,owner,user):await login(db,user);
   if(role!=='director'&&role!=='accountant')await approve(db,owner,user,role);
   const save=async(body:object)=>assert.equal((await call(db,'calendar-save',body,token)).status,200,role);
   const read=async()=>{
    const response=await call(db,'calendar',undefined,token);
    assert.equal(response.status,200,role);
    return ((await response.json() as {items:import('../lib/calendar.ts').CalendarItem[]})).items;
   };
   const record={id:crypto.randomUUID(),title:'Заметка '+role,start:'2030-03-20T11:00:00+03:00',note:'Маршрут',revision:0,entryType:'note',remindMinutes:60};
   const event={...record,id:crypto.randomUUID(),title:'Выдача груза',entryType:'event',remindMinutes:-1};
   const reminder={...event,id:crypto.randomUUID(),title:'Звонок',entryType:'reminder'};
   for(const entry of [record,event,reminder])await save(entry);
   const entries=await read();
   assert.deepEqual(entries.map((e:{kind:string})=>e.kind).sort(),['Личная заметка','Событие','Напоминание'].sort());
   const notes=calendarView(entries,true);
   assert.deepEqual(notes.active.map(e=>e.id),[record.id]);
   const exported=calendarIcs(notes.active);
   assert.match(exported,/TRIGGER:-PT60M/);
   assert.ok(exported.includes('SUMMARY:'+record.title));
   assert.doesNotMatch(exported,/Выдача груза|Звонок/);
   assert.equal(calendarIcs(calendarView(entries,false).active).split('BEGIN:VEVENT').length,4);
   await save({...record,title:'Изменено',revision:1,remindMinutes:0});
   assert.equal(calendarView(await read(),true).active[0]?.title,'Изменено');
   await save({id:record.id,revision:2,action:'status',status:'done'});
   await save({id:event.id,revision:1,action:'status',status:'cancelled'});
   const closed=calendarView(await read(),true);
   assert.deepEqual(closed.active,[]);
   assert.deepEqual(closed.history.map(e=>e.id),[record.id]);
   assert.equal(calendarView(await read(),false).history.length,2);
  }
 }finally{db.sqlite.close()}
});

for(const scenario of ['private','company','remeasure'])test('Acceptance · '+scenario,async()=>{
 const db=database(),company=scenario==='company',install=scenario==='private';
 try{
 const {owner,chief,manager}=await accountingSetup(db);
 async function member(id:string,role:string){const token=await login(db,id);await approve(db,owner,id,role);return token}
 const engineer=await member('10004','engineer'), production=await member('10016','production'), installer=await member('10008','installer'), dispatcher=await member('10028','logistician');
 const cfg={...config,installerFiles:{bucket:fakeBucket(),encryptionKey:notificationKey},accountingFiles:{bucket:fakeBucket(),encryptionKey:notificationKey}};
 async function ok(r:Response,label:string){if(r.status!==200)assert.fail(label+' '+r.status+' '+(await r.text()).slice(0,200));return await r.json()}
 type ReadRoutes={
  overview:{orders:{id:string;revision:number;batches:unknown[];stage:string;contract?:number;readiness:number}[]};
  accounting:AccountingData;
  logistics:{deliveries:{batchId:string}[]};
  'inquiry-convert':{id:string};
 };
 const send=async<R extends string>(route:R,body:unknown,who:string)=>ok(await call(db,route,body,who,cfg),route) as Promise<R extends keyof ReadRoutes?ReadRoutes[R]:R extends `object-documents/${string}`?{latestSourceVersion:number}:unknown>;
 const input=inquiryInput();await send('inquiry-create',input,manager);
 const {id}=await send('inquiry-convert',{id:input.id,revision:1,title:'Веранда клиента',address:'Москва, адрес клиента',system:'Тёплый алюминий',quantity:3,area:23,due:'2030-03-20'},manager);
 const order=async(who=owner)=>(await send('overview',undefined,who)).orders.find((o:{id:string})=>o.id===id)!;
 const payload=async(fields:object)=>({orderId:id,revision:(await order()).revision,...fields});
 const op=async(route:string,fields:object,who=owner)=>send(route,await payload(fields),who);
 await op('details',{clientType:company?'company':'individual',installationMode:install?'with':'without',installationFee:install?1000:0,deliveryMode:'delivery',receiverName:'Анна',receiverPhone:'+79000000000'},manager);
 await op('assign',{engineerId:'tg-10004',productionId:'tg-10016',...(install?{installerId:'tg-10008'}:{})});
 await op('commercial',{quote:100000,contract:100000},chief);
 await op('payment-plan',{plan:company?'split':'full'},chief);
 await op('payment',{amount:company?80000:100000,requestId:crypto.randomUUID()},chief);
 for(const stage of ['Расчёт КП','КП отправлено','Согласование','Договор','Выиграна'])await op('workflow',{pipeline:'sales',stage},manager);
 await ok(await handleWork(sourceUpload(manager,id),['engineering-file-upload'],db,cfg),'source');
 await op('execution-handoff',{},manager);
 assert.equal((await order(engineer)).contract,undefined);
 assert.equal((await call(db,'accounting',undefined,dispatcher,cfg)).status,403);
 const stage=(stage:string,who:string)=>op('workflow',{pipeline:'execution',stage},who);
 await stage('Закупки',engineer);await stage('Производство',production);await op('readiness',{value:100},production);
 if(scenario==='remeasure'){
  await op('details',{area:25},manager);assert.equal((await order()).readiness,0);
  await op('readiness',{value:100},production);
  await ok(await handleWork(sourceUpload(manager,id,crypto.randomUUID(),'Замер.pdf','%PDF-1.7\nNEW'),['engineering-file-upload'],db,cfg),'замер');
  assert.equal((await send(`object-documents/${id}`,undefined,engineer)).latestSourceVersion,0);
  assert.equal((await send(`object-documents/${id}`,undefined,manager)).latestSourceVersion,2);
  assert.equal((await order()).readiness,0);
  await op('readiness',{value:100},production);
 }
 await stage('Готово к отгрузке',production);
 await completePack(db,id,owner,(await order()).revision,true);
 const card=async()=>(await send('accounting',undefined,chief)).objects.find((o:{id:string})=>o.id===id)!;
 if(company){
  const part={batchId:crypto.randomUUID(),quantity:1};
  assert.equal((await call(db,'shipment-release',await payload(part),engineer,cfg)).status,409);
  await op('payment',{amount:20000,requestId:crypto.randomUUID()},chief);
  await op('shipment-release',part,engineer);await op('shipment-release',part,engineer);
  assert.equal((await card()).closed,false);
  assert.equal((await card()).status,'Частичная отгрузка');
  assert.equal((await order()).batches.length,1);
  assert.equal((await call(db,'details',await payload({quantity:5}),manager,cfg)).status,409);
  assert.equal((await handleWork(sourceUpload(manager,id),['engineering-file-upload'],db,cfg)).status,409);
  assert.equal((await call(db,'accounting-writeoff',await payload({fingerprint:(await card()).fingerprint}),chief,cfg)).status,409);
  assert.equal((await call(db,'shipment-release',await payload({batchId:crypto.randomUUID(),quantity:3}),engineer,cfg)).status,400);
  await op('shipment-release',{batchId:crypto.randomUUID(),quantity:2},engineer);
 }else await op('shipment-release',{},engineer);
 const jobs=(await send('logistics',undefined,dispatcher)).deliveries;assert.equal(jobs.length,company?2:1);
 const driver={id:crypto.randomUUID(),revision:0,kind:'driver',name:'Тестовый водитель',region:'',city:'',contact:'',phone:'+79000000000',email:'',website:'',assortment:'',note:'',legalForm:'ИП',telegramActorId:''};
 await send('directory-save',driver,owner);
 for(const job of jobs){
  const trip=crypto.randomUUID();
  await send('logistics-save',{id:trip,action:'create',kind:'site',orderId:id,batchId:job.batchId,releaseDispatch:true,driverId:driver.id,pickup:'Цех',deadline:'2030-03-20'},dispatcher);
  await send('logistics-save',{id:trip,action:'status',revision:1,status:'in_transit'},dispatcher);
  await send('logistics-save',{id:trip,action:'status',revision:2,status:'delivered'},dispatcher);
 }
 await stage('Доставка',manager);
 if(install){
  const profile=installerInput();await send('installer-save',profile,owner);
  const visit=visitInput(profile.id,id);await send('visit-save',visit,engineer);await send('visit-confirm',{id:visit.id,revision:1},installer);
  await stage('Монтаж',installer);await op('task',{text:'Монтаж выполнен'},installer);await stage('Приёмка',installer);
  const upload=accountingFileRequest(installer,'installation_act',visit.id,'Акт.pdf');
  await ok(await handleWork(new Request('https://crm.test/api/work/installation-report-upload?category=installation_act',{method:'POST',headers:upload.headers,body:await upload.arrayBuffer()}),['installation-report-upload'],db,cfg),'акт монтажа');
 }else await op('acceptance',{text:'Объект принят заказчиком'},owner);
 const current=await card();await op('accounting-writeoff',{fingerprint:current.fingerprint},chief);
 const act={...accountingDoc('act'),amount:100000,orderId:id};await send('accounting-record-save',act,chief);
 await send('accounting-record-status',{id:act.id,revision:1,status:'signed'},chief);
 await ok(await handleWork(accountingFileRequest(chief,'act',act.id,'Подписанный акт.pdf'),['accounting-file-upload'],db,cfg),'act');
 await stage('Завершено',manager);assert.equal((await card()).closed,true);
 }finally{db.sqlite.close()}
});

test('Concurrent startup checks retain each employee identity across reloads',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001');
  for(const [id,role] of [['10002','manager'],['10004','engineer'],['10005','deputy'],['10006','deputy']]){
   await login(db,id);await approve(db,owner,id,role);
   const token=await login(db,id);
   for(let pass=0;pass<2;pass++){
    const [status,me]=await Promise.all(['status','me'].map(path=>call(db,path,undefined,token)));
    assert.deepEqual(await status.json(),{configured:true,preview:false});
    const identity=await me.json() as {member:{role:string;id:string};isOwner:boolean};
    assert.equal(identity.member.id,'tg-'+id);assert.equal(identity.member.role,role);assert.equal(identity.isOwner,false);
    const overview=await call(db,'overview',undefined,token);
    assert.equal(overview.status,200);assert.equal((await overview.json() as {actor:{id:string}}).actor.id,'tg-'+id);
   }
  }
 }finally{db.sqlite.close()}
});

test('Health monitor checks employee dashboards without issuing sessions, records only self and alerts only the owner',async()=>{
 const db=database();
 try{
  const {monitor,healthPanel}=await import('../lib/work-health.ts');
  const {checkWorkspaces}=await import('../lib/work-api.ts');
  const owner=await login(db,'10001'),manager=await login(db,'10002');
  await approve(db,owner,'10002','manager');
  for(const [id,role] of [['10004','engineer'],['10005','deputy'],['10006','deputy']]){
   await login(db,id);await approve(db,owner,id,role);
  }
  await login(db,'10007');
  const sent:{text:string;chat_id:number}[]=[];
  const runtime={...notificationRuntime(body=>{sent.push(body);return Response.json({ok:true,result:{message_id:1}})}),ownerId:'10001'};
  const cfg=await connectNotifications(db,owner,runtime);
  await call(db,'overview',undefined,owner,cfg);
  assert.equal((await call(db,'workspace-loaded',{memberId:'tg-10001'},manager,cfg)).status,409);
  assert.equal((await call(db,'workspace-loaded',{memberId:'tg-10002'},manager,cfg)).status,200);
  assert.equal((await call(db,'system-control',undefined,manager,cfg)).status,403);
  const now=Date.now();
  db.sqlite.exec('CREATE TABLE work_inbox_clock_runs(started INTEGER PRIMARY KEY,finished INTEGER,routed INTEGER,notices INTEGER);INSERT INTO work_inbox_clock_runs VALUES(1,2,0,1),(3,4,0,1)');
  await (await import('../lib/notifications.ts')).scheduledNotifications(db,runtime);
  const snapshot=()=>db.sqlite.prepare('SELECT count(*) AS n FROM work_sessions').get()!;
  const before=snapshot();
  const tick=(i:number)=>monitor(db,runtime,'99999',()=>checkWorkspaces(db),now+i*300000);
  await tick(0);
  const report=await healthPanel(db);
  assert.deepEqual(report.issues,[]);
  assert.equal(report.staff.length,5);
  assert.ok(report.staff.every(s=>s.ok));
  assert.equal(report.staff.filter(s=>s.loaded).length,1);
  assert.equal(report.staff.find(s=>s.loaded)?.role,'Менеджер');
  assert.deepEqual(snapshot(),before);
  assert.equal(sent.length,0);
  db.sqlite.exec("UPDATE work_scheduler_status SET result='error'");
  await tick(1);await tick(2);
  assert.equal(sent.length,1);assert.equal(sent[0].chat_id,10001);
  assert.match(sent[0].text,/Планировщик/);
  db.sqlite.exec("UPDATE work_scheduler_status SET result='ready'");
  await tick(3);await tick(4);
  assert.equal(sent.length,2);assert.match(sent[1].text,/Восстановление/);
  db.sqlite.exec('UPDATE work_inbox_clock_runs SET routed=-1 WHERE started=3');
  await tick(5);assert.equal(sent.length,2);
  db.sqlite.exec('UPDATE work_inbox_clock_runs SET routed=-1');
  await tick(6);assert.equal(sent.length,3);
  await monitor(db,{...runtime,ownerId:'10002'},'99999',async()=>[],now+7*300000);
  assert.equal(sent.length,3);assert.equal((await healthPanel(db)).delivery,'failed');
  await tick(8);assert.equal(sent.length,3);
  await monitor(db,runtime,'99999',async()=>{throw Error('private payload')},now+9*300000);
  assert.equal(sent.length,4);assert.doesNotMatch(sent[3].text,/private payload/);
 }finally{db.sqlite.close()}
});

test('Login status provides only phone availability to a guest and keeps the old status contract',async()=>{
 const db=database();
 try{
  const status=(token='')=>handleWork(req('status?login=1',undefined,token),['status'],db,config);
  const owner=await login(db,'10001');
  await call(db,'sms-status');
  assert.deepEqual(await (await status()).json(),{configured:true,preview:false,phoneReady:false});
  db.sqlite.prepare("INSERT INTO work_sms_settings VALUES('smsru','opaque','test')").run();
  assert.deepEqual(await (await status()).json(),{configured:true,preview:false,phoneReady:true});
  assert.deepEqual(await (await status(owner)).json(),{configured:true,preview:false});
  assert.deepEqual(await (await call(db,'status')).json(),{configured:true,preview:false});
 }finally{db.sqlite.close()}
});

test('Sales startup uses stored data before Telegram, then refreshes only authorized inquiries',async t=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),manager=await login(db,'10002'),engineer=await login(db,'10003');
  await approve(db,owner,'10002','manager');await approve(db,owner,'10003','engineer');
  const lead={id:crypto.randomUUID(),receipt:'С-ACCE2026',name:'Клиент',text:'Запрос',at:new Date().toISOString(),username:'',files:0};
  const bridge=t.mock.method(globalThis,'fetch',async()=>Response.json({leads:[lead]}));
  const read=(session:string,query:string)=>handleWork(req('overview?'+query,undefined,session),['overview'],db,{...config,salesBridgeKey:'test'});
  for(const token of [owner,manager]){
   const result=await read(token,'startup=1');
   assert.equal(result.status,200);
   const first=await result.json() as {syncSales:boolean;salesVersion:number;inquiries:unknown[]};
   assert.equal(first.syncSales,true);assert.ok(first.salesVersion>0);assert.deepEqual(first.inquiries,[]);
  }
  assert.equal((await read('','updates=1')).status,401);
  assert.equal((await read(engineer,'updates=1')).status,403);
  assert.equal((await read(manager,'startup=1&updates=1')).status,403);
  assert.equal(bridge.mock.callCount(),0);
  for(const token of [manager,owner]){
   const delta=await (await read(token,'updates=1')).json() as {inquiries:{id:string}[]};
   assert.deepEqual(Object.keys(delta).sort(),['actor','inquiries','salesVersion']);
   assert.deepEqual(delta.inquiries.map(i=>i.id),[lead.id]);
  }
  assert.equal(bridge.mock.callCount(),2);
  const next=await (await read(manager,'startup=1')).json() as {inquiries:{id:string}[]};
  assert.deepEqual(next.inquiries.map(i=>i.id),[lead.id]);
  assert.equal(bridge.mock.callCount(),2);
 }finally{db.sqlite.close()}
});

test('Deal creation survives a lost acknowledgement and rejects a changed retry',async()=>{
 const db=database();try{
  const owner=await login(db,'10001');
  const payload={...object,requestId:crypto.randomUUID()};
  const result=await call(db,'create',payload,owner);
  assert.equal(result.status,200);
  const first=await result.json() as {id:string};
  const retry=await call(db,'create',{requestId:payload.requestId,...object},owner);
  assert.equal(retry.status,200);
  assert.deepEqual(await retry.json(),first);
  assert.equal((await call(db,'create',{...payload,title:'Changed'},owner)).status,409);
  assert.equal((await call(db,'create',{...payload,requestId:'invalid'},owner)).status,400);
  const overview=await (await call(db,'overview',undefined,owner)).json() as {orders:{id:string}[];tasks:{orderId:string}[]};
  assert.equal(overview.orders.length,1);
  assert.equal(overview.tasks.filter(t=>t.orderId===first.id).length,1);
  assert.ok(!JSON.stringify(overview).includes(payload.requestId));
 }finally{db.sqlite.close()}
});

test('Encrypted daily snapshot restores SQL, runtime tables and mail into a fresh directory without access to the source',async()=>{
 const {backupTick,backupPanel}=await import('../lib/backup-clock.ts');
 const {restoreEncrypted}=await import('../scripts/restore-encrypted.mjs');
 const {mkdtemp,mkdir,writeFile,readFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const root=await mkdtemp(join(tmpdir(),'p1-restore-test-'));
 const db=database(),now=Date.now(),bucket=fakeBucket();
 try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');
  await approve(db,owner,'10002');
  await call(db,'create',object,owner);
  db.sqlite.exec(readFileSync(new URL('../scripts/recovery-schema.sql',import.meta.url),'utf8'));
  db.sqlite.exec("INSERT INTO work_procurement_buyers VALUES('demo',1,'{}'); INSERT INTO work_phone_accounts VALUES('test','10002')");
  const row=db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!;
  const payload=JSON.parse(String(row.payload));
  payload.inquiries=[{history:[{id:'mail-one',mail:{names:[]}},{id:'social-one',social:{names:['x']}}]}];
  db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify(payload));
  for(const name of ['sales-mail/mail-one','sales-social/social-one'])await bucket.put(name,new TextEncoder().encode('fixture-'+name));
  assert.equal(await backupTick(db,bucket,notificationKey,now),true);
  const latest=(await backupPanel(db)).latest!;
  assert.equal(latest.state,'ready');assert.equal(latest.copied,2);
  const cfg={...config,installerFiles:{bucket,encryptionKey:notificationKey},notifications:{encryptionKey:notificationKey,runnerKey:'test'}};
  assert.equal((await call(db,'saved-archive',undefined,manager,cfg)).status,403);
  assert.equal((await viewCall(db,owner,'engineer','saved-archive')).status,403);
  const request=new Request('https://crm.test/api/work/saved-archive?started='+now,{headers:{authorization:'Bearer '+owner,origin:'https://crm.test'}});
  const response=await handleWork(request,['saved-archive'],db,cfg);
  assert.equal(response.status,200);
  assert.doesNotMatch(await response.text(),/work_sessions|work_replays|work_call_challenges|work_browser_codes|work_notification_config/);
  const directory=join(root,String(now)),target=join(root,'restored');
  await mkdir(directory);
  for(const [name,bytes] of bucket.objects)if(name.startsWith('p1-recovery/')){
   assert.ok(!Buffer.from(bytes).includes('Test client'));
   await writeFile(join(directory,name.split('/').at(-1)!),bytes);
  }
  bucket.objects.clear();
  await assert.rejects(restoreEncrypted(directory,target,Buffer.alloc(32,4).toString('base64')));
  const restored=await restoreEncrypted(directory,target,notificationKey);
  assert.equal(restored.files,2);
  const local=new DatabaseSync(join(target,'crm.sqlite'),{readOnly:true});
  try{
   assert.equal(local.prepare('PRAGMA integrity_check').get()!.integrity_check,'ok');
   assert.equal(local.prepare('SELECT COUNT(*) n FROM work_sessions').get()!.n,0);
   assert.equal(local.prepare('SELECT COUNT(*) n FROM work_phone_accounts').get()!.n,1);
   assert.equal(local.prepare('SELECT COUNT(*) n FROM work_procurement_buyers').get()!.n,1);
   assert.deepEqual(JSON.parse(String(local.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!.payload)),payload);
   assert.equal(await readFile(join(target,'bucket/sales-mail/mail-one'),'utf8'),'fixture-sales-mail/mail-one');
  }finally{local.close()}
  await assert.rejects(restoreEncrypted(directory,target,notificationKey),/must not exist/);
  await writeFile(join(directory,'file-0'),'corrupted');
  await assert.rejects(restoreEncrypted(directory,join(root,'bad'),notificationKey));
 }finally{db.sqlite.close();await rm(root,{recursive:true,force:true})}
});

test('Backups retry missing originals, resume after a batch, reject corruption and retain seven verified copies',async()=>{
 const {backupTick,backupPanel,savedArchive}=await import('../lib/backup-clock.ts');
 const db=database(),bucket=fakeBucket(),now=Date.now();
 try{
  const owner=await login(db,'10001');
  await call(db,'create',object,owner);
  const history=Array.from({length:33},(_,i)=>({mail:{names:[]},id:String(i)}));
  db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify({inquiries:[{history}]}));
  assert.equal(await backupTick(db,bucket,notificationKey,now),false);
  assert.equal((await backupPanel(db)).latest!.state,'failed');
  for(const item of history)await bucket.put('sales-mail/'+item.id,new Uint8Array([1,2,3]));
  await backupTick(db,bucket,notificationKey,now+300000);
  assert.equal((await backupPanel(db)).latest!.copied,32);
  await backupTick(db,bucket,notificationKey,now+600000);
  assert.equal((await backupPanel(db)).latest!.state,'ready');
  const path='p1-recovery/v1/'+now+'/database';
  bucket.objects.get(path)![14]^=1;
  await assert.rejects(savedArchive(db,bucket,notificationKey,now));
  db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify({orders:[]}));
  bucket.list=async options=>({objects:[...bucket.objects.keys()].filter(k=>k.startsWith(options?.prefix??'')).map(key=>({key} as R2Object)),truncated:false,delimitedPrefixes:[]});
  bucket.delete=async keys=>{for(const k of [keys].flat())bucket.objects.delete(k)};
  for(let i=1;i<=7;i++)await backupTick(db,bucket,notificationKey,now+i*86400000);
  await backupTick(db,bucket,notificationKey,now+7*86400000+300000);
  assert.equal((await backupPanel(db)).copies.length,7);
  assert.equal(bucket.objects.has(path),false);
  assert.ok(bucket.objects.has('sales-mail/0'));
 }finally{db.sqlite.close()}
});
test('Owner history records grants and revocations without storing credentials or duplicating rejected actions',async()=>{
 const db=database();try{
  const owner=await login(db,'10001'),manager=await login(db,'10002');
  await approve(db,owner,'10002');
  assert.equal((await call(db,'storage-status',undefined,manager)).status,403);
  assert.equal((await call(db,'revoke',{telegramId:'10001'},owner)).status,400);
  assert.equal((await call(db,'revoke',{telegramId:'10002'},owner)).status,200);
  const changes=(await (await call(db,'storage-status',undefined,owner)).json() as {changes:{detail:string}[]}).changes;
  assert.equal(changes.length,2);
  assert.equal(changes[0].detail,'Доступ отозван');
  assert.ok(!JSON.stringify(changes).includes(manager));
  assert.notEqual((await call(db,'overview',undefined,manager)).status,200);
 }finally{db.sqlite.close()}
});

test('229 verifies 430 archived files without originals, detects corruption and resumes before isolated restore',async()=>{
 const {backupTick,backupPanel,savedArchive}=await import('../lib/backup-clock.ts');
 const {restoreEncrypted}=await import('../scripts/restore-encrypted.mjs');
 const {mkdtemp,mkdir,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const root=await mkdtemp(join(tmpdir(),'p1-audit-'));
 const db=database(),bucket=fakeBucket(),now=Date.now();
 try{
  const owner=await login(db,'10001');
  await call(db,'create',object,owner);
  const history=Array.from({length:430},(_,i)=>({mail:{names:[]},id:String(i)}));
  db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify({inquiries:[{history}]}));
  for(const item of history)await bucket.put('sales-mail/'+item.id,new TextEncoder().encode('test-'+item.id));
  let n=0;
  const tick=()=>backupTick(db,bucket,notificationKey,now+300000*n++);
  for(let i=0;i<14;i++)assert.equal(await tick(),true);
  const copy=async()=> (await backupPanel(db)).copies[0];
  assert.equal((await copy()).files,430);
  for(const item of history)bucket.objects.delete('sales-mail/'+item.id);
  assert.equal(await tick(),true);
  assert.equal((await copy()).audit?.verified,32);
  const damaged=bucket.objects.get('p1-recovery/v1/'+now+'/file-36')!;
  damaged[14]^=1;
  assert.equal(await tick(),false);
  assert.equal((await copy()).audit?.failed,1);
  await assert.rejects(savedArchive(db,bucket,notificationKey,now),/verification failed/);
  damaged[14]^=1;
  for(let i=0;i<13;i++)assert.equal(await tick(),true);
  assert.equal((await copy()).audit?.verified,430);
  assert.ok((await copy()).audit!.finished>now);
  const directory=join(root,String(now));
  await mkdir(directory);
  for(const [name,bytes] of bucket.objects)if(name.startsWith('p1-recovery/'))await writeFile(join(directory,name.split('/').at(-1)!),bytes);
  const result=await restoreEncrypted(directory,join(root,'isolated'),notificationKey);
  assert.deepEqual(result,{files:430,rows:(await copy()).records});
 }finally{db.sqlite.close();await rm(root,{recursive:true,force:true})}
});

test('230 owner center restricts access and returns only summary data',async()=>{
 const db=database();
 try{
 const owner=await login(db,'10001'),manager=await login(db,'10002');
 await approve(db,owner,'10002');
 assert.equal((await call(db,'director-center',undefined,manager)).status,403);
 assert.equal((await call(db,'director-center')).status,401);
 const r=await call(db,'director-center',undefined,owner);
 assert.equal(r.status,200,await r.clone().text());
 const data=await r.json() as {present:number;contracts:number;leads:number;risks:string[]};
 assert.equal(data.present,0);assert.equal(data.contracts,0);assert.equal(data.leads,0);
 assert.ok(data.risks.length);assert.ok(!('staff' in data));
 }finally{db.sqlite.close()}
});

test('230 margin, open shifts and balances do not conflate missing costs or overpayments',async()=>{
 const {directorFigures}=await import('../lib/director-center.ts');
 const {seed}=await import('../lib/model.ts');
 const a=seed().orders[0];
 const shift={employeeId:'a',day:'2026-12-17',status:'working' as const,start:'09:00',end:'',nextDay:false,minutes:null,breakMinutes:0,revision:1,updatedAt:'',updatedBy:''};
 const result=directorFigures([{...a,contract:100,paid:150,cost:120,executionStage:'Производство',salesStage:'Выиграна'},{...a,id:'b',contract:80,paid:20,cost:0,executionStage:'Завершено'}],
 [shift,{...shift,employeeId:'b',planned:true},{...shift,employeeId:'c',end:'10:00'}],new Date('2026-12-17T08:00:00Z'));
 assert.equal(result.present,1);assert.equal(result.balance,60);assert.equal(result.production,1);
 assert.equal(directorFigures([{...a,contract:100,cost:0}],[],new Date(),new Map([[a.id,75]])).projects[0].margin,25);
 assert.equal(result.projects[0].margin,-20);assert.equal(result.projects[1].profit,null);
});

test('Speed reports are owner only, reject identifiers and keep only daily totals',async()=>{
 const db=database();
 try{
  const owner=await login(db,'10001'),staff=await login(db,'10002');
  await approve(db,owner,'10002');
  const sample={key:'file',ms:4500,ok:true};
  assert.equal((await call(db,'speed',{samples:[sample]})).status,401);
  assert.equal((await call(db,'speed',undefined,staff)).status,403);
  for(const invalid of [{...sample,url:'/private'},{...sample,key:'user'},{...sample,ms:-4},{...sample,ok:'yes'}]){
   assert.equal((await call(db,'speed',{samples:[invalid]},staff)).status,400);
  }
  const accepted=await call(db,'speed',{samples:[sample,{...sample,ok:false}]},staff);
  assert.equal(accepted.status,200,await accepted.clone().text());
  const r=await call(db,'speed',undefined,owner);
  const report=await r.json() as import('../lib/speed-shared.ts').SpeedReport;
  assert.deepEqual(report.rows,[{key:'file',errors:1,average:4500,slow:1,count:2,change:null,previous:null}]);
 }finally{db.sqlite.close()}
});
test('Speed comparisons require 10 successes per build, exclude failures and expire after 30 days',async()=>{
 const {measure,speedReport}=await import('../lib/speed.ts');
 const {classify}=await import('../lib/speed-shared.ts');
 assert.equal(classify('accounting-file/private',undefined),'file');
 assert.equal(classify('speed',{}),null);
 assert.equal(classify('engineering-file-upload',{}),'upload');
 const db=database(),now=Date.now();
 try{
  const add=(count:number,ms:number,release:number)=>measure(db,{samples:Array.from({length:count},()=>({key:'launch',ms,ok:true}))},now,release);
  await add(10,1000,1);await add(9,1200,2);
  assert.equal((await speedReport(db,now,2)).rows[0].change,null);
  await add(1,1200,2);
  assert.equal((await speedReport(db,now,2)).rows[0].change,20);
  assert.deepEqual((await speedReport(db,now+30*86400000,2)).rows,[]);
 }finally{db.sqlite.close()}
});
test('Speed instrumentation preserves the file response and propagates the original error',async()=>{
 const {timedRequest}=await import('../lib/speed-shared.ts');
 const events:boolean[]=[];
 const report=(_:string,ms:number,ok:boolean)=>{assert.ok(ms>=0);events.push(ok)};
 const file=new Blob(['ok']);
 assert.equal(await timedRequest('file',async()=>file,report),file);
 const reason=new Error('unavailable');
 await assert.rejects(timedRequest('upload',async()=>{throw reason},report),e=>e===reason);
 assert.deepEqual(events,[true,false]);
});

test('232 build check is public, noncacheable and contains only a release marker',async()=>{
 const db=database();
 try{
  const r=await call(db,'app-build');
  assert.equal(r.status,200);assert.match(r.headers.get('cache-control')??'',/no-store/);
  assert.deepEqual(await r.json(),{build:1});
  const owner=await login(db,'10001');
  for(const route of ['overview','director-center','me']){
   const read=await call(db,route,undefined,owner);
   assert.equal(read.status,200);assert.match(read.headers.get('cache-control')??'',/no-store/);
  }
  db.sqlite.exec("UPDATE work_members SET status='revoked'");
  assert.equal((await call(db,'me',undefined,owner)).status,403);
  db.sqlite.exec('DELETE FROM work_sessions');
  assert.equal((await call(db,'me',undefined,owner)).status,401);
 }finally{db.sqlite.close()}
});

test('233 load: isolated manager dashboards, independent writes and stale edits',async t=>{
 const db=database(async sql=>{if(sql.startsWith("SELECT payload,version FROM work_records"))await new Promise<void>(resolve=>setImmediate(resolve))});
 t.after(()=>db.sqlite.close());
 const owner=await login(db,'10001');
 const users:{token:string;id:string}[]=[];
 for(let i=0;i<100;i++){
  const account=String(30000+i),token=await login(db,account);
  await approve(db,owner,account);
  const response=await call(db,'create',{...object,title:'Load '+i},token);
  assert.equal(response.status,200,await response.clone().text());
  const {id}=await response.json() as {id:string};
  users.push({token,id});
 }
 assert.equal(new Set(users.map(u=>u.token)).size,100);
 assert.equal(new Set(users.map(u=>u.id)).size,100);
 const snapshot=()=>JSON.parse(String(db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!.payload)) as {
  orders:{id:string;revision:number}[];audit:{orderId:string;action:string;result:string}[]
 };
 const failures:number[]=[];
 for(const n of [10,25,50,100]){
  const current=users.slice(0,n);
  const revisions=new Map(snapshot().orders.map(o=>[o.id,o.revision]));
  for(const mode of ['startup','note']){
   const start=performance.now();
   const out=await Promise.all(current.map(async({token,id})=>{
    const response=mode==='startup'
     ?await handleWork(req('overview?startup=1',undefined,token),['overview'],db,config)
     :await call(db,'note',{orderId:id,text:'Load '+n+' '+id,revision:revisions.get(id)},token);
    const data=await response.json() as {orders:{id:string}[]};
    const elapsed=performance.now()-start;
    if(mode==='startup'){
     assert.equal(response.status,200);
     assert.deepEqual(data.orders.map(o=>o.id),[id]);
    }
    return {elapsed,status:response.status,id};
   }));
   const times=out.map(r=>r.elapsed).sort((a,b)=>a-b);
   const errors=out.filter(r=>r.status!==200);
   t.diagnostic(JSON.stringify({n,mode,p50:Math.ceil(times[Math.ceil(n*.5)-1]),p95:Math.ceil(times[Math.ceil(n*.95)-1]),errors:errors.length,conflicts:errors.filter(r=>r.status===409).length}));
   failures.push(errors.length);
   if(mode==='note'){
    const after=snapshot();
    assert.equal(after.orders.length,100);
    for(const {status,id} of out){
     const count=Number(status===200);
     assert.equal(after.orders.find(o=>o.id===id)!.revision,revisions.get(id)!+count);
     assert.equal(after.audit.filter(a=>a.orderId===id&&a.action==='note'&&a.result==='Load '+n+' '+id).length,count);
    }
   }
  }
 }
 const {id,token}=users[0],revision=snapshot().orders.find(o=>o.id===id)!.revision;
 const race=await Promise.all([token,owner].map((session,i)=>call(db,'note',{orderId:id,text:'Race '+i,revision},session)));
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
 assert.equal(snapshot().audit.filter(a=>a.orderId===id&&a.result.startsWith('Race ')).length,1);
 assert.equal(failures.reduce((a,b)=>a+b,0),0);
});

test('233 note conflict rechecks assignment and preserves the newest 1000 audit entries',async t=>{
 let change:'other'|'assignment'|undefined;
 const db=database(async sql=>{
  if(!change||!sql.startsWith('SELECT payload,version FROM work_records'))return;
  const patch=change==='assignment'?"json_set(payload,'$.orders[0].managerId','tg-10001')":"json_set(payload,'$.other',42)";
  db.sqlite.prepare("UPDATE work_records SET version=version+1,payload="+patch+" WHERE id='p1'").run();
 });
 t.after(()=>db.sqlite.close());
 const owner=await login(db,'10001'),token=await login(db,'30001');
 await approve(db,owner,'30001');
 const {id}=await (await call(db,'create',object,token)).json() as {id:string};
 const read=()=>JSON.parse(String(db.sqlite.prepare("SELECT payload FROM work_records WHERE id='p1'").get()!.payload));
 const initial=read();
 initial.audit=Array.from({length:1000},(_,i)=>({...initial.audit[0],id:String(i)}));
 db.sqlite.prepare("UPDATE work_records SET payload=? WHERE id='p1'").run(JSON.stringify(initial));
 change='other';
 assert.equal((await call(db,'note',{orderId:id,revision:1,text:'Accepted'},token)).status,200);
 const saved=read();
 assert.equal(saved.other,42);
 assert.equal(saved.audit.length,1000);
 assert.equal(saved.audit[0].id,'1');
 assert.equal(saved.audit.at(-1).result,'Accepted');
 change='assignment';
 assert.equal((await call(db,'note',{orderId:id,revision:2,text:'Rejected'},token)).status,409);
 assert.equal(read().orders[0].managerId,'tg-10001');
 assert.deepEqual(read().audit,saved.audit);
});

import {firstSection} from '../lib/work-home.ts';
import {roles as allRoles,type Role} from '../lib/model.ts';

test('234 role acceptance: active workspaces, phone links, protected sections and withdrawal',async t=>{
 const db=database();
 t.after(()=>db.sqlite.close());
 const {owner,chief,deputy,manager}=await accountingSetup(db);
 const sessions:[Role,string][]=[['director',owner],['manager',manager],['accountant',chief],['accountant',deputy]];
 for(const [i,role] of (['logistician','deputy','lawyer','marketing','engineer','production','installer','customer','partner'] as const).entries()){
  const id=String(40000+i),token=await login(db,id);
  await approve(db,owner,id,role);
  sessions.push([role,token]);
 }
 assert.deepEqual(new Set(sessions.map(([role])=>role)),new Set(Object.keys(allRoles)));
 const home:Record<Role,string>={director:'director-center',manager:'overview?startup=1',accountant:'accounting',deputy:'overview',lawyer:'legal',logistician:'logistics',marketing:'departments?department=marketing',engineer:'engineering',production:'workshop',installer:'installation-work',customer:'marketplace',partner:'marketplace'};
 for(const [role,token] of sessions){
  const get=(path:string)=>handleWork(req(path,undefined,token),[path.split('?')[0]],db,config);
  const me=await (await get('me')).json() as {member:{role:string;status:string}};
  assert.equal(me.member.role,role);
  assert.equal(me.member.status,'active');
  for(const path of ['overview','calendar',home[role]])assert.equal((await get(path)).status,200,role+' '+path);
  const ownerOnly=role==='director';
  for(const path of ['team','director-center'])assert.equal((await get(path)).status,ownerOnly?200:403,role+' '+path);
  assert.equal((await get('accounting')).status,['accountant','director','deputy'].includes(role)?200:403,role);
  const allowed=!['engineer','customer','logistician'].includes(role);
  assert.equal((await get('billing')).status,allowed?200:403,role);
  assert.equal(firstSection(role,'billing',ownerOnly,false),allowed?'Счета и реквизиты':firstSection(role,null,ownerOnly,false));
 }
 assert.equal((await call(db,'revoke',{telegramId:'40000'},owner)).status,200);
 assert.ok([401,403].includes((await call(db,'logistics',undefined,sessions[4][1])).status));
});

test('234 inquiry to accounting: retry after interrupted response keeps one order and one linked document',async t=>{
 const db=database();
 t.after(()=>db.sqlite.close());
 const {manager,chief,deputy}=await accountingSetup(db);
 const input=inquiryInput();
 assert.equal((await call(db,'inquiry-create',input,manager)).status,200);
 const body={id:input.id,revision:1,title:object.title,address:object.address,system:object.system,quantity:2,area:24,due:'2030-03-20'};
 const convert=async()=>{
  const res=await call(db,'inquiry-convert',body,manager);
  assert.equal(res.status,200,await res.clone().text());
  return (await res.json() as {id:string}).id;
 };
 const orderId=await convert();
 assert.equal(await convert(),orderId);
 const doc={...accountingDoc(),orderId};
 const saved=await call(db,'accounting-record-save',doc,chief);
 assert.equal(saved.status,200,await saved.clone().text());
 assert.equal((await call(db,'accounting-record-save',doc,manager)).status,403);
 const ledger=await (await call(db,'accounting',undefined,deputy)).json() as AccountingData;
 assert.equal(ledger.records.filter(r=>r.orderId===orderId&&r.id===doc.id).length,1);
 const sales=await (await call(db,'overview',undefined,manager)).json() as SalesView;
 assert.equal(sales.orders.length,1);
 assert.equal(sales.orders[0].id,orderId);
});

test('235 owner sees separate launch widths and only confirmed Telegram sends, with no new messages',async t=>{
 const db=database();
 t.after(()=>db.sqlite.close());
 const {healthPanel}=await import('../lib/work-health.ts');
 const owner=await login(db,'10001'),manager=await login(db,'10002');
 await approve(db,owner,'10002');
 const launch=(screen?:string,memberId='tg-10002')=>call(db,'workspace-loaded',{memberId,screen},manager);
 assert.equal((await launch('wide','tg-10001')).status,409);
 assert.equal((await launch('arbitrary')).status,400);
 assert.equal((await launch()).status,200);
 const staff=async()=> (await healthPanel(db)).staff.find(p=>p.role==='Менеджер')!;
 assert.equal((await staff()).wide,null);
 for(const width of ['narrow','wide','narrow'])assert.equal((await launch(width)).status,200);
 const seen=await staff();
 assert.ok(seen.wide&&seen.narrow);
 assert.equal(seen.accepted,null);
 const insert=db.sqlite.prepare("INSERT INTO work_notification_outbox(id,kind,entity_id,recipient_id,due,state,next_at,created_at,updated_at,message_id) VALUES(?,'test','test',?,0,?,0,0,?,?)");
 insert.run('a','tg-10002','sent',100,1);
 insert.run('b','tg-10002','unknown',200,2);
 insert.run('c','tg-10002','sent',300,null);
 insert.run('d','tg-10001','sent',400,4);
 assert.equal((await staff()).accepted,100);
 assert.equal((await call(db,'system-control',undefined,manager)).status,403);
 await approve(db,owner,'10002','engineer');
 assert.equal((await launch('wide')).status,200);
 const changed=(await healthPanel(db)).staff.find(p=>p.role==='Инженер')!;
 assert.equal(changed.narrow,null);
 assert.ok(changed.wide);
 assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM work_notification_outbox').get()!.n,4);
});

test('236 Moscow deadlines, production and separate balances, no closed tasks or private fields',async()=>{
 const {directorActions}=await import('../lib/director-center.ts');
 const {seed}=await import('../lib/model.ts');
 const base={...seed().orders[0],contract:100,paid:30,executionStage:'Производство' as const,salesStage:'Выиграна' as const,due:'2026-12-16'};
 const now=new Date('2026-12-16T21:00:00Z');
 const task={orderId:base.id,title:'Замер',assigneeName:'А',due:'2026-12-16T20:59:59Z',status:'open'};
 const bill={number:'1',orderId:base.id,status:'approved',amount:15.15,due:base.due,description:'private'};
 const result=directorActions([base,{...base,id:'b',due:'2026-12-17',paid:120},{...base,id:'c',executionStage:'Завершено',paid:100},{...base,id:'d',salesStage:'Отказ',contract:0}],
 [task,{...task,status:'done'},{...task,due:now.toISOString()}],[bill,{...bill,status:'paid'},{...bill,due:'2026-12-17'},{...bill,status:'registered'}],now);
 assert.equal(result.delayed.length,1);
 assert.equal(result.delayed[0].days,1);
 assert.equal(result.delayed[0].stage,'Производство');
 assert.equal(result.outstanding.length,1);
 assert.equal(result.outstanding[0].amount,70);
 assert.equal(result.overdue.length,1);
 assert.equal(result.overdue[0].person,'А');
 assert.equal(result.payable.length,1);
 assert.equal(result.payable[0].amount,15.15);
 assert.ok(!('description' in result.payable[0]));
 assert.ok(!('address' in result.delayed[0]));
});

test('236 owner opens live action summary, deputy cannot read it',async t=>{
 const db=database();
 t.after(()=>db.sqlite.close());
 const owner=await login(db,'10001'),deputy=await login(db,'10002');
 await approve(db,owner,'10002','deputy');
 const created=await call(db,'create',{...object,due:'2020-01-01'},owner);
 const {id}=await created.json() as {id:string};
 executionFixture(db,id);
 const get=async()=> (await (await call(db,'director-center',undefined,owner)).json()) as {actions:{delayed:{id:string}[]}};
 assert.equal((await get()).actions.delayed[0].id,id);
 assert.equal((await call(db,'director-center',undefined,deputy)).status,403);
});

test('237 calendar reconciles partial payments, excludes late receipts and shows temporary shortfalls',async()=>{
 const {cashCalendar,saveCash}=await import('../lib/cash-calendar.ts');
 const now=new Date('2026-12-16T21:01:00Z'),day='2026-12-17';
 const orders=[{id:'a',title:'А',contract:1000,paid:100}];
 const bill={number:'1',status:'approved',counterparty:'Б',amount:150.55,due:'2026-12-16'};
 const bills=[bill,{...bill,status:'paid'},{...bill,due:'',amount:5},{...bill,due:'2026-12-24',amount:210}];
 const initial=cashCalendar(undefined,orders,bills,now);
 assert.equal(initial.opening,null);
 const plan=saveCash(undefined,orders,bills,{kind:'plan',revision:0,day,id:'a',paid:10000,contract:100000,parts:[{day:'2026-12-16',sum:20000},{day:'2026-12-23',sum:30000},{day:'2027-01-15',sum:40000}]},now);
 orders[0].paid=250;
 const result=cashCalendar(plan,orders,bills,now);
 assert.equal(result.lateIn,5000);
 assert.equal(result.lateOut,15055);
 assert.equal(result.undated,500);
 assert.equal(result.unplanned,0);
 assert.equal(result.horizons[0].income,30000);
 assert.equal(result.horizons[0].expense,15055);
 assert.equal(result.horizons[1].expense,36055);
 assert.equal(result.horizons[2].income,70000);
 const cash=saveCash(plan,orders,bills,{kind:'opening',day,revision:1,sum:10000,facts:result.facts},now);
 const forecast=cashCalendar(cash,orders,bills,now);
 assert.equal(forecast.horizons[2].gap,day);
 assert.equal(forecast.horizons[2].shortage,5055);
 assert.equal(forecast.horizons[2].balance,43945);
 assert.equal(cashCalendar(cash,orders,bills,new Date(+now+86400000)).opening,null);
 orders[0].paid=400;
 const changed=cashCalendar(cash,orders,bills,now);
 assert.equal(changed.opening,null);
 assert.equal(changed.horizons[0].income,20000);
 assert.equal(changed.lateIn,0);
});

test('237 owner plan persists, rejects stale, invalid and unauthorized writes without recording payment',async t=>{
 const db=database();
 t.after(()=>db.sqlite.close());
 const owner=await login(db,'10001'),manager=await login(db,'10002');
 await approve(db,owner,'10002');
 const {id}=await (await call(db,'create',object,owner)).json() as {id:string};
 assert.equal((await call(db,'commercial',{orderId:id,quote:100,contract:100,revision:1},owner)).status,200);
 const get=async()=>((await (await call(db,'director-center',undefined,owner)).json()) as {cash:import('../lib/cash-calendar.ts').CashCalendar}).cash;
 const data=await get(),day=data.today;
 const body={kind:'plan',revision:0,id,paid:0,contract:10000,day,parts:[{day,sum:10000}]};
 const save=(b:unknown,token=owner)=>call(db,'cash-calendar-save',b,token);
 assert.equal((await save(body,manager)).status,403);
 assert.equal((await save({...body,parts:[{day,sum:10001}]})).status,400);
 assert.equal((await save({...body,parts:[{day:'2026-02-30',sum:100}]})).status,400);
 assert.equal((await save(body)).status,200);
 assert.equal((await save(body)).status,409);
 assert.equal((await save({kind:'opening',revision:1,sum:0,day,facts:data.facts})).status,200);
 const saved=await get();
 assert.equal(saved.deals[0].paid,0);
 assert.equal(saved.horizons[0].balance,10000);
 assert.equal((await save({...body,revision:2,parts:[]})).status,200);
 assert.equal((await get()).unplanned,10000);
});

test('238 owner saves costs once, net loss includes allocated taxes and never changes cash',async t=>{
 const db=database();
 t.after(()=>db.sqlite.close());
 const owner=await login(db,'10001'),manager=await login(db,'10002');
 await approve(db,owner,'10002');
 const {id}=await (await call(db,'create',object,owner)).json() as {id:string};
 assert.equal((await call(db,'commercial',{orderId:id,quote:100,contract:100,revision:1},owner)).status,200);
 const get=async()=> (await (await call(db,'director-center',undefined,owner)).json()) as {breakdown:import('../lib/object-costs.ts').CostRow[];projects:{id:string;profit:number}[];paid:number};
 const initial=await get();
 const amounts={metal:3000,glass:2000,hardware:500,paint:500,factory:1000,delivery:500,installation:1000,overhead:1000,vat:500,tax:101};
 const body={id,basis:initial.breakdown.find(r=>r.id===id)!.basis,revision:0,amounts,final:true};
 const save=(b:unknown,token=owner)=>call(db,'object-cost-save',b,token);
 assert.equal((await save(body,manager)).status,403);
 for(const metal of [-1,1.3,'20',null])assert.equal((await save({...body,amounts:{...amounts,metal}})).status,400);
 assert.equal((await save(body)).status,200);
 assert.equal((await save(body)).status,409);
 const saved=await get();
 assert.equal(saved.paid,initial.paid);
 assert.equal(saved.projects.find(r=>r.id===id)?.profit,-1.01);
 assert.equal(saved.breakdown.find(r=>r.id===id)?.result?.cost,9500);
 assert.equal((await save({...body,revision:1,final:false})).status,200);
 assert.equal((await get()).projects.find(r=>r.id===id)?.profit,null);
});
test('238 documents serve as reference only, changed sources invalidate confirmation',async()=>{
 const {objectCosts,saveSheet,calculate}=await import('../lib/object-costs.ts');
 const o={id:'a',title:'A',contract:100,cost:70};
 const amounts={metal:5000,glass:0,hardware:0,paint:0,factory:0,delivery:0,installation:0,overhead:500,vat:-200,tax:100};
 const row=objectCosts(o,{metal:5000});
 const body={basis:row.basis,revision:0,amounts,final:true};
 const sheet=saveSheet(row,body);
 assert.equal(objectCosts(o,{metal:5000},sheet).result?.net,4600);
 assert.equal(objectCosts(o,{metal:5200},sheet).status,'Нужна сверка');
 assert.equal(objectCosts({...o,contract:120},{metal:5000},sheet).status,'Нужна сверка');
 assert.equal(calculate(0,amounts).margin,null);
 assert.throws(()=>saveSheet(row,{...body,amounts:{...amounts,metal:100}}));
});
