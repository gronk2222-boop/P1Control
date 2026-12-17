import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {updateAvailable} from '../lib/app-build.ts';

test('232 updates detect releases and rollbacks, ignore malformed markers',()=>{
 for(const invalid of [NaN,null,0,-1,10,'11',{}])assert.equal(updateAvailable(invalid,10),false);
 assert.ok(updateAvailable(11,10));assert.ok(updateAvailable(9,10));
});
test('232 public shell never stores CRM data and keeps unrelated caches',async()=>{
 const origin='https://crm.test',deleted:string[]=[],installed:string[]=[];
 const events:Record<string,(e:object)=>void>={};
 let fail=false,skip=false,claimed=false,badInstall=true;
 const self={location:{origin},addEventListener:(name:string,listener:(e:object)=>void)=>events[name]=listener,
  skipWaiting(){skip=true},clients:{claim(){claimed=true}}};
 const caches={keys:async()=>['p1-public-shell-v1','p1-public-shell-v2','other'],delete:(key:string)=>deleted.push(key),
 open:async()=>({match:(name:string)=>name,addAll:async(reqs:Request[])=>{
  if(badInstall)throw Error('offline');
  for(const req of reqs){assert.equal(req.cache,'reload');assert.equal(req.credentials,'omit');assert.equal(req.redirect,'error');installed.push(new URL(req.url).pathname)}
 }})};
 const fetch=async(_:Request,opts:RequestInit)=>{assert.equal(opts.cache,'no-store');if(fail)throw Error();return 'live'};
 runInNewContext(readFileSync(new URL('../public/p1-sw.js',import.meta.url),'utf8'),{self,caches,fetch,Response,URL,Request});
 async function event(key:string){let task:Promise<void>|undefined;events[key]({waitUntil:(p:Promise<void>)=>task=p});await task}
 await assert.rejects(event('install'));assert.equal(skip,false);assert.deepEqual(deleted,[]);
 badInstall=false;await event('install');assert.ok(skip);
 assert.deepEqual(installed,['/p1-offline.html','/p1-icon-192.png','/p1-icon-512.png']);
 await event('activate');assert.ok(claimed);assert.deepEqual(deleted,['p1-public-shell-v1']);
 function read(path:string,method='GET',mode='navigate'){
  let result:unknown;
  events.fetch({request:{url:new URL(path,origin).href,method,mode},respondWith:(value:unknown)=>result=value});return result;
 }
 assert.equal(await read('/work'),'live');fail=true;assert.equal(await read('/work?x=1'),'/p1-offline.html');
 for(const path of ['/api/work/me','/api/work/accounting-file/a','/private','https://example.org/work'])assert.equal(read(path),undefined);
 assert.equal(read('/work','POST'),undefined);assert.equal(read('/work','GET','cors'),undefined);
});
