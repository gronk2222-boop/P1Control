import {test} from 'node:test';
import assert from 'node:assert/strict';
import {salesCards} from '../lib/sales-board.ts';
import {executeInquiry,inquiryProjection,type InquiryState} from '../lib/inquiries.ts';
import type {Inquiry} from '../lib/inquiries-shared.ts';
import type {Actor} from '../lib/model.ts';

const manager:Actor={id:'manager',name:'Менеджер',role:'manager',active:true};
const lead:Inquiry={id:'incoming',client:'Клиент',phone:'',source:'Авито',subject:'Окна',status:'Новое',callback:'',managerId:manager.id,createdBy:manager.id,createdAt:'2026-12-19T10:00:00Z',updatedAt:'2026-12-19T10:00:00Z',revision:1,creationKey:'test',history:[{id:'m1',at:'2026-12-19T10:00:00Z',actorId:'incoming',actorName:'Клиент',text:'Сколько стоит?',social:{hash:'x',names:[]}}]};
const project=(i:Inquiry)=>salesCards([],[{...i,managerName:manager.name}],[])[0];

test('new lead appears in the inbox and shows its last inbound message',()=>{
 assert.equal(project(lead).inbox,true);
 assert.equal(project(lead).lastMessage,'Сколько стоит?');
 assert.equal(project({...lead,takenAt:lead.createdAt}).inbox,false);
 assert.equal(project({...lead,salesStage:'Новая заявка'}).inbox,false);
 assert.equal(project({...lead,salesStage:'Расчёт КП'}).inbox,false);
});

test('moving an inbox lead to the first sales stage records acceptance',()=>{
 const state={actors:[manager],inquiries:[structuredClone(lead)],orders:[],grants:[],audit:[],notices:[]} as InquiryState;
 executeInquiry(state,manager,'inquiry-stage',{id:lead.id,revision:1,stage:'Новая заявка'});
 assert.equal(state.inquiries?.[0].salesStage,'Новая заявка');
 assert.equal(salesCards([],inquiryProjection(state,manager),[])[0].inbox,false);
 assert.equal(state.inquiries?.[0].revision,2);
});
