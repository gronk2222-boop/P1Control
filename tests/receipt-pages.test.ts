import assert from 'node:assert/strict';
import test from 'node:test';
import {movePage,receiptPages,uploadReceiptPages} from '../lib/receipt-pages.ts';
test('Receipt keeps chosen page order on reload, without unrelated or discarded files',()=>{
 const pages=['a','b','c'].map(id=>({record_id:'r1',id,name:'page.jpg'}));
 const dbFiles=[...pages].reverse().concat({id:'x',record_id:'r2',name:'page.jpg'});
 const swapped=movePage(pages,1,-1);
 assert.deepEqual(swapped.map(f=>f.id),['b','a','c']);
 assert.deepEqual(movePage(swapped,0,1),pages);
 assert.equal(movePage(pages,0,-1),pages);
 assert.equal(movePage(pages,2,1),pages);
 assert.deepEqual(receiptPages(dbFiles,'r1',swapped.map(f=>f.id)),swapped);
 assert.deepEqual(receiptPages(dbFiles,'r1',['c','x','a']),[pages[2],pages[0]]);
 assert.deepEqual(receiptPages(dbFiles,'r1',[]),[]);
 assert.deepEqual(receiptPages(dbFiles,'r2'),[dbFiles[3]]);
});

test('Retry skips acknowledged pages, drops removed pages and preserves new order',async()=>{
 const pages=['a','b','c','d'].map(id=>({id,uploaded:false}));
 const sent:string[]=[];
 const confirm=(id:string)=>{pages.find(p=>p.id===id)!.uploaded=true};
 await assert.rejects(uploadReceiptPages(pages,async p=>{
  sent.push(p.id);
  if(p.id==='c')throw Error('offline');
 },confirm),/offline/);
 assert.deepEqual(pages.map(p=>p.uploaded),[true,true,false,false]);
 const reordered=[pages[3],pages[0],pages[2]];
 const send=async(p:{id:string})=>sent.push(p.id);
 assert.deepEqual(await uploadReceiptPages(reordered,send,confirm),['d','a','c']);
 assert.deepEqual(await uploadReceiptPages(reordered,send,confirm),['d','a','c']);
 assert.deepEqual(sent,['a','b','c','d','c']);
});
