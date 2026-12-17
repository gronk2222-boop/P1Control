import type {Actor} from './model.ts';
import glass from './glass-directory.json' with {type:'json'};
import doors from './door-directory.json' with {type:'json'};
const normalize=(s:string)=>s.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,' ').trim();
const catalogs=[{rows:glass,route:'glass-catalog-rows',title:'Поставщики стекла'},{rows:doors,route:'fire-door-catalog-rows',title:'Металлические двери'}];
export async function secretaryCatalog(db:D1Database,actor:Actor,query:string){
 const match=query.trim().match(/^(?:пожалуйста[, ]+)?(?:найди|найти|покажи|отыщи)\s+(?:(?:компанию|поставщика|организацию|карточку)\s+)?(.+?)(?:\s+и\s+(добав[ьить].*|запиши.*|измени.*))?[.!?]*$/iu);
 if(!match||!['director','manager'].includes(actor.role))return null;
 const term=normalize(match[1]);
 if(!term)return null;
 const tables=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('work_catalog_edits','work_catalog_access')").all<{name:string}>();
 const has=(table:string)=>tables.results.some(r=>r.name===table);
 const grants=actor.role==='manager'&&has('work_catalog_access')?(await db.prepare('SELECT company FROM work_catalog_access WHERE manager=?').bind(actor.id.replace(/^tg-/,'')).all<{company:string}>()).results:[];
 const allowed=new Set(grants.map(r=>r.company));
 const edits=has('work_catalog_edits')?(await db.prepare('SELECT company,fields FROM work_catalog_edits').all<{company:string;fields:string}>()).results:[];
 const updated=new Map(edits.map(e=>[e.company,JSON.parse(e.fields)]));
 const hits=catalogs.flatMap(c=>c.rows.flatMap((base,index)=>{
  const key=c.route+'-'+index;
  if(actor.role!=='director'&&!allowed.has(key))return [];
  const row={...base,...updated.get(key)};
  return normalize(row.name).includes(term)?[{key,row,title:c.title}]:[];
 }));
 if(!hits.length&&!/(?:компанию|поставщика|организацию|карточку)/iu.test(query))return null;
 if(!hits.length)return {action:'clarify',answer:'В доступных справочниках стекла и металлических дверей по названию «'+match[1]+'» совпадений нет.'};
 if(hits.length>1)return {action:'clarify',answer:'Найдено несколько компаний. Уточните полное название: '+hits.slice(0,6).map(h=>h.row.name).join(', ')+'.'};
 const {row,key,title}=hits[0];
 return {action:'catalog-found',catalogKey:key,answer:[row.name+' уже есть в разделе «'+title+'».',row.phone,row.email,match[2]?'Что добавить в карточку? Откройте её и выберите нужное поле или прикрепите документ.':''].filter(Boolean).join('\n')};
}
