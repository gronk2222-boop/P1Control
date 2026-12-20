import {parseBody} from './api.ts';
import {Denied,type Actor} from './model.ts';
import {inquiryProjection,type InquiryState} from './inquiries.ts';
import {advanceDemoOrder,createDemoLead,DemoConflict,demoStages,seedPartnerDemo,type DemoStage,type DemoState} from './partner-demo-model.ts';

export async function partnerDemo(req:Request,db:D1Database,actor:Actor,crm:InquiryState){
 await db.prepare('CREATE TABLE IF NOT EXISTS work_partner_demo (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, payload TEXT NOT NULL)').run();
 const read=()=>db.prepare('SELECT version,payload FROM work_partner_demo WHERE id=1').first<{version:number;payload:string}>();
 let row=await read();
 if(!row){
  await db.prepare('INSERT OR IGNORE INTO work_partner_demo VALUES (1,1,?)').bind(JSON.stringify(seedPartnerDemo())).run();
  row=await read();
 }
 if(!row)throw new Denied(503);
 const state=JSON.parse(row.payload) as DemoState;
 if(req.method==='GET')return {state};
 if(req.method!=='POST'||req.headers.get('origin')!==new URL(req.url).origin)throw new Denied(403);
 const body=await parseBody(req);
 const allowed=body.action==='create'?['action','customer','project','quantity','sourceInquiry']:['action','id','expected'];
 if(Object.keys(body).some(key=>!allowed.includes(key)))throw new Denied(400);
 const at=new Date().toISOString();
 let selected:string;
 let replay=false;
 try{
  if(body.action==='create'){
   const label=(value:unknown)=>typeof value==='string'?value.trim():'';
   const source=label(body.sourceInquiry);
   const existing=source&&inquiryProjection(crm,actor).find(inquiry=>inquiry.id===source);
   if(source&&!existing)throw new Denied(404,'Учебная заявка недоступна');
   const customer=existing?existing.client:label(body.customer);
   const project=existing?existing.subject:label(body.project);
   const quantity=body.quantity;
   if(!customer||customer.length>160||!project||project.length>500||typeof quantity!=='number'||!Number.isInteger(quantity)||quantity<1||quantity>50)throw new Denied(400,'Укажите клиента, объект и количество от 1 до 50');
   const order=createDemoLead(state,{customer,project,quantity,...(source?{sourceInquiry:source}:{})},at,actor.name);
   selected=order.id;
  }else if(body.action==='advance'&&typeof body.expected==='string'&&Object.hasOwn(demoStages,body.expected)){
   const order=state.orders.find(order=>order.id===body.id);
   if(!order)throw new Denied(404);
   selected=order.id;
   replay=advanceDemoOrder(state,order,body.expected as DemoStage,at,actor.name).replay;
  }else throw new Denied(400,'Недопустимое учебное действие');
 }catch(error){
  if(error instanceof DemoConflict)throw new Denied(409,error.message);
  throw error;
 }
 if(!replay){
  const saved=await db.prepare('UPDATE work_partner_demo SET payload=?,version=version+1 WHERE id=1 AND version=?').bind(JSON.stringify(state),row.version).run();
  if(saved.meta.changes!==1)throw new Denied(409,'Демонстрация изменилась. Обновите данные.');
 }
 return {state,selected,replay};
}
