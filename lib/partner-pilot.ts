import {Denied} from './model.ts';
import {salesStages} from './workflow-shared.ts';

export async function ensurePartnerDeals(db:D1Database){
 await db.prepare('CREATE TABLE IF NOT EXISTS work_partner_pilot_deals (organization TEXT NOT NULL,id TEXT NOT NULL,title TEXT NOT NULL,stage TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(organization,id))').run();
}

export async function phoenixPilot(db:D1Database,body?:Record<string,unknown>){
 const organization='phoenix';
 await ensurePartnerDeals(db);
 if(body){
  const {id,title,stage,revision}=body;
  if(typeof id!=='string'||!(/^\w{8}-[\w-]{27}$/.test(id)||revision!==0&&/^tg-\d+$/.test(id))||typeof title!=='string'||!title.trim()||title.length>160||!salesStages.some(item=>item===stage)||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0)throw new Denied(400,'Проверьте название и этап сделки');
  const result=revision===0
   ?await db.prepare('INSERT OR IGNORE INTO work_partner_pilot_deals VALUES(?,?,?,?,1)').bind(organization,id,title.trim(),stage).run()
   :await db.prepare('UPDATE work_partner_pilot_deals SET title=?,stage=?,revision=revision+1 WHERE organization=? AND id=? AND revision=?').bind(title.trim(),stage,organization,id,revision).run();
  if(!result.meta.changes)throw new Denied(409,'Сделка изменилась. Откройте кабинет заново.');
 }
 const {results:deals}=await db.prepare('SELECT id,title,stage,revision FROM work_partner_pilot_deals WHERE organization=? ORDER BY rowid DESC').bind(organization).all();
 return {name:'ООО «Феникс»',contact:'Роман',phone:'+7 000 000-00-02',deals};
}
