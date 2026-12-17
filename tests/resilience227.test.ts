import test from 'node:test';
import assert from 'node:assert/strict';
import {draftStore,clearDrafts,saveOnce} from '../lib/work-resilience.ts';
import {historyStamp,fallbackTab} from '../lib/work-back.ts';
import {startupFetch} from '../lib/work-startup.ts';

test('Draft recovery stays inside one actor, workspace and card type, expires and clears at logout',t=>{
 const values=new Map<string,string>([['other','keep']]);
 const store={get length(){return values.size},key:(i:number)=>[...values.keys()][i],getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)};
 Object.defineProperty(globalThis,'sessionStorage',{value:store,configurable:true});
 try{
  const form={client:'Sample',note:'Draft'},id=crypto.randomUUID();
  const card=draftStore('main:one:manager','order',form);
  assert.equal(card.save(id,form),true);
  assert.deepEqual(draftStore('main:one:manager','order',form).read(),{id,form});
  assert.equal(draftStore('main:two:manager','order',form).read(),null);
  assert.equal(draftStore('partner:one:manager','order',form).read(),null);
  assert.equal(draftStore('main:one:manager','inquiry',form).read(),null);
  assert.equal(draftStore('','order',form).save(id,form),false);
  const later=Date.now()+9*3600000;t.mock.method(Date,'now',()=>later);
  assert.equal(card.read(),null);
  card.save(id,form);card.remove();assert.equal(card.read(),null);
  card.save(id,form);clearDrafts();assert.deepEqual([...values],[['other','keep']]);
  t.mock.method(store,'setItem',()=>{throw Error('quota')});
  assert.equal(card.save(id,form),false);
 }finally{Reflect.deleteProperty(globalThis,'sessionStorage')}
});
test('Double submit calls the writer once and permits a later retry after failure',async()=>{
 const submit=saveOnce();let writes=0;
 const save=async()=>++writes;
 assert.deepEqual(await Promise.all([submit(save),submit(save)]),[1,null]);
 await assert.rejects(submit(async()=>{throw Error('lost')}));
 assert.equal(await submit(save),2);
});
test('Unconfirmed POST is never replayed and empty responses remain valid',async t=>{
 const fetcher=t.mock.method(globalThis,'fetch',async()=>{throw TypeError('offline')});
 await assert.rejects(startupFetch('/test',{method:'POST'}),/Нет подтверждения/);
 assert.equal(fetcher.mock.callCount(),1);
 fetcher.mock.mockImplementation(async()=>new Response(null,{status:204}));
 assert.equal((await startupFetch('/test',{})).status,204);
});
test('Back preserves router metadata and tolerates restricted WebViews in all role homes',()=>{
 const seen:unknown[]=[];
 const history={state:{router:true},pushState:(v:unknown)=>{seen.push(v)},replaceState:()=>{throw Error('restricted')}};
 for(const home of ['Инженеры','Сегодня','Логистика','Сделки','Бухгалтерия','Цех','Монтажники','Юридический отдел','Маркетинг','Биржа СПК']){
  assert.equal(fallbackTab('Календарь',home),home);
  assert.equal(historyStamp(history,home,0,false),false);
  assert.equal(historyStamp(history,home,1,true),true);
  assert.deepEqual(seen.at(-1),{router:true,p1WorkNav:{id:home,index:1}});
 }
});

test('Downloads preserve content, headers and status through a bounded connection',async t=>{
 const data=new Uint8Array([37,80,68,70,45,255,0,8]);
 t.mock.method(globalThis,'fetch',async()=>new Response(data,{headers:{'content-type':'application/pdf','content-disposition':'attachment'}}));
 const result=await startupFetch('/test',{method:'GET'});
 assert.equal(result.headers.get('content-disposition'),'attachment');
 const blob=await result.blob();
 assert.equal(blob.type,'application/pdf');
 assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),data);
});
