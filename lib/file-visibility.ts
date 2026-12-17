import {Denied} from './model.ts';

export const uploadTables=['work_accounting_files','work_engineering_files','work_installer_files'] as const;

// Apply the same author filter to register queries, joined legal indexes and downloads.
// The inner main-qualified name resolves the physical table rather than the CTE.
export function visibleUploadDatabase(db:D1Database,reader:string,owner:string,sharesOwner:boolean,accountingOrders:string[]=[],installationVisits:string[]=[],sharedAttachments=false):D1Database {
 const authors=sharesOwner?[reader,owner]:[reader];
 const quoted=authors.map(id=>"'"+id.replaceAll("'","''")+"'").join(',');
 return new Proxy(db,{get(target,property){
  if(property==='prepare')return (sql:string)=>{
   const tables=uploadTables.filter(table=>sql.includes(table));
   if(!tables.length||!/^\s*select\b/i.test(sql))return target.prepare(sql);
   const orderList=accountingOrders.map(id=>"'"+id.replaceAll("'","''")+"'").join(',');
   function sharedDocuments(table:string){
    if(!orderList)return sharedAttachments&&table==='work_engineering_files'?" OR (kind='object_attachment' AND status!='withdrawn')":'';
    if(table==='work_engineering_files')return " OR (order_id IN ("+orderList+") AND kind IN ('contract_draft','contract','quotation','contract_appendix','client_act','client_invoice','supplier_receipt','expense_material','expense_paint','expense_glass','expense_production','vidnal_invoice','vidnal_quote'))";
    const visits=installationVisits.map(id=>"'"+id.replaceAll("'","''")+"'").join(',');
    const montage=visits?" OR (kind='installation_act' AND record_id IN ("+visits+"))":'';
    if(table==='work_accounting_files')return montage+ " OR (kind IN ('act','contract','payable') AND record_id IN (SELECT id FROM work_accounting_records WHERE json_extract(payload,'$.orderId') IN ("+orderList+")))";
    return '';
   }
   const views=tables.map(table=>table+' AS (SELECT * FROM main.'+table+' WHERE uploaded_by IN ('+quoted+')'+sharedDocuments(table)+')');
   return target.prepare('WITH '+views.join(',')+' '+sql);
  };
  const value=Reflect.get(target,property,target);
  return typeof value==='function'?value.bind(target):value;
 }});
}

export function uploadTable(group:string){
 const table=uploadTables.find(name=>name===group);
 if(!table)throw new Denied(404);
 return table;
}
