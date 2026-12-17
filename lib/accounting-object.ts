import type {Order} from './model.ts';
import {expenseKinds} from './order-pack.ts';
import type {AccountingRecord,AccountingFile} from './accounting-shared.ts';
import type {EngineeringFile} from './engineering-shared.ts';

export type AccountDoc={id:string;name:string;path:string};
export type AccountingPurchase={id:string;kind:string;title:string;file:AccountDoc;receipts:AccountDoc[];estimate:boolean;kopecks:number|null};
type TaggedFile=EngineeringFile;
export function accountingObject(order:Order,documents:TaggedFile[],records:AccountingRecord[],files:AccountingFile[],mount:AccountDoc[],missing:string[]){
 const active=documents.filter(f=>f.orderId===order.id&&f.status!=='withdrawn');
 const current=active.filter(f=>!documents.some(g=>g.orderId===order.id&&g.kind===f.kind&&g.title===f.title&&g.version>f.version));
 const linked=records.filter(r=>r.orderId===order.id);
 const engineering=(f:TaggedFile):AccountDoc=>({id:f.id,name:f.name,path:'engineering-file/'+f.id});
 const attachments=(r:AccountingRecord)=>files.filter(f=>f.recordId===r.id&&r.kind===f.kind).map(f=>({id:f.id,name:f.name,path:'accounting-file/'+f.id}));
 const registry=linked.map(r=>({id:r.id,revision:r.revision,kind:r.kind,number:r.number,date:r.date,status:r.status,docs:attachments(r)}));
 const contracts=registry.filter(r=>r.kind==='contract');
 const signed=registry.filter(r=>r.kind==='act'&&r.status==='signed'&&r.docs.length);
 const finalAct=signed.find(r=>r.id===order.realizationRecordId)||(signed.length===1?signed[0]:undefined);
 const realization=finalAct?.date||null;
 const purchases:AccountingPurchase[]=current.filter(f=>Object.hasOwn(expenseKinds,f.kind)||f.kind==='vidnal_invoice'&&order.supplierExpenseKind?.[f.id]).map(f=>{
  const receipts=active.filter(r=>r.kind==='supplier_receipt'&&r.title===f.id);
  const check=order.expenseChecks?.[f.id];
  return {id:f.id,kind:order.supplierExpenseKind?.[f.id]||f.kind,title:f.title,file:engineering(f),receipts:receipts.map(engineering),estimate:!!order.estimateOnly?.[f.id],kopecks:check&&(!check.receiptId||receipts.some(r=>r.id===check.receiptId))?check.kopecks:null};
 });
 const actual=purchases.filter(p=>!p.estimate);
 const fingerprint=JSON.stringify(actual.map(p=>[p.id,p.kopecks,order.expenseChecks?.[p.id]?.receiptId||'']).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
 const written=!!order.writeoff&&order.writeoff.fingerprint===fingerprint;
 const ready=order.readiness===100||!!order.shipment;
 const shipped=order.batches?.reduce((total,batch)=>total+batch.quantity,0)??0;
 const actions:string[]=[];
 const unallocated=current.filter(f=>f.kind==='vidnal_invoice'&&!order.supplierExpenseKind?.[f.id]&&!order.estimateOnly?.[f.id]);
 if(shipped&&!order.shipment)actions.push(`Отгружено ${shipped} из ${order.quantity} шт. Ожидается остаток`);
 if(ready){
  for(const f of unallocated)actions.push('Уточнить назначение счёта · '+f.name);
  for(const p of actual.filter(p=>p.kopecks===null))actions.push((p.receipts.length?'Проверить сумму':'Приложить накладную, УПД или акт')+' · '+p.title);
  for(const label of missing)if(!actual.some(p=>expenseKinds[p.kind as keyof typeof expenseKinds]===label&&p.kopecks===null))actions.push('Нужен документ · '+label);
  if((!shipped||order.shipment)&&!missing.length&&!written)actions.push('Подтвердить списание по заказу');
 }
 if(order.shipment&&!realization)actions.push(signed.length>1?'Сверить несколько подписанных актов':'Оформить реализацию');
 if(order.shipment&&order.installationMode==='with'&&!mount.length)actions.push('Нужен подписанный акт монтажа');
 const closed=!!order.shipment&&!actions.length;
 const status=closed?'Закрыт':order.shipment?'Отгружен':shipped?'Частичная отгрузка':ready?'Готов к выпуску':contracts.some(r=>r.status==='signed')||current.some(f=>f.kind==='contract')?'Договор оформлен':'Предварительный расчёт';
 return {ready,id:order.id,address:order.address,title:order.title,client:order.client,revision:order.revision,contract:order.contract,paid:order.paid,
  registry,commercial:current.filter(f=>['contract_draft','contract','contract_appendix','client_invoice','client_act','quotation'].includes(f.kind)).map(f=>({...engineering(f),kind:f.kind})),
  incoming:current.filter(f=>f.kind==='vidnal_quote'||f.kind==='vidnal_invoice'&&!order.supplierExpenseKind?.[f.id]).map(f=>({...engineering(f),invoice:f.kind==='vidnal_invoice',estimate:!!order.estimateOnly?.[f.id]})),
  purchases,total:actual.reduce((n,p)=>n+(p.kopecks??0),0),actions,status,closed,written,canWrite:(!shipped||!!order.shipment)&&ready&&!missing.length&&!written&&!unallocated.length,
  shipment:order.shipment?.at||'',realization,mount,withMount:order.installationMode==='with',diadok:order.updRequest?.status||'',fingerprint};
}
export type AccountingObject=ReturnType<typeof accountingObject>;
