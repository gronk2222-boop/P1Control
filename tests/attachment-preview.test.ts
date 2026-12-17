import assert from 'node:assert/strict';
import test from 'node:test';
import {previewKind,sheetScale} from '../lib/attachment-preview.ts';
test('Previews inspect file signatures, without reading the entire original',async()=>{
 class HeaderOnly extends Blob {override async arrayBuffer():Promise<ArrayBuffer>{throw Error('read entire file')}}
 for(const header of ['RIFF1234WEBP',new Uint8Array([137,80,78,71]),new Uint8Array([255,216,255])]){
  assert.equal(await previewKind(new HeaderOnly([header])),'photo');
 }
 assert.equal(await previewKind(new HeaderOnly(['%PDF-1.7'])),'pdf');
 assert.equal(await previewKind(new Blob(['<svg>'],{type:'image/jpeg'})),'unsupported');
 assert.equal(await previewKind(new Blob()),'unsupported');
});
test('Zoom requests more PDF detail with bounded canvas sizes',()=>{
 const scale=(zoom:number)=>sheetScale(600,800,390,3,zoom);
 assert.equal(scale(2),scale(1)*2);
 for(const [w,h] of [[100,10000],[10000,100],[9000,9000],[300,500]]){
  const ratio=sheetScale(w,h,6000,3,2);
  assert.ok(Math.max(w,h)*ratio<=4096);
  assert.ok(w*h*ratio*ratio<=8000001);
 }
});
