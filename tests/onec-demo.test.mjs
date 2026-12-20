import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixtures,prepare,simulate} from '../lib/onec-demo.mjs';
for(const [d,input] of Object.entries(fixtures))test(d+' validates, exports and replays',()=>{
 const p=prepare(d,input),j=new Map();
 assert.equal(p.mode,'test');
 assert.deepEqual(JSON.parse(JSON.stringify(p)),p);
 assert.equal(simulate(p,j),'accepted');
 assert.equal(simulate(prepare(d,input),j),'replay');
 assert.equal(j.size,1);
 assert.throws(()=>prepare(d,{...input,unexpected:1}));
});
test('conflicts and stock bounds',()=>{
 const j=new Map();
 simulate(prepare('stock',fixtures.stock),j);
 assert.throws(()=>simulate(prepare('stock',{...fixtures.stock,onHand:7}),j),/Конфликт/);
 assert.throws(()=>prepare('stock',{...fixtures.stock,reserved:7}),/Резерв/);
 assert.equal(prepare('stock',fixtures.stock).document.available,2);
 assert.equal(prepare('accounting',fixtures.accounting).document.grossMinor,122000);
});
