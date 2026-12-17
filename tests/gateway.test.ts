import test from 'node:test';
import assert from 'node:assert/strict';
import {planReply,botCall,TelegramError,validateConfig} from '../gateway/bot.ts';
import {GatewayStore} from '../gateway/store.ts';
const config={ownerId:'111',botUsername:'example_invalid_bot',crmUrl:'https://crm.test/'};
const update=(id=111,text='/start')=>({update_id:1,message:{from:{id,is_bot:false},chat:{id,type:'private'},text}});
test('Pilot owner gets closed CRM link; no demo finance or staff selector in message',()=>{
 const r=planReply(update(),config)!;assert.equal(r.chat_id,111);assert.equal(r.reply_markup?.inline_keyboard[0][0].web_app.url,config.crmUrl);assert.match(r.text,/ChatGPT/);assert.doesNotMatch(r.text,/1480000|manager-a|себестоимость/);
});
test('Strangers cannot self-assign owner with payloads, username, command target or forwarded ID',()=>{
 for(const text of ['/start director','/crm role=director','/help head','/status']){
  const r=planReply({...update(222,text),role:'director',user_id:111},config)!;assert.equal(r.chat_id,222);assert.equal(r.reply_markup,undefined);assert.match(r.text,/ещё не открыто/);
 }
 const forged=update(222);forged.message.chat.id=111;assert.equal(planReply(forged,config),null);
 assert.equal(planReply(update(111,'/start@other_bot'),config),null);
});
test('Group, callback, business message, bot and unrequested text are ignored',()=>{
 const u=update();u.message.chat.type='group';assert.equal(planReply(u,config),null);
 const b=update();b.message.from.is_bot=true;assert.equal(planReply(b,config),null);
 assert.equal(planReply({update_id:2,callback_query:{from:{id:111},data:'director'}},config),null);
 assert.equal(planReply({update_id:2,business_message:update().message},config),null);
 assert.equal(planReply(update(111,'client secret'),config),null);
 assert.equal(planReply(update(111,'/start'+'x'.repeat(4096)),config),null);
});
test('ID command discloses only sender ID',()=>{const r=planReply(update(222,'/id'),config)!;assert.match(r.text,/222/);assert.doesNotMatch(r.text,/111/);});
test('Unsafe URL and invalid owner config fail closed',()=>{
 for(const crmUrl of ['http://crm.test','https://user:pass@crm.test','https://crm.test?token=secret'])assert.throws(()=>validateConfig({...config,crmUrl}));
 assert.throws(()=>validateConfig({...config,ownerId:'NaN'}));assert.throws(()=>validateConfig({...config,botUsername:'proizvodstvo1_secretary_bot'}));
});
test('Durable offset and outbox insertion are atomic and duplicate-safe',()=>{
 const s=new GatewayStore(':memory:');assert.equal(s.record(10,planReply(update(),config)),true);assert.equal(s.record(10,planReply(update(),config)),false);s.record(9,null);assert.equal(s.offset(),11);
 assert.equal((s.db.prepare('SELECT COUNT(*) AS n FROM pilot_outbox').get()!).n,1);
 assert.throws(()=>s.record(11,BigInt(10)));assert.equal(s.offset(),11);assert.equal(s.db.prepare('SELECT * FROM pilot_updates WHERE update_id=11').get(),undefined);s.close();
});
test('Worker lease excludes competing processes and recovers after expiry',()=>{
 const s=new GatewayStore(':memory:');assert.equal(s.acquire('one',100),true);assert.equal(s.acquire('two',100),false);assert.equal(s.acquire('one',200),true);assert.equal(s.acquire('two',90201),true);s.release('one');assert.equal(s.acquire('one',90202),false);s.close();
});
test('Claim is exclusive; explicit rate limit waits, unknown send never auto-retries',()=>{
 const s=new GatewayStore(':memory:');s.record(1,{chat_id:111});assert.equal(s.claim(100)?.attempts,1);assert.equal(s.claim(100),undefined);s.fail(1,429,30,100);assert.equal(s.claim(30099),undefined);assert.equal(s.claim(30100)?.attempts,2);s.fail(1,0,0);assert.equal(s.claim(Date.now()+999999),undefined);assert.equal((s.db.prepare('SELECT state FROM pilot_outbox').get()!).state,'unknown');s.close();
});
test('Restart preserves sent rows and marks interrupted delivery as unknown',()=>{
 const s=new GatewayStore(':memory:');s.record(1,{});s.record(2,{});s.claim();s.sent(1,123);s.claim();s.recover();assert.equal((s.db.prepare('SELECT state FROM pilot_outbox WHERE update_id=1').get()!).state,'sent');assert.equal((s.db.prepare('SELECT state FROM pilot_outbox WHERE update_id=2').get()!).state,'unknown');assert.equal(s.claim(),undefined);s.close();
});
test('API errors do not expose token or upstream request data',async()=>{
 const token='12345:'+'TEST'.repeat(9);
 await assert.rejects(()=>botCall(token,'getMe',{},(async()=>{throw new Error(token)})),e=>e instanceof TelegramError&&e.code===0&&!e.message.includes(token));
 await assert.rejects(()=>botCall(token,'sendMessage',{},(async()=>Response.json({ok:false,error_code:429,description:token,parameters:{retry_after:12}},{status:429}))),e=>e instanceof TelegramError&&e.retryAfter===12&&!e.message.includes(token));
 assert.deepEqual(await botCall(token,'getMe',{},(async()=>Response.json({ok:true,result:{id:1}}))),{id:1});
});

test('Malformed Telegram envelopes fail without exposing response data',async()=>{
 const credential='12345:'+'b'.repeat(30);
 for(const payload of [null,{}, {ok:true}, {ok:'true',result:{id:1}}]){
  await assert.rejects(()=>botCall(credential,'getMe',{},async()=>Response.json(payload)),
   error=>error instanceof TelegramError&&error.code===0&&!error.message.includes(credential));
 }
 assert.equal(planReply({update_id:1,message:{chat:{type:'private',id:111},text:'/start'}},config),null);
});
