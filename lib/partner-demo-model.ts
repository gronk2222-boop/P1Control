export const demoItems = {
 profile: {name:'Алюминиевый профиль ДЕМО',unit:'шт.',initial:4,perWindow:2,minor:125000},
 glass: {name:'Стеклопакет ДЕМО',unit:'шт.',initial:2,perWindow:1,minor:410000},
 window: {name:'Оконный блок ДЕМО',unit:'шт.',initial:0,perWindow:0,minor:1250000},
};
export type DemoItem=keyof typeof demoItems;
const materials=['profile','glass'] as const;
export const demoStages={
 lead:{title:'Новая заявка',action:'Квалифицировать заявку'},
 qualified:{title:'Квалификация',action:'Создать сделку и заказ'},
 ordered:{title:'Заказ оформлен',action:'Выпустить счёт и договор'},
 documented:{title:'Документы выпущены',action:'Отметить учебную оплату'},
 paid:{title:'Учебная оплата',action:'Проверить склад и закупку'},
 inbound:{title:'Материалы в пути',action:'Принять поставку и зарезервировать'},
 reserved:{title:'Материалы в резерве',action:'Запустить производство'},
 production:{title:'В производстве',action:'Выпустить изделия'},
 ready:{title:'Готов к отгрузке',action:'Подготовить доставку'},
 shipping:{title:'Ожидает отгрузки',action:'Подтвердить отгрузку'},
 shipped:{title:'Отгружен',action:'Повторить событие отгрузки'},
};
export type DemoStage=keyof typeof demoStages;
export type DemoDocumentKind='order'|'invoice'|'contract'|'purchase'|'receipt'|'reserve'|'work'|'inbound'|'delivery'|'invoiceTax';
export const demoDocumentKinds:Record<DemoDocumentKind,{title:string;prefix:string}>={
 order:{title:'Заказ клиента',prefix:'ЗК'},invoice:{title:'Счёт на оплату',prefix:'СЧ'},
 contract:{title:'Договор поставки',prefix:'ДГ'},purchase:{title:'Заказ поставщику',prefix:'ЗП'},
 receipt:{title:'Приход материалов',prefix:'ПР'},reserve:{title:'Резерв материалов',prefix:'РЗ'},
 work:{title:'Производственный заказ',prefix:'ПЗ'},inbound:{title:'Входящая логистика',prefix:'ВЛ'},
 delivery:{title:'Отгрузка и доставка',prefix:'ОЛ'},invoiceTax:{title:'Счёт-фактура',prefix:'СФ'},
};
export type DemoLine={item:DemoItem;quantity:number;unitMinor?:number};
export type DemoDocument={
 id:string;kind:DemoDocumentKind;status:string;at:string;lines:DemoLine[];
 subtotalMinor?:number;taxMinor?:number;totalMinor?:number;related:string[];
};
export type DemoOrder={
 id:string;customer:string;project:string;quantity:number;stage:DemoStage;
 documents:Partial<Record<DemoDocumentKind,DemoDocument>>;
 events:{at:string;label:string;actor:string}[];
 reserved:DemoLine[];
 paidMinor:number;sourceInquiry?:string;
};
type Movement={order:string;item:DemoItem;stock:number;reserve:number;at:string;reason:string};
export type DemoState={schema:1;orders:DemoOrder[];movements:Movement[]};
export type DemoInput={customer:string;project:string;quantity:number;sourceInquiry?:string};

