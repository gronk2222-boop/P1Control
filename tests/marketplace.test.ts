import {testDatabase,type TestDB} from './test-db.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {seed,actorOf,getOrder,Denied} from '../lib/model.ts';
import {executeMarketplace,marketplaceOverview,hydrateDemoParticipants,type MarketplaceState} from '../lib/marketplace.ts';
import {handle} from '../lib/api.ts';

const creation={kind:'portal',region:'Московская область',quantity:2,area:24,due:'2026-11-15'};
function setup(){const state=seed() as MarketplaceState;return {state,actor:(id:string)=>actorOf(state,id)}}
test('Marketplace projections isolate authors and competing prices',()=>{
 const {state,actor}=setup();
 const author=marketplaceOverview(state,actor('customer-a'));assert.equal(author.requests.length,1);assert.equal(author.requests[0].responses.length,2);
 assert.equal(marketplaceOverview(state,actor('customer-b')).requests[0].id,'B-1002');
 assert.equal(marketplaceOverview(state,actor('manager-a')).requests[0].id,'B-1003');assert.equal(marketplaceOverview(state,actor('manager-b')).requests.length,0);
 const partner=marketplaceOverview(state,actor('partner-a'));assert.equal(partner.requests.length,3);assert.equal(partner.requests[0].responses.length,1);assert.equal(partner.requests[0].responses[0].amount,1150000);
 assert.doesNotMatch(JSON.stringify(partner),/1280000|partner-b|"cost"|"purchase"|"profit"|"client"|"address"/);
 for(const id of ['engineer','factory','installer','accountant'])assert.throws(()=>marketplaceOverview(state,actor(id)),Denied);
});
test('Authors cannot operate another author request; partners cannot choose or close',()=>{
 const {state,actor}=setup();
 for(const id of ['customer-b','manager-b','partner-a']){
  assert.throws(()=>executeMarketplace(state,actor(id),'market-select',{requestId:'B-1001',responseId:'R-1001',revision:1}),Denied);
  assert.throws(()=>executeMarketplace(state,actor(id),'market-withdraw',{requestId:'B-1001',revision:1}),Denied);
 }
 assert.equal(state.orders.length,6);
});
test('Create, respond, select and CRM handoff retain one object link without creating payment',()=>{
 const {state,actor}=setup();const created=executeMarketplace(state,actor('customer-a'),'market-create',creation);
 assert.equal(created.own,true);assert.equal(created.status,'open');
 const bid=executeMarketplace(state,actor('partner-a'),'market-respond',{requestId:created.id,amount:950000,days:14,revision:1});
 assert.equal(bid.responses.length,1);assert.equal(bid.revision,2);
 assert.throws(()=>executeMarketplace(state,actor('partner-a'),'market-respond',{requestId:created.id,amount:900000,days:10,revision:2}),Denied);
 assert.throws(()=>executeMarketplace(state,actor('customer-a'),'market-select',{requestId:created.id,responseId:'R-1001',revision:2}),Denied);
 const selected=executeMarketplace(state,actor('customer-a'),'market-select',{requestId:created.id,responseId:bid.responses[0].id,revision:2});
 assert.equal(selected.status,'selected');assert.equal(selected.crmTransferred,true);assert.equal(selected.crmOrderId,undefined);
 const director=marketplaceOverview(state,actor('head')).requests.find(x=>x.id===created.id)!;
 const order=state.orders.find(x=>x.id===director.crmOrderId)!;assert.equal(order.quote,950000);assert.equal(order.contract,0);assert.equal(order.paid,0);assert.equal(order.quantity,2);assert.equal(order.area,24);assert.equal(order.stage,'Новая заявка');assert.match(order.source,new RegExp(created.id));
 assert.equal(order.managerId,'manager-b');assert.equal(state.notices.at(-1)?.recipientId,'manager-b');assert.doesNotMatch(JSON.stringify(state.notices),/950000/);
 assert.throws(()=>getOrder(state,actor('partner-a'),order.id),Denied);assert.throws(()=>getOrder(state,actor('manager-a'),order.id),Denied);
 assert.throws(()=>executeMarketplace(state,actor('customer-a'),'market-select',{requestId:created.id,responseId:bid.responses[0].id,revision:3}),Denied);assert.equal(state.orders.length,7);
 assert.doesNotMatch(JSON.stringify(state.audit),/950000/);
});
test('Closed intake rejects new bids and selection; other bidders retain only their own result',()=>{
 const {state,actor}=setup();executeMarketplace(state,actor('customer-a'),'market-select',{requestId:'B-1001',responseId:'R-1001',revision:1});
 const winner=marketplaceOverview(state,actor('partner-a')).requests.find(x=>x.id==='B-1001')!;
 const other=marketplaceOverview(state,actor('partner-b')).requests.find(x=>x.id==='B-1001')!;
 assert.equal(winner.responses[0].status,'selected');assert.equal(other.responses[0].status,'declined');assert.equal(other.responses.length,1);assert.equal(other.crmOrderId,undefined);
 executeMarketplace(state,actor('customer-b'),'market-withdraw',{requestId:'B-1002',revision:1});
 assert.throws(()=>executeMarketplace(state,actor('partner-a'),'market-respond',{requestId:'B-1002',amount:100,days:1,revision:2}),Denied);
});
test('Forged ownership, malformed inputs, stale revisions and disabled participants fail',()=>{
 const {state,actor}=setup();
 assert.throws(()=>executeMarketplace(state,actor('customer-a'),'market-create',{...creation,creatorId:'head'}),Denied);
 assert.throws(()=>executeMarketplace(state,actor('partner-a'),'market-create',creation),Denied);
 for(const invalid of [{area:NaN},{area:-1},{quantity:1.5},{due:'2026-02-30'},{kind:'__proto__'},{region:'Private address'}])assert.throws(()=>executeMarketplace(state,actor('customer-a'),'market-create',{...creation,...invalid}),Denied);
 for(const invalid of [{amount:0},{amount:1.5},{days:0},{actorId:'partner-b'},{revision:0}])assert.throws(()=>executeMarketplace(state,actor('partner-a'),'market-respond',{requestId:'B-1002',amount:100,days:14,revision:1,...invalid}),Denied);
 state.actors.find(x=>x.id==='partner-a')!.active=false;
 assert.throws(()=>executeMarketplace(state,actor('head'),'market-select',{requestId:'B-1001',responseId:'R-1001',revision:1}),Denied);assert.equal(state.orders.length,6);
});
test('Existing demo is upgraded without re-enabling a disabled participant',()=>{
 const {state}=setup();state.actors=state.actors.filter(x=>x.role!=='customer'&&x.role!=='partner');hydrateDemoParticipants(state);assert.equal(state.actors.length,11);
 state.actors.find(x=>x.id==='partner-a')!.active=false;hydrateDemoParticipants(state);assert.equal(state.actors.length,11);assert.equal(state.actors.find(x=>x.id==='partner-a')!.active,false);
});

