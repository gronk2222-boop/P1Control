import test from 'node:test';
import assert from 'node:assert/strict';
import {secretaryCommand} from '../lib/secretary.ts';
import {presidentParty} from '../lib/billing-shared.ts';
import {calendarItems} from '../lib/calendar.ts';
const head={id:'head',name:'Директор',role:'director',active:true} as const;
const marketer={id:'marketing',name:'Анна',role:'marketing',active:true} as const;
async function runtime(plan:unknown){const secret=Buffer.alloc(32,8).toString('base64'),iv=new Uint8Array(12),key=await crypto.subtle.importKey('raw',Buffer.from(secret,'base64'),'AES-GCM',false,['encrypt']);const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('p1-knowledge-openai-v1')},key,new TextEncoder().encode('sk-test'));let calls=0;return {encryptionKey:secret,apiEncryptionKey:secret,apiEnvelope:JSON.stringify({iv:Buffer.from(iv).toString('base64'),ciphertext:Buffer.from(ct).toString('base64')}),fetcher:async()=>{calls++;return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(plan)}]}]})},get calls(){return calls}};}
const plan=(more:Record<string,unknown>)=>Object.assign(Object.fromEntries(['action','answer','title','description','due','department','assigneeId','partyId','direction','recipient','billId'].map(k=>[k,''])),{lines:[]},more);
const state=():import("../lib/secretary.ts").SecretaryState=>({orders:[],actors:[head,marketer],grants:[],audit:[],notices:[],directory:[],generatedBills:[]});
test('Secretary creates a scoped task, projects calendar, records history and deduplicates replay',async()=>{const s=state(),r=await runtime(plan({action:'task',title:'Отчёт по сайту',due:'2030-12-02T15:00:00+03:00',assigneeId:marketer.id,department:'marketing'})),b={id:crypto.randomUUID(),query:'Поставь Анне задачу отчёт по сайту до 2 декабря 2030 в 15:00'};await secretaryCommand(s,head,b,r);assert.equal(s.departmentTasks!.length,1);assert.equal(calendarItems(s,marketer).length,1);await secretaryCommand(s,head,b,r);assert.equal(s.departmentTasks!.length,1);assert.equal(r.calls,1);assert.equal(s.secretaryHistory!.length,1);});
test('Secretary cannot invent a recipient, send without instruction, or persist a partially failed invoice',async()=>{const s=state();s.billParties={head:{...presidentParty,name:'ИП Проверка'}};const invoice=plan({action:'invoice',partyId:'own',direction:'outgoing',due:'2030-12-02',recipient:'alien@example.test',lines:[{name:'Доставка',unit:'усл',quantity:1,price:122}]});const r=await runtime(invoice);await assert.rejects(()=>secretaryCommand(s,head,{id:crypto.randomUUID(),query:'Выставь счёт на 122 рубля'},r));await assert.rejects(()=>secretaryCommand(s,head,{id:crypto.randomUUID(),query:'Выставь и отправь счёт на 122 рубля'},r));assert.equal(s.generatedBills!.length,0);assert.equal(s.billMail,undefined);assert.equal(s.secretaryHistory!.length,0);});
test('Secretary applies staff permissions after AI parsing and clarifies without mutation',async()=>{const s=state(),r=await runtime(plan({action:'task',title:'Чужая задача',due:'2030-12-02T15:00:00+03:00',assigneeId:head.id,department:'team'}));await assert.rejects(()=>secretaryCommand(s,marketer,{id:crypto.randomUUID(),query:'Поставь директору задачу'},r));assert.equal(s.departmentTasks,undefined);const clarify=await runtime(plan({action:'clarify',answer:'Какой срок задачи?'}));const result=await secretaryCommand(s,head,{id:crypto.randomUUID(),query:'Нужен отчёт'},clarify);assert.equal(result.action,'clarify');assert.equal(s.departmentTasks,undefined);});

test('Spoken reminder asks for Moscow time, stays personal and does not duplicate a replay',async()=>{
 const s=state();
 const prompt={id:crypto.randomUUID(),query:'Поставь мне напоминание на 28 декабря 2090 позвонить клиенту Роману'};
 assert.equal((await secretaryCommand(s,head,prompt)).action,'reminder-time');
 assert.equal(s.calendarEvents?.length||0,0);
 const followup={id:crypto.randomUUID(),query:'В 10:30'};
 await secretaryCommand(s,head,followup);
 await secretaryCommand(s,head,followup);
 assert.equal(s.calendarEvents!.length,1);
 assert.equal(s.calendarEvents![0].start,'2090-12-28T07:30:00.000Z');
 assert.equal(s.calendarEvents![0].title,'позвонить клиенту Роману');
 assert.equal(calendarItems(s,marketer).length,0);
});

test('Engineer dictates a personal task and supplies its deadline in a second turn',async()=>{
 const engineer={...marketer,role:'engineer' as const};const s=state();s.actors=[head,engineer];
 const first=await secretaryCommand(s,engineer,{id:crypto.randomUUID(),query:'Поставь мне задачу на завтра проверить размеры на Ефремова, 11'});
 assert.equal(first.action,'task-time');assert.equal(s.departmentTasks?.length||0,0);
 const result=await secretaryCommand(s,engineer,{id:crypto.randomUUID(),query:'В 15:30'});
 assert.equal(result.action,'task');assert.equal(s.departmentTasks![0].assigneeId,engineer.id);
 assert.equal(s.departmentTasks![0].title,'проверить размеры на Ефремова, 11');assert.match(s.departmentTasks![0].due,/T15:30:00\+03:00$/);
});
