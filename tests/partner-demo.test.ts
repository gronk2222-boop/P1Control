import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceDemoOrder,createDemoLead,demoStock,seedPartnerDemo} from '../lib/partner-demo-model.ts';

test('Partner demo seeds multiple stages and a linked completed order',()=>{
 const state=seedPartnerDemo();
 assert.deepEqual(new Set(state.orders.map(order=>order.stage)),new Set(['shipped','inbound','production','ready','qualified']));
 const complete=state.orders.find(order=>order.stage==='shipped')!;
 assert.equal(complete.documents.invoiceTax?.related.includes(complete.documents.delivery!.id),true);
 assert.equal(complete.documents.invoiceTax?.totalMinor,complete.documents.invoice?.totalMinor);
 assert.equal(complete.paidMinor,complete.documents.invoice?.totalMinor);
 assert.ok(demoStock(state).every(row=>row.onHand>0&&row.reserved>=0&&row.available>=0));
});

test('Partner demo exercises procurement, stock, manufacture and exactly one invoice after shipment',()=>{
 let tick=Date.UTC(2026,11,20,8);
 const at=()=>new Date(tick+=1000).toISOString();
 const state=seedPartnerDemo();
 const actor='Учебный менеджер';
 const lead={customer:'ДЕМО · Объект',project:'Окна',quantity:7,sourceInquiry:'synthetic'};
 const order=createDemoLead(state,lead,at(),actor);
 assert.equal(createDemoLead(state,lead,at(),actor).id,order.id);
 assert.throws(()=>advanceDemoOrder(state,order,'qualified',at(),actor),/изменился/);
 while (order.stage!=='shipped'){
  const previous=order.stage;
  assert.equal(advanceDemoOrder(state,order,previous,at(),actor).replay,false);
  if(previous==='paid')assert.equal(order.stage,'inbound');
  if(previous==='inbound')assert.equal(order.reserved.reduce((sum,line)=>sum+line.quantity,0),21);
  if(previous==='reserved')assert.equal(order.reserved.length,0);
  assert.ok(demoStock(state).every(row=>row.available>=0&&row.reserved>=0));
 }
 const before=JSON.stringify(state);
 assert.equal(advanceDemoOrder(state,order,'shipping',at(),actor).replay,true);
 assert.equal(advanceDemoOrder(state,order,'shipped',at(),actor).replay,true);
 assert.equal(JSON.stringify(state),before);
 assert.equal(Object.values(order.documents).filter(doc=>doc.kind==='invoiceTax').length,1);
 assert.ok(order.documents.receipt?.related.includes(order.documents.purchase!.id));
 assert.ok(order.documents.work?.related.includes(order.documents.reserve!.id));
});

test('Partner demo reserves stocked materials without creating a purchase',()=>{
 const state=seedPartnerDemo(),at='2026-12-20T08:00:00Z';
 const order=createDemoLead(state,{customer:'ДЕМО',project:'Одно окно',quantity:1},at,'Тест');
 while(order.stage!=='reserved')advanceDemoOrder(state,order,order.stage,at,'Тест');
 assert.equal(order.documents.purchase,undefined);
 assert.equal(order.reserved.length,2);
});
