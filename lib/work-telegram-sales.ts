import type {InquiryState} from './inquiries.ts';

export type Lead={id:string;receipt:string;at:string;name:string;username:string;text:string;files:number};

export const salesFeedUrl=process.env.P1_SALES_FEED_URL||'https://example.invalid/api/secretary/sales-feed';

export async function telegramSalesLeads(key:string){
 const response=await fetch(salesFeedUrl,{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000),redirect:'error'});
 if(!response.ok)throw new Error('Telegram sales feed unavailable');
 const data=await response.json() as {leads:Lead[]};
 if(!Array.isArray(data.leads)||data.leads.length>500)throw new Error('Invalid Telegram sales feed');
 return data.leads;
}

export function mergeTelegramSales(state:InquiryState,leads:Lead[],managerIds:string[]=[]){
 const inquiries=state.inquiries??=[];
 const managers=[...new Set(managerIds)].sort();
 const workload=new Map(managers.map(id=>[id,inquiries.filter(i=>i.managerId===id&&!i.orderId&&i.status!=='Отказ').length]));
 const ids=new Set(inquiries.map(row=>row.id));
 const receipts=new Set(inquiries.filter(i=>i.createdBy==='telegram-secretary').map(i=>i.source));
 let count=0;
 for(const lead of leads){
  if(inquiries.length>=2000||!lead||typeof lead.id!=='string'||!/^[a-f0-9-]{36}$/i.test(lead.id)||ids.has(lead.id)||typeof lead.text!=='string'||typeof lead.name!=='string'||typeof lead.username!=='string'||typeof lead.receipt!=='string'||!/^[СC]-[A-F0-9]{8}$/.test(lead.receipt)||!Number.isFinite(Date.parse(lead.at)))continue;
  const username=/^[a-z0-9_]{5,32}$/i.test(lead.username)?'@'+lead.username:'';
  const contact=lead.text.match(/(?:телефон|номер|звоните|позвоните)[ :—-]*([+]?\d[\d ().-]{7,18}\d)/iu)?.[1]||'';
  const phone=/^\d{7,15}$/.test(contact.replace(/\D/g,''))?contact:'';
  const source='Telegram · '+lead.receipt;
  if(receipts.has(source))continue;
  receipts.add(source);
  const managerId=managers.reduce((best,id)=>!best||workload.get(id)!<workload.get(best)!?id:best,'');
  if(managerId)workload.set(managerId,workload.get(managerId)!+1);
  inquiries.push({id:lead.id,client:[lead.name.trim(),username].filter(Boolean).join(' ').slice(0,160)||'Клиент Telegram',phone,source,subject:(lead.text.trim()||'Вложение из Telegram').slice(0,500),status:'Новое',callback:'',managerId,autoRouted:true,createdBy:'telegram-secretary',createdAt:lead.at,updatedAt:lead.at,revision:1,creationKey:source,history:[{id:lead.id,at:lead.at,actorId:'telegram-secretary',actorName:'Telegram',text:lead.text.slice(0,3200)+(lead.files?' · Вложений в исходной заявке: '+lead.files:'')}]});
  ids.add(lead.id);
  count++;
 }
 return count;
}
