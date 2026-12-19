import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {testDatabase} from './test-db.ts';
import {handleWork,type WorkConfig} from '../lib/work-api.ts';

test('local password admin: rejects invalid and legacy login; accepts only loopback development and issues a real session', async()=>{
 const sqlite=new DatabaseSync(':memory:');
 try{
  for(const name of ['0001_silent_maria_hill','0002_great_bullseye','0003_rich_kulan_gath','0004_short_magdalene','0005_useful_groot','0007_tidy_nextwave','0008_staff_role_requests'])sqlite.exec(readFileSync(new URL('../drizzle/'+name+'.sql',import.meta.url),'utf8'));
  const db=testDatabase(sqlite);
  const config:WorkConfig={ownerId:'10001',botId:'99999',preview:true,testAdminPassword:'local-test-only'};
  async function call(route:string,body?:unknown,cookie='',origin='http://127.0.0.1:5180',conf=config){
   return handleWork(new Request(origin+'/api/work/'+route,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),[route],db,conf);
  }
  assert.equal((await call('password-auth',{login:'admin',password:'wrong'})).status,401);
  assert.equal((await call('auth',{previewId:'owner'})).status,403);
  assert.equal((await call('call-auth-start',{phone:'555'})).status,403);
  assert.equal((await call('password-auth',{login:'admin',password:'local-test-only'},'','https://crm.test')).status,401);
  assert.equal((await call('password-auth',{login:'admin',password:'local-test-only'},'','http://127.0.0.1:5180',{...config,preview:false})).status,401);
  const res=await call('password-auth',{login:'admin',password:'local-test-only'});
  assert.equal(res.status,200,await res.clone().text());
  const cookie=res.headers.get('set-cookie')!.split(';')[0];
  assert.match(res.headers.get('set-cookie')!,/HttpOnly; SameSite=Lax/);
  const me=await call('me',undefined,cookie);
  assert.equal(me.status,200,await me.clone().text());
  assert.equal((await me.json() as {isOwner:boolean}).isOwner,true);
  assert.equal((await call('logout',{},cookie)).status,200);
  assert.equal((await call('me',undefined,cookie)).status,401);
 }finally{sqlite.close();}
});
