import {demoItems,demoDocumentKinds,type DemoLine,type DemoState} from './partner-demo-model.ts';

export const partnerCaseId='ДЕМО-001';
export const partnerInquiryId='fd29ef2a-0e61-4c70-91cb-12d1178a676a';
export const partnerCaseVersion=2;
export const demoWorkshop='П1 Демо · производство';
export const demoSupplier='ДЕМО · АлюмКомплект Учебный';
export const demoCarrier='ДЕМО · Транспортная служба Макет';
export const demoCrew='ДЕМО · Монтажная бригада Маяк';
export const demoAddress='ДЕМО · город Макетный, проспект Образцовый, 6';

export const caseAreas={
 sales:'Продажи',engineering:'Инженеры',purchase:'Материалы и закупки',
 stock:'Склад',production:'Цех',accounting:'Бухгалтерия',logistics:'Логистика',installation:'Монтаж объектов',
} as const;
export type CaseArea=keyof typeof caseAreas;
export type CaseDocument={
 id:string;title:string;at:string;status:string;area:CaseArea;
 parties:{role:string;name:string}[];lines:DemoLine[];description:string;
 related:string[];totalMinor?:number;taxMinor?:number;
};
export type CaseMovement={
 id:string;sku:string;item:string;unit:string;at:string;quantity:number;document:string;description:string;orderId:string;
};
export type PartnerCase={
 id:string;inquiryId:string;client:string;object:string;address:string;status:string;quantity:number;
 documents:CaseDocument[];movements:CaseMovement[];events:{at:string;area:CaseArea;description:string;actor:string}[];
};

