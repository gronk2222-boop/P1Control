import {documentsAccess,registerDocumentVisible,type DocumentState} from './document-register.ts';
import type {BillingState} from './billing.ts';
import {Denied,type Actor} from './model.ts';
import {type DepartmentState} from './departments.ts';
export async function legalOverview(db:D1Database,s:DepartmentState&DocumentState&BillingState,a:Actor){
 documentsAccess(a);
 const engineering=(await db.prepare("SELECT id,order_id,name,kind,title,version,created_at FROM work_engineering_files WHERE kind IN ('contract','contract_appendix','quotation') ORDER BY created_at DESC").all<{id:string;order_id:string;name:string;kind:string;title:string;version:number;created_at:string}>()).results.map(r=>({id:'engineering:'+r.id,source:'engineering',fileId:r.id,name:r.name,title:r.title,orderId:r.order_id,kind:r.kind,version:r.version,createdAt:r.created_at}));
 const accounting=(await db.prepare("SELECT f.id,f.name,f.kind,f.created_at,json_extract(r.payload,'$.number') AS number,json_extract(r.payload,'$.counterparty') AS counterparty FROM work_accounting_files f LEFT JOIN work_accounting_records r ON r.id=f.record_id WHERE f.kind IN ('contract','act','payable') ORDER BY f.created_at DESC").all<{id:string;name:string;kind:string;created_at:string;number:string;counterparty:string}>()).results.map(r=>({id:'accounting:'+r.id,source:'accounting',fileId:r.id,name:r.name,title:r.number||r.name,orderId:'',kind:r.kind,version:1,createdAt:r.created_at,number:r.number||'',counterparty:r.counterparty||''}));
 const records=(await db.prepare("SELECT id,kind,payload FROM work_accounting_records WHERE kind IN ('contract','act','payable')").all<{id:string;kind:string;payload:string}>()).results.map(r=>{const p=JSON.parse(r.payload);return {id:'record:'+r.id,source:'record',fileId:'',name:p.number,title:p.number,orderId:p.orderId,kind:r.kind,version:1,createdAt:p.createdAt,number:p.number,counterparty:p.counterparty}});
 const installer=(await db.prepare("SELECT id,name,kind,created_at FROM work_installer_files WHERE kind IN ('contract','act','invoice') ORDER BY created_at DESC").all<{id:string;name:string;kind:string;created_at:string}>()).results.map(r=>({id:'installer:'+r.id,source:'installer',fileId:r.id,name:r.name,title:r.name,orderId:'',kind:r.kind,version:1,createdAt:r.created_at}));
 const installation=(await db.prepare("SELECT id,name,record_id,created_at FROM work_accounting_files WHERE kind='installation_act' ORDER BY created_at DESC").all<{id:string;name:string;record_id:string;created_at:string}>()).results.map(r=>({id:'installation:'+r.id,source:'installation_act',fileId:r.id,name:r.name,title:r.name,orderId:'',kind:'completion_act',version:1,createdAt:r.created_at}));
 const direct=(s.registerDocuments??[]).filter(d=>registerDocumentVisible(s,a,d)).map(d=>({...d,id:'register:'+d.id,source:'register',fileId:'',name:d.title,version:d.revision}));
 const bills=(s.generatedBills??[]).map(b=>({id:'bill:'+b.id,source:'bill',fileId:b.id,name:'Счёт '+b.number,title:'Счёт '+b.number,number:b.number,counterparty:b.buyer.name,orderId:b.orderId,kind:'invoice',version:1,createdAt:b.createdAt}));
 const orderIds=new Set(s.orders.filter(o=>o.managerId===a.id).map(o=>o.id));
 const linked=[...engineering,...accounting,...records,...installer,...installation,...bills];
 const documents=[...linked.filter(d=>a.role!=='manager'||orderIds.has(d.orderId??'')),...direct];
 const ids=new Set(documents.map(d=>d.id));
 return {documents:documents.map(d=>({...d,review:s.legalReviews?.find(r=>r.id===d.id)??null})),reviews:(s.legalReviews??[]).filter(r=>ids.has(r.id)),history:(s.legalReviewHistory??[]).filter(r=>ids.has(r.id))};
}
export async function legalDocument(db:D1Database,s:DepartmentState&DocumentState&BillingState,a:Actor,id:string){const data=await legalOverview(db,s,a),doc=data.documents.find(d=>d.id===id);if(!doc)throw new Denied(404,'Договор или акт недоступен');return doc;}
