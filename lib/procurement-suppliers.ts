import {Denied} from './model.ts';

export const supplierFields = {
 name: 300, inn: 12, account: 100, registrationDate: 60,
 contact: 160, phone: 120, email: 180, messengers: 500, note: 4000,
};
type Details = Record<keyof typeof supplierFields, string>;
export type ProcurementSupplier = Details & {id: string; revision: number};
const fields = Object.keys(supplierFields) as (keyof Details)[];

export type Register = 'supplier' | 'buyer';
const tables: Record<Register,string> = {supplier:'work_procurement_suppliers',buyer:'work_procurement_buyers'};

export async function supplierTable(db:D1Database, register:Register) {
 await db.prepare(`CREATE TABLE IF NOT EXISTS ${tables[register]} (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)`).run();
}

function details(input: unknown): Details {
 if(!input || typeof input!=='object') throw new Denied(400);
 const row=input as Record<string,unknown>;
 const result={} as Details;
 for(const field of fields){
  const value=row[field]??'';
  if(typeof value!=='string'||value.length>supplierFields[field])throw new Denied(400,'Проверьте длину полей карточки');
  result[field]=value.trim();
 }
 if(!result.name||result.inn&&!/^(?:[0-9]{10}|[0-9]{12})$/.test(result.inn))throw new Denied(400,'Укажите название и проверьте ИНН');
 if(result.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))throw new Denied(400,'Проверьте электронную почту');
 return result;
}

export async function procurementSuppliers(db:D1Database, register:Register) {
 const {results}=await db.prepare(`SELECT id, revision, payload FROM ${tables[register]} WHERE revision>0 ORDER BY json_extract(payload,'$.name')`).all<{id:string;revision:number;payload:string}>();
 return results.map(({id,revision,payload})=>({...JSON.parse(payload) as Details,id,revision}));
}

export async function saveProcurementSupplier(db:D1Database, register:Register, input:Record<string,unknown>){
 const payload=JSON.stringify(details(input));
 if(input.revision===0){
  const id=crypto.randomUUID();
  await db.prepare(`INSERT INTO ${tables[register]} VALUES(?,1,?)`).bind(id,payload).run();
  return {id,revision:1};
 }
 const {id,revision}=input;
 if(typeof id!=='string'||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1)throw new Denied(400);
 const result=await db.prepare(`UPDATE ${tables[register]} SET payload=?, revision=revision+1 WHERE id=? AND revision=?`).bind(payload,id,revision).run();
 if(result.meta.changes!==1)throw new Denied(409,'Карточка изменилась. Откройте её заново.');
 return {id,revision:revision+1};
}
