import test from 'node:test';
import assert from 'node:assert/strict';
import {fallbackTab} from '../lib/work-back.ts';
test('Tasks retain calendar and secretary destinations after a role switch resets history',()=>{
 for(const home of ['Инженеры','Сегодня','Сделки','Бухгалтерия','Логистика']){
  assert.equal(fallbackTab('Задачи команды',home),'Календарь');
  assert.equal(fallbackTab('Задачи команды',home,'Секретарь'),'Секретарь');
  assert.equal(fallbackTab('Календарь',home),home);
  assert.equal(fallbackTab(home,home),'Ещё');
 }
});

import {viewportState} from '../lib/mobile-viewport.ts';
test('234 mobile: rotation, split screen and keyboard dismissal with the field still focused',()=>{
 for(const [width,height] of [[360,780],[390,844],[412,915],[768,1024]]){
  const portrait={width,baseline:height};
  const typing=viewportState(portrait,width,height-270,true);
  assert.equal(typing.keyboard,true);
  assert.equal(viewportState(typing,width,height,true).keyboard,false);
  const rotated=viewportState(typing,height,width,true);
  assert.equal(rotated.keyboard,false);
  assert.equal(viewportState(rotated,height,width-180,true).keyboard,true);
  assert.equal(viewportState(rotated,height,width-180,false).keyboard,false);
  assert.equal(viewportState(portrait,width-100,height-200,true).keyboard,false);
  assert.equal(viewportState(portrait,width,height-70,true).keyboard,false);
 }
});