function database(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec('CREATE TABLE sandboxes(owner_id TEXT PRIMARY KEY,payload TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1); CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,owner_id TEXT NOT NULL,actor_id TEXT NOT NULL,expires INTEGER NOT NULL)');
 return testDatabase(sqlite);
}
function req(path:string,body?:unknown,cookie='',origin='https://crm.test'){return new Request('https://crm.test/api/crm/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});}
async function session(db:TestDB,actorId:string,owner='owner-a'){const response=await handle(req('session',{actorId}),['session'],owner,db);assert.equal(response.status,200);return response.headers.get('set-cookie')!.split(';')[0];}
test('HTTP marketplace persists handoff and isolates sandbox owners and role projections',async()=>{
 const db=database();try{
  const customer=await session(db,'customer-a');
  assert.equal((await handle(req('marketplace'),['marketplace'],null,db)).status,401);
  assert.equal((await handle(req('marketplace',undefined,customer),['marketplace'],'owner-b',db)).status,401);
  assert.equal((await handle(req('market-create',creation,customer,'https://evil.test'),['market-create'],'owner-a',db)).status,403);
  const selected=await handle(req('market-select',{requestId:'B-1001',responseId:'R-1001',revision:1},customer),['market-select'],'owner-a',db);assert.equal(selected.status,200);
  const head=await session(db,'head');const overview=await (await handle(req('overview',undefined,head),['overview'],'owner-a',db)).json() as ReturnType<typeof import("../lib/model.ts").overview>;assert.equal(overview.orders.length,7);
  const otherOwner=await session(db,'head','owner-b');const isolated=await (await handle(req('overview',undefined,otherOwner),['overview'],'owner-b',db)).json() as ReturnType<typeof import("../lib/model.ts").overview>;assert.equal(isolated.orders.length,6);
  const competitor=await session(db,'partner-b');const response=await handle(req('marketplace',undefined,competitor),['marketplace'],'owner-a',db);assert.equal(response.status,200);assert.doesNotMatch(await response.text(),/1150000|"crmOrderId"|"cost"|"profit"/);
  const engineer=await session(db,'engineer');assert.equal((await handle(req('marketplace',undefined,engineer),['marketplace'],'owner-a',db)).status,403);
 }finally{db.sqlite.close();}
});
test('Concurrent selection creates exactly one CRM card',async()=>{
 const db=database();try{
  const cookie=await session(db,'customer-a');const choose=(responseId:string)=>handle(req('market-select',{requestId:'B-1001',responseId,revision:1},cookie),['market-select'],'owner-a',db);
  const results=await Promise.all([choose('R-1001'),choose('R-1002')]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const stored=JSON.parse(db.sqlite.prepare('SELECT payload FROM sandboxes WHERE owner_id=?').get('owner-a')!.payload as string);assert.equal(stored.orders.length,7);assert.equal(stored.notices.length,1);assert.equal(stored.marketplace.responses.filter((x:{status:string})=>x.status==='selected').length,1);
 }finally{db.sqlite.close();}
});
