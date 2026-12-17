import {Denied,type Actor} from './model.ts';
import {procurementSuppliers,saveProcurementSupplier,supplierTable} from './procurement-suppliers.ts';

export async function supplierContactCommand(db:D1Database,actor:Actor,query:string){
 const inn=query.match(/инн\s*[:№]?\s*((?:\d[ -]*){10,12})(?!\d)/i)?.[1].replace(/\D/g,'');
 if(!inn||![10,12].includes(inn.length)||!/телефон|почт/i.test(query)||/отправ|перешл|удали|не\s+(?:меня|измен|сохра|запол|обнов)/i.test(query))return null;
 if(!['director','accountant'].includes(actor.role))throw new Denied(403,'Справочник поставщиков недоступен для этой роли.');
 await supplierTable(db,'supplier');
 const matches=(await procurementSuppliers(db,'supplier')).filter(row=>row.inn===inn);
 if(matches.length!==1)return {action:'clarify',answer:matches.length?'Найдено несколько карточек с этим ИНН. Выберите поставщика в справочнике.':'В разделе «Поставщики» нет карточки с ИНН '+inn+'. Проверьте номер.'};
 const row=matches[0];
 const phone=query.match(/телефон[а-я]*\s*[:—-]?\s*((?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2})(?!\d)/i)?.[1];
 const update=/(?:заполн|добав|запиш|запис|сохрани|обнов|измен|поменя|внес|укаж)/i.test(query);
 if(update&&!phone)return {action:'clarify',answer:'Для обновления укажите новый номер после слова «телефон». Карточка: '+row.name+'.'};
 const answer=[row.name+' · ИНН '+inn+'.'];
 if(phone&&update){
  const normalized='+7'+phone.replace(/\D/g,'').slice(1);
  if(row.phone!==normalized)await saveProcurementSupplier(db,'supplier',{...row,phone:normalized});
  answer.push('Телефон сохранён: '+normalized+'.');
 }else if(/телефон/i.test(query))answer.push(row.phone?'Телефон: '+row.phone+'.':'Телефон в карточке не указан.');
 if(/почт/i.test(query))answer.push(row.email?'Почта: '+row.email+'.':'Электронная почта в карточке не указана.');
 return {action:update?'supplier-contact-update':'supplier-contact',answer:answer.join(' ')};
}
