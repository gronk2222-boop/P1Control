import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const css=readFileSync(new URL('../app/work/work.css',import.meta.url),'utf8').split('/* P1 Control · interface system v2.')[1];
const globals=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
const sales=readFileSync(new URL('../components/work-sales.tsx',import.meta.url),'utf8');
const chat=readFileSync(new URL('../components/work-client-conversation.tsx',import.meta.url),'utf8');
const token=name=>css.match(new RegExp('--p1-'+name+':(#[0-9a-f]{6})'))?.[1];
function luminance(hex){
 const rgb=hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
test('shared text and primary action colors meet 4.5:1 contrast',()=>{
 for(const [a,b] of [[token('ink'),'#ffffff'],[token('muted'),token('canvas')],['#ffffff',token('accent')],['#ffffff',token('accent-hover')]]){
  assert.ok(a&&b);assert.ok(contrast(a,b)>=4.5,a+' on '+b);
 }
});
test('font, focus states and reduced-motion override',()=>{
 assert.match(globals,/Inter/);
 assert.match(css,/:focus-visible/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)[\s\S]*?animation-duration:\.01ms!important/);
 assert.match(css,/transition-duration:\.01ms!important/);
});
test('horizontal board has scroll controls and responsive snap',()=>{
 assert.match(css,/\.p1-sales-board\{[^}]*overflow-x:auto/);
 assert.match(css,/\.p1-sales-column\{[^}]*flex:0 0 264px/);
 assert.match(css,/scroll-snap-type:x mandatory/);
 assert.match(sales,/boardRef/);assert.match(sales,/moveBoard\(-1\)/);assert.match(sales,/moveBoard\(1\)/);
 assert.match(sales,/move\(c,'Новая заявка'\)/);
});
test('chat has scoped scrolling, accessibility and existing server request',()=>{
 assert.match(chat,/list\.scrollTop=list\.scrollHeight/);
 assert.match(chat,/role="log"/);
 assert.match(chat,/request<\{status\?:string\}>\(path,payload\)/);
 assert.match(chat,/selected\?\.enabled/);
});