export function buildPartnerCase(state:DemoState):PartnerCase{
 const order=state.orders.find(row=>row.id===partnerCaseId);
 if(!order||order.stage!=='shipped')throw new Error('Missing completed partner demo order');
 const {order:job,invoice,contract,purchase,receipt,reserve,work,inbound,delivery,invoiceTax}=order.documents;
 if(!job||!invoice||!contract||!purchase||!receipt||!reserve||!work||!inbound||!delivery||!invoiceTax)
  throw new Error('Missing partner demo order documents');
 const documents:CaseDocument[]=[];
 const stamp=(at:string,minutes:number)=>new Date(Date.parse(at)+minutes*60000).toISOString();
 const consumedAt=state.movements.find(move=>move.order===order.id&&move.item==='profile'&&move.stock<0)?.at??work.at;
 const producedAt=state.movements.find(move=>move.order===order.id&&move.item==='window'&&move.stock>0)?.at??delivery.at;
 const number=(prefix:string)=>'ДЕМО-'+prefix+'-001';
 const buyer=[{role:'Исполнитель',name:demoWorkshop},{role:'Заказчик',name:order.customer}];
 const seller=[{role:'Поставщик',name:demoSupplier},{role:'Покупатель',name:demoWorkshop}];
 const transportIn=[...seller,{role:'Перевозчик',name:demoCarrier}];
 const transportOut=[...buyer,{role:'Перевозчик',name:demoCarrier}];
 const fabrication=[{role:'Цех',name:demoWorkshop},{role:'Инженер ПТО',name:'Учебный инженер'}];
 function add(id:string,title:string,area:CaseArea,at:string,status:string,parties:CaseDocument['parties'],lines:DemoLine[],description:string,related:string[],amount?:{totalMinor?:number;taxMinor?:number}){
  documents.push({id,title,area,at,status,parties,lines,description,related,
   ...(amount?.totalMinor!==undefined?{totalMinor:amount.totalMinor,taxMinor:amount.taxMinor}:{})});
  return id;
 }
 const calc=add(number('РС'),'Первичный расчёт', 'sales',stamp(job.at,-6),'Ручной учебный расчёт',buyer,job.lines,
  '6 алюминиевых оконных блоков по 12 500 ₽ без НДС. Учебный НДС 22%. Размер блока 1200 × 1400 мм.',[],job);
 const quote=add(number('КП'),'Коммерческое предложение','sales',stamp(job.at,-3),'Условно отправлено в чате CRM',buyer,job.lines,
  'Изготовление шести оконных блоков, доставка на учебный объект. Оплата по учебному счёту перед запуском.',[calc],job);
 add(job.id,demoDocumentKinds.order.title,'sales',job.at,'Выиграна · передана в исполнение',buyer,job.lines,
  'Сделка сформирована из входящей заявки. Согласованы габариты, количество и адрес.',[quote],job);
 add(contract.id,demoDocumentKinds.contract.title,'sales',contract.at,'Заключён · отправка по ЭДО имитирована',buyer,contract.lines,
  'Изготовление и поставка шести оконных блоков. Полная учебная предоплата, сдача на площадке заказчика.',[job.id,quote],contract);
 add(invoice.id,demoDocumentKinds.invoice.title,'accounting',invoice.at,'Учебная оплата зарегистрирована',buyer,invoice.lines,
  'Сумма к учебной оплате по договору. Условное поступление отражено в карточке сделки.',[contract.id,job.id],invoice);
 const spec=add(number('СП'),'Спецификация ПТО','engineering',stamp(purchase.at,-4),'Проверена · передана в закупки',fabrication,reserve.lines,
  '6 блоков 1200 × 1400 мм, профиль 2 шт. и стеклопакет 1 шт. на блок. Склад покрывает часть потребности.',[job.id,calc]);
 const vendorBill=add(number('СПС'),'Счёт поставщика','purchase',stamp(purchase.at,-1),'Учебно оплачен',seller,purchase.lines,
  'Счёт на недостающее сырьё по спецификации. Материалы зарезервированы под этот заказ.',[spec],purchase);
 add(purchase.id,demoDocumentKinds.purchase.title,'purchase',purchase.at,'Поставка принята полностью',seller,purchase.lines,
  'Заказ на недостающий профиль и стеклопакеты с поставкой на учебный склад.',[spec,vendorBill,job.id],purchase);
 add(inbound.id,'ТТН входящей поставки','logistics',inbound.at,'Доставлено на склад',transportIn,inbound.lines,
  'Маршрут: учебный склад поставщика → П1 Демо. Груз принят без расхождений.',[purchase.id,vendorBill]);
 const vendorUpd=add(number('УПДП'),'УПД поставщика','purchase',receipt.at,'Принят к учебному учёту',seller,purchase.lines,
  'Передача материала на склад и основание учебного оприходования по заказу.',[inbound.id,vendorBill],purchase);
 add(number('СФП'),'Счёт-фактура поставщика','accounting',receipt.at,'Получен · учтён в демо',seller,purchase.lines,
  'Учебный входящий НДС связан со счётом и первичным документом поставщика.',[vendorUpd,vendorBill],purchase);
 add(receipt.id,demoDocumentKinds.receipt.title,'stock',receipt.at,'Оприходовано и списано в заказ',seller,receipt.lines,
  'Материал принят по входящей ТТН и УПД. Партия целиком списана в производство.',[spec,purchase.id,vendorUpd,inbound.id]);
 add(reserve.id,demoDocumentKinds.reserve.title,'stock',reserve.at,'Резерв использован полностью',fabrication,reserve.lines,
  'Резерв исходного остатка и закупленной партии. Списание проведено в производственный заказ.',[receipt.id,spec]);
 add(work.id,demoDocumentKinds.work.title,'production',producedAt,'Выпуск завершён',fabrication,work.lines,
  'Профиль и стеклопакеты списаны, шесть оконных блоков выпущены и зарезервированы до передачи перевозчику.',[spec,reserve.id]);
 add(delivery.id,'Заявка на доставку','logistics',delivery.at,'Отгружено · доставлено на объект',transportOut,delivery.lines,
  'Маршрут: П1 Демо → '+demoAddress+'. Готовые изделия переданы перевозчику по ТТН.',[job.id,work.id]);
 const ttn=add(number('ТТНИ'),'ТТН исходящей доставки','logistics',invoiceTax.at,'Доставка подтверждена',transportOut,delivery.lines,
  'Шесть оконных блоков переданы заказчику. Получение подтверждено в учебном рейсе.',[delivery.id,work.id]);
 const upd=add(number('УПДИ'),'УПД отгрузки','accounting',invoiceTax.at,'Оформлен по факту отгрузки',buyer,invoiceTax.lines,
  'Количество и сумма отгрузки соответствуют договору и исходящей ТТН.',[ttn,contract.id],invoiceTax);
 add(invoiceTax.id,'Счёт-фактура клиента','accounting',invoiceTax.at,'Сформирован автоматически · один экземпляр',buyer,invoiceTax.lines,
  'Документ выпущен при проведении отгрузки. Повторный запуск досева сохраняет тот же номер.',[upd,ttn,invoice.id],invoiceTax);
 const mountAt=stamp(invoiceTax.at,16);
 add(number('МН'),'Заявка на монтаж','installation',mountAt,'Бригада назначена · на выезде',
  [...buyer,{role:'Монтаж',name:demoCrew}],delivery.lines,
  'После доставки бригада назначена на установку шести блоков. История заказа доступна во время выезда.',[ttn,upd,job.id]);

 // Keep the original synthetic ledger. Its reservation before the purchase comes from demo opening stock.
 const movements:CaseMovement[]=[];
 function movement(line:DemoLine,at:string,quantity:number,sku:string,document:string,description:string,orderId=partnerCaseId){
  const item=demoItems[line.item];
  movements.push({id:'partner-case-move-'+(movements.length+1),sku,item:item.name,unit:item.unit,at,quantity,document,description,orderId});
 }
 for(const line of reserve.lines){
  const bought=receipt.lines.find(item=>item.item===line.item)?.quantity??0;
  if(line.quantity>bought){
   const quantity=line.quantity-bought;
   const sku='ДЕМО-РЕЗ-'+line.item;
   movement(line,stamp(receipt.at,-3),quantity,sku,reserve.id,'Исходный складской остаток выделен в заказ');
   movement(line,consumedAt,-quantity,sku,work.id,'Расход резерва в производство');
  }
  if(bought){
   const sku='ДЕМО-ПАРТ-'+line.item;
   movement(line,receipt.at,bought,sku,receipt.id,'Приход от поставщика');
   movement(line,consumedAt,-bought,sku,work.id,'Расход закупленной партии в производство');
  }
 }
 movement(job.lines[0],producedAt,order.quantity,'ДЕМО-ГП',work.id,'Выпуск готовых изделий');
 movement(job.lines[0],invoiceTax.at,-order.quantity,'ДЕМО-ГП',ttn,'Отпуск готовых изделий в доставку');
 movement({item:'profile',quantity:28},receipt.at,28,'ДЕМО-СВОБ-ПР',number('ОСТ'),'Свободный остаток другого артикула','');
 movement({item:'glass',quantity:14},receipt.at,14,'ДЕМО-СВОБ-СТ',number('ОСТ'),'Свободный остаток другого артикула','');

 const events=documents.map(doc=>({at:doc.at,area:doc.area,description:doc.title+' · '+doc.status,actor:doc.parties[0].name}));
 events.push(
  {at:order.events[0].at,area:'sales',description:'Входящая заявка по остеклению шоурума',actor:order.customer},
  {at:stamp(invoice.at,4),area:'accounting',description:'Имитирована полная оплата по счёту '+invoice.id,actor:'Учебный бухгалтер'},
  {at:consumedAt,area:'stock',description:'Материалы списаны в производство. Остаток сырья по заказу 0',actor:demoWorkshop},
  {at:stamp(mountAt,3),area:'installation',description:'Бригада подтвердила выезд на объект',actor:demoCrew},
 );
 return {id:order.id,inquiryId:partnerInquiryId,client:order.customer,object:order.project,address:demoAddress,
  status:'Доставлен · монтажная бригада на выезде',quantity:order.quantity,documents,movements,
  events:events.sort((a,b)=>a.at.localeCompare(b.at))};
}
