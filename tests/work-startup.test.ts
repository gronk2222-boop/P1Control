import test from 'node:test';
import {firstSection,shareImport} from '../lib/work-home.ts';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {telegramLaunch,prepareTelegram,startupFetch} from '../lib/work-startup.ts';

test('Regular login and PWA start without loading the Telegram SDK',async()=>{
 assert.doesNotMatch(readFileSync('app/layout.tsx','utf8'),/telegram-web-app/);
 for(const hash of ['','#orders','#next=tgWebAppData'])assert.equal(telegramLaunch(hash),false);
 for(const hash of ['#tgWebAppData=signed','#foo=1&tgWebAppPlatform=android'])assert.equal(telegramLaunch(hash),true);
 Object.defineProperty(globalThis,'window',{configurable:true,value:{location:{hash:''}}});
 try{assert.equal(await prepareTelegram(),false)}finally{Reflect.deleteProperty(globalThis,'window')}
});
test('Mini App keeps injected signed data and a failed SDK load does not resume another account',async()=>{
 const w={location:{hash:'#tgWebAppData=test'},Telegram:{WebApp:{initData:'test'}}};
 Object.defineProperty(globalThis,'window',{configurable:true,value:{...w,setTimeout,clearTimeout}});
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({remove(){}}),head:{appendChild:(script:{onerror:()=>void})=>script.onerror()}}});
 try{
  assert.equal(await prepareTelegram(),true);
  Reflect.deleteProperty(window,'Telegram');
  await assert.rejects(prepareTelegram(),/Telegram/);
 }finally{Reflect.deleteProperty(globalThis,'window');Reflect.deleteProperty(globalThis,'document')}
});
test('Startup keeps a 401 response and aborts stalled connections',async t=>{
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json({error:'expired'},{status:401}));
 const response=await startupFetch('/api/work/me',{});
 assert.equal(response.status,401);
 assert.deepEqual(await response.json(),{error:'expired'});
 request.mock.mockImplementation((_url:unknown,options?:RequestInit)=>new Promise<Response>((_,reject)=>options?.signal?.addEventListener('abort',()=>reject(Error('timeout')))));
 await assert.rejects(startupFetch('/api/work/me',{},10),/Сервер долго/);
});

test('Each role starts on its own screen and a deep link respects the available sections',()=>{
 const homes={director:'Сегодня',deputy:'Сегодня',manager:'Сделки',engineer:'Инженеры',production:'Цех',
  accountant:'Бухгалтерия',lawyer:'Юридический отдел',logistician:'Логистика',installer:'Монтажники',
  marketing:'Маркетинг',partner:'Биржа СПК',customer:'Биржа СПК'};
 for(const [role,home] of Object.entries(homes)){
  assert.equal(firstSection(role,null,role==='director',false),home);
  assert.equal(firstSection(role,'unknown',role==='director',false),home);
 }
 assert.equal(firstSection('engineer','billing',false,false),'Инженеры');
 assert.equal(firstSection('engineer','logistics',false,false),'Логистика');
 assert.equal(firstSection('manager','engineering',false,false),'Сделки');
 assert.equal(firstSection('deputy','phoenix',false,false),'Сегодня');
 assert.equal(firstSection('director','phoenix',true,false),'Кабинет партнёра');
 assert.equal(firstSection('director','phoenix',true,true),'Сегодня');
 assert.equal(firstSection('logistician','calendar',false,false),'Календарь');
});

test('Role preloading and rendering reuse one import and a failed transfer can be retried',async()=>{
 let count=0;
 const load=shareImport(async()=>{
  if(++count===1)throw new Error('offline');
  return {name:'engineering'};
 });
 assert.equal(count,0);
 const first=load();
 assert.equal(load(),first);
 await assert.rejects(first,/offline/);
 const retry=load();
 assert.equal(retry,load());
 assert.equal((await retry).name,'engineering');
 assert.equal(await load(),await retry);
 assert.equal(count,2);
});