export class DemoConflict extends Error {}
export function demoStock(state:DemoState){
 const rows=Object.entries(demoItems).map(([id,item])=>({id:id as DemoItem,name:item.name,unit:item.unit,onHand:item.initial,reserved:0,available:0}));
 for(const row of rows){
  for(const move of state.movements)if(move.item===row.id){row.onHand+=move.stock;row.reserved+=move.reserve;}
  row.available=row.onHand-row.reserved;
 }
 return rows;
}
export function createDemoLead(state:DemoState,input:DemoInput,at:string,actor:string):DemoOrder{
 if(input.sourceInquiry){
  const existing=state.orders.find(order=>order.sourceInquiry===input.sourceInquiry);
  if(existing)return existing;
 }
 if(state.orders.length>=100)throw new DemoConflict('Достигнут лимит учебных заявок');
 const seq=String(state.orders.length+1).padStart(3,'0');
 const order:DemoOrder={id:'ДЕМО-'+seq,...input,stage:'lead',documents:{},reserved:[],paidMinor:0,
  events:[{at,label:'Зарегистрирована учебная заявка',actor}]};
 state.orders.unshift(order);
 return order;
}
function goods(order:DemoOrder):DemoLine[]{return [{item:'window',quantity:order.quantity,unitMinor:demoItems.window.minor}];}
function document(order:DemoOrder,kind:DemoDocumentKind,at:string,status:string,lines:DemoLine[],related:DemoDocumentKind[]=[]){
 const prior=order.documents[kind];
 if(prior)return prior;
 const links=related.flatMap(key=>order.documents[key]?.id?[order.documents[key]!.id]:[]);
 const record:DemoDocument={id:'ДЕМО-'+demoDocumentKinds[kind].prefix+'-'+order.id.slice(-3),kind,status,at,lines,related:links};
 if(lines.length&&lines.every(line=>line.unitMinor!==undefined)){
  record.subtotalMinor=lines.reduce((sum,line)=>sum+(line.unitMinor??0)*line.quantity,0);
  record.taxMinor=Math.round(record.subtotalMinor*22/100);
  record.totalMinor=record.subtotalMinor+record.taxMinor;
 }
 order.documents[kind]=record;
 return record;
}
function movement(state:DemoState,order:DemoOrder,line:DemoLine,stock:number,reserve:number,at:string,reason:string){
 state.movements.push({order:order.id,item:line.item,stock,reserve,at,reason});
}
function reserveMaterials(state:DemoState,order:DemoOrder,lines:DemoLine[],at:string){
 for(const line of lines){
  if(line.quantity===0)continue;
  const prior=order.reserved.find(item=>item.item===line.item);
  if(prior)prior.quantity+=line.quantity;
  else order.reserved.push({...line});
  movement(state,order,line,0,line.quantity,at,'Резерв сырья');
 }
}
function queueWork(order:DemoOrder,at:string){
 document(order,'reserve',at,'Активен',order.reserved.map(line=>({...line})),['order','receipt']);
 document(order,'work',at,'В очереди',goods(order).map(({item,quantity})=>({item,quantity})),['order','reserve']);
 order.stage='reserved';
}
export function advanceDemoOrder(state:DemoState,order:DemoOrder,expected:DemoStage,at:string,actor:string){
 if(order.stage==='shipped'&&(expected==='shipping'||expected==='shipped'))return {replay:true};
 if(order.stage!==expected)throw new DemoConflict('Сценарий уже изменился. Обновите карточку.');
 let label:string;
 switch(order.stage){
  case 'lead':
   order.stage='qualified';label='Уточнены потребность и количество изделий';break;
  case 'qualified':
   document(order,'order',at,'Подтверждён',goods(order));
   order.stage='ordered';label='Открыта сделка и оформлен заказ клиента';break;
  case 'ordered':
   document(order,'invoice',at,'Ожидает учебной оплаты',goods(order),['order']);
   document(order,'contract',at,'Учебный образец',goods(order),['order','invoice']);
   order.stage='documented';label='Оформлены тестовый счёт и договор';break;
  case 'documented':
   order.paidMinor=order.documents.invoice!.totalMinor!;
   order.documents.invoice!.status='Оплачено в демо';
   order.stage='paid';label='Отмечена имитация оплаты';break;
  case 'paid': {
   const stock=demoStock(state);
   const demand=materials.map(item=>({item,quantity:demoItems[item].perWindow*order.quantity}));
   const available=demand.map(line=>({...line,quantity:Math.min(line.quantity,stock.find(row=>row.id===line.item)!.available)}));
   reserveMaterials(state,order,available,at);
   const shortage=demand.map((line,index)=>({...line,quantity:line.quantity-available[index].quantity,unitMinor:demoItems[line.item].minor})).filter(line=>line.quantity>0);
   if(shortage.length){
    document(order,'purchase',at,'Ожидает прихода',shortage,['order']);
    document(order,'inbound',at,'В пути',shortage.map(({item,quantity})=>({item,quantity})),['purchase']);
    order.stage='inbound';label='Склад проверен. Доступное сырьё в резерве, дефицит закуплен';
   }else{
    queueWork(order,at);label='Склад проверен. Все материалы зарезервированы';
   }
   break;
  }
  case 'inbound': {
   const purchase=order.documents.purchase!;
   const incoming=purchase.lines.map(({item,quantity})=>({item,quantity}));
   for(const line of incoming)movement(state,order,line,line.quantity,0,at,'Приход поставки');
   reserveMaterials(state,order,incoming,at);
   document(order,'receipt',at,'Принят',incoming,['purchase','inbound']);
   purchase.status='Принят полностью';
   order.documents.inbound!.status='Доставлено';
   queueWork(order,at);label='Поставка принята. Сырьё поступило на склад и в резерв';break;
  }
  case 'reserved':
   for(const line of order.reserved)movement(state,order,line,-line.quantity,-line.quantity,at,'Списание сырья в производство');
   order.reserved=[];
   order.documents.reserve!.status='Использован';
   order.documents.work!.status='В работе';
   order.stage='production';label='Производство запущено, сырьё списано';break;
  case 'production':
   movement(state,order,goods(order)[0],order.quantity,order.quantity,at,'Выпуск и резерв готовых изделий');
   order.documents.work!.status='Завершён';
   order.stage='ready';label='Готовые изделия выпущены и зарезервированы к отгрузке';break;
  case 'ready':
   document(order,'delivery',at,'К отгрузке',goods(order).map(({item,quantity})=>({item,quantity})),['order','work']);
   order.stage='shipping';label='Сформировано задание исходящей доставки';break;
  case 'shipping':
   movement(state,order,goods(order)[0],-order.quantity,-order.quantity,at,'Отгрузка готовых изделий');
   order.documents.delivery!.status='Отгружено';
   document(order,'invoiceTax',at,'Учебный образец',goods(order),['order','invoice','delivery']);
   order.stage='shipped';label='Отгрузка проведена. Тестовый счёт-фактура сформирован автоматически';break;
  default: throw new DemoConflict('Нет доступного перехода');
 }
 order.events.push({at,label,actor});
 return {replay:false};
}
export function seedPartnerDemo():DemoState{
 const state:DemoState={schema:1,orders:[],movements:[]};
 let time=Date.UTC(2026,11,19,7);
 const at=()=>new Date(time+=11*60000).toISOString();
 const actor='Учебный руководитель';
 for(const [customer,project,quantity,stage] of [
  ['ДЕМО · Сосновый квартал','Панорамное остекление',6,'shipped'],
  ['ДЕМО · Северный двор','Входная группа павильона',5,'inbound'],
  ['ДЕМО · Тихая гавань','Окна мастерской',3,'production'],
  ['ДЕМО · Белый берег','Остекление веранды',4,'ready'],
  ['ДЕМО · Садовый проезд','Окна гостевого дома',2,'qualified'],
 ] as const){
  const order=createDemoLead(state,{customer,project,quantity},at(),actor);
  while(order.stage!==stage)advanceDemoOrder(state,order,order.stage,at(),actor);
 }
 const opening=at();
 state.movements.push(
  {order:'',item:'profile',stock:2,reserve:0,at:opening,reason:'Учебный приход свободного остатка'},
  {order:'',item:'glass',stock:1,reserve:0,at:opening,reason:'Учебный приход свободного остатка'},
 );
 return state;
}
