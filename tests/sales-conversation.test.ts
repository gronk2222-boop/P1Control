import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {testDatabase} from './test-db.ts';
import {handleWork,type WorkConfig} from '../lib/work-api.ts';
import {firstSection} from '../lib/work-home.ts';

test('sales link is available to commercial roles only',()=>{
 assert.equal(firstSection('director','sales',true,false),'Сделки');
 assert.equal(firstSection('manager','sales',false,false),'Сделки');
 assert.notEqual(firstSection('accountant','sales',false,false),'Сделки');
});

test('internal note stays in the client conversation after converting its lead to a deal',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 try{
  for(const name of ['0001_silent_maria_hill','0002_great_bullseye','0003_rich_kulan_gath','0004_short_magdalene','0005_useful_groot','0007_tidy_nextwave','0008_staff_role_requests'])sqlite.exec(readFileSync(new URL('../drizzle/'+name+'.sql',import.meta.url),'utf8'));
  const config:WorkConfig={ownerId:'10001',botId:'99999',preview:true,testAdminPassword:'test-only'};
  const db=testDatabase(sqlite); let cookie='';
  const origin='http://127.0.0.1:5180';
  async function call(route:string,body?:unknown){
   return handleWork(new Request(origin+'/api/work/'+route,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),route.split('/'),db,config);
  }
  async function ok(route:string,body?:unknown){
   const response=await call(route,body);assert.equal(response.status,200,await response.clone().text());return response.json() as Promise<any>;
  }
  const login=await call('password-auth',{login:'admin',password:'test-only'});assert.equal(login.status,200);cookie=login.headers.get('set-cookie')!.split(';')[0];
  const id=crypto.randomUUID();
  await ok('inquiry-create',{id,client:'DEMO',phone:'+12025550100',source:'DEMO',subject:'Door',status:'Новое',callback:'',note:'First internal conversation note'});
  const path='client-conversation/inquiry/'+id;
  const first=await ok(path);
  assert.equal(first.messages[0].direction,'note');
  assert.equal(first.channels.find((c:any)=>c.id==='note').enabled,true);
  const note={id:crypto.randomUUID(),channel:'note',text:'Internal only'};
  assert.equal((await ok(path,note)).status,'saved');
  assert.equal((await ok(path,note)).status,'saved');
  assert.equal((await call(path,{...note,text:'changed'})).status,409);
  assert.equal((await call(path,{id:crypto.randomUUID(),channel:'avito',text:'Do not send'})).status,409);
  const converted=await ok('inquiry-convert',{id,revision:1,title:'DEMO doors',address:'DEMO',system:'Aluminium',quantity:1,area:2,due:'2027-01-31'});
  const after=await ok('client-conversation/order/'+converted.id);
  const saved=after.messages.filter((m:any)=>m.id===note.id);
  assert.equal(saved.length,1);assert.equal(saved[0].direction,'note');assert.equal(saved[0].status,'saved');
 }finally{sqlite.close();}
});
