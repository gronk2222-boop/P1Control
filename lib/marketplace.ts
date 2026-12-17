import {actors,Denied,log,seed,visible,type Actor,type Order,type State} from './model.ts';

export const constructionKinds = {windows:'Алюминиевые окна',portal:'Раздвижные порталы',facade:'Фасадное остекление',doors:'Входные группы',pergola:'Перголы'};
export const marketRegions = ['Москва','Московская область','Санкт-Петербург','Ленинградская область','Другой регион РФ'];
type MarketRequest = {id:string;creatorId:string;kind:string;region:string;quantity:number;area:number;due:string;status:'open'|'selected'|'withdrawn';revision:number;createdAt:string;selectedResponseId?:string;orderId?:string};
type MarketResponse = {id:string;requestId:string;actorId:string;amount:number;days:number;createdAt:string;status:'pending'|'selected'|'declined'};
type MarketStore = {requests:MarketRequest[];responses:MarketResponse[]};
export type MarketplaceState = State & {marketplace?:MarketStore;working?:boolean};

// Only the owner's isolated demo receives these fictional participants. This is
// not staff registration or a production membership mechanism.
export function hydrateDemoParticipants(state:State){
 for(const actor of actors.filter(a=>a.role==='customer'||a.role==='partner')){
  if(!state.actors.some(a=>a.id===actor.id))state.actors.push({...actor});
 }
}
function store(state:MarketplaceState):MarketStore {
 if(!state.marketplace)state.marketplace=state.working?{requests:[],responses:[]}:{requests:[
  {id:'B-1001',creatorId:'customer-a',kind:'windows',region:'Московская область',quantity:8,area:46,due:'2026-11-05',status:'open',revision:1,createdAt:'2026-10-23T04:00:00Z'},
  {id:'B-1002',creatorId:'customer-b',kind:'portal',region:'Санкт-Петербург',quantity:2,area:24,due:'2026-11-12',status:'open',revision:1,createdAt:'2026-10-23T03:00:00Z'},
  {id:'B-1003',creatorId:'manager-a',kind:'facade',region:'Москва',quantity:12,area:92,due:'2026-11-18',status:'open',revision:1,createdAt:'2026-10-23T02:00:00Z'}
 ],responses:[
  {id:'R-1001',requestId:'B-1001',actorId:'partner-a',amount:1150000,days:14,createdAt:'2026-10-23T04:01:00Z',status:'pending'},
  {id:'R-1002',requestId:'B-1001',actorId:'partner-b',amount:1280000,days:10,createdAt:'2026-10-23T04:02:00Z',status:'pending'}
 ]};
 return state.marketplace;
}
function access(a:Actor){if(!a.active||!['director','manager','customer','partner'].includes(a.role))throw new Denied();}
function manages(a:Actor,r:MarketRequest){return a.role==='director'||r.creatorId===a.id;}
function canSee(state:MarketplaceState,a:Actor,r:MarketRequest){
 if(manages(a,r))return true;
 return a.role==='partner'&&(r.status==='open'||store(state).responses.some(x=>x.requestId===r.id&&x.actorId===a.id));
}
function requestOf(state:MarketplaceState,a:Actor,id:unknown){
 const r=store(state).requests.find(x=>x.id===id);if(!r||!canSee(state,a,r))throw new Denied(404,'Заявка недоступна');return r;
}
function projectRequest(state:MarketplaceState,a:Actor,r:MarketRequest){
 const mine=manages(a,r),all=store(state).responses.filter(x=>x.requestId===r.id);
 const ownResponse=all.find(x=>x.actorId===a.id);
 const order=r.orderId?state.orders.find(o=>o.id===r.orderId):undefined;
 return {
  id:r.id,title:constructionKinds[r.kind as keyof typeof constructionKinds],kind:r.kind,region:r.region,quantity:r.quantity,area:r.area,due:r.due,status:r.status,revision:r.revision,createdAt:r.createdAt,
  own:r.creatorId===a.id,responseCount:all.length,canSelect:mine&&r.status==='open',canWithdraw:mine&&r.status==='open',canRespond:a.role==='partner'&&r.status==='open'&&!ownResponse,
  crmTransferred:!!r.orderId,...(order&&visible(a,order)?{crmOrderId:order.id}:{}),
  responses:all.filter(x=>mine||x.actorId===a.id).map(x=>({id:x.id,partnerName:state.actors.find(p=>p.id===x.actorId)?.name||(state.working?'Участник биржи':'Участник демо'),amount:x.amount,days:x.days,status:x.status,own:x.actorId===a.id}))
 };
}
export function marketplaceOverview(state:MarketplaceState,a:Actor){
 access(a);const s=store(state);const requests=s.requests.filter(r=>canSee(state,a,r));
 return {requests:requests.map(r=>projectRequest(state,a,r)),canCreate:['director','manager','customer'].includes(a.role),summary:{open:requests.filter(r=>r.status==='open').length,selected:requests.filter(r=>r.status==='selected').length,ownResponses:s.responses.filter(x=>x.actorId===a.id).length}};
}
function exact(body:Record<string,unknown>,keys:string[]){if(Object.keys(body).some(k=>!keys.includes(k)))throw new Denied(400,'В запросе есть недопустимые поля');}
function integer(v:unknown,min:number,max:number){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw new Denied(400,'Проверьте числовые значения');return v;}
function revision(r:MarketRequest,body:Record<string,unknown>){if(body.revision!==r.revision)throw new Denied(409,'Заявка изменилась. Обновите биржу.');if(r.status!=='open')throw new Denied(409,'Приём откликов завершён');}
export function executeMarketplace(state:MarketplaceState,a:Actor,action:string,body:Record<string,unknown>){
 access(a);const s=store(state);
 if(action==='market-create'){
  exact(body,['kind','region','quantity','area','due']);
  if(!['director','manager','customer'].includes(a.role))throw new Denied();
  if(typeof body.kind!=='string'||!Object.hasOwn(constructionKinds,body.kind)||!marketRegions.includes(String(body.region)))throw new Denied(400,'Выберите конструкцию и регион');
  const quantity=integer(body.quantity,1,10000),area=body.area;
  if(typeof area!=='number'||!Number.isFinite(area)||area<0.1||area>100000)throw new Denied(400,'Проверьте площадь');
  const due=String(body.due);if(!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due+'T12:00:00Z'))||new Date(due+'T12:00:00Z').toISOString().slice(0,10)!==due)throw new Denied(400,'Проверьте дату');
  if(s.requests.length>=50)throw new Denied(409,state.working?'Лимит первого рабочего контура: 50 заявок':'В демонстрации доступно до 50 заявок');
  const r:MarketRequest={id:'B-'+crypto.randomUUID().slice(0,8).toUpperCase(),creatorId:a.id,kind:body.kind,region:String(body.region),quantity,area:Math.round(area*100)/100,due,status:'open',revision:1,createdAt:new Date().toISOString()};
  s.requests.unshift(r);log(state,a,action,r.id,state.working?'Размещена заявка на бирже':'Размещена демонстрационная заявка на бирже');return projectRequest(state,a,r);
 }
 if(!['market-respond','market-select','market-withdraw'].includes(action))throw new Denied(404);
 const r=requestOf(state,a,body.requestId);
 if(action==='market-respond'){
  exact(body,['requestId','amount','days','revision']);if(a.role!=='partner'||r.creatorId===a.id)throw new Denied();revision(r,body);
  if(s.responses.some(x=>x.requestId===r.id&&x.actorId===a.id))throw new Denied(409,'Ваш отклик уже сохранён');
  if(s.responses.length>=200)throw new Denied(409,state.working?'Лимит первого рабочего контура: 200 откликов':'Достигнут лимит демонстрационных откликов');
  const amount=integer(body.amount,1,100000000),days=integer(body.days,1,365);
  s.responses.push({id:'R-'+crypto.randomUUID().slice(0,8).toUpperCase(),requestId:r.id,actorId:a.id,amount,days,createdAt:new Date().toISOString(),status:'pending'});r.revision++;
  log(state,a,action,r.id,'Добавлен отклик без отправки сообщений');return projectRequest(state,a,r);
 }
 if(!manages(a,r))throw new Denied();
 if(action==='market-withdraw'){
  exact(body,['requestId','revision']);revision(r,body);r.status='withdrawn';r.revision++;
  for(const x of s.responses.filter(x=>x.requestId===r.id))x.status='declined';
  log(state,a,action,r.id,'Приём откликов закрыт автором');return projectRequest(state,a,r);
 }
 exact(body,['requestId','responseId','revision']);revision(r,body);
 const response=s.responses.find(x=>x.id===body.responseId&&x.requestId===r.id&&x.status==='pending');if(!response)throw new Denied(404,'Отклик недоступен');
 if(!state.actors.some(x=>x.id===response.actorId&&x.active&&x.role==='partner'))throw new Denied(409,'Исполнитель недоступен');
 if(state.orders.length>=(state.working?100:50))throw new Denied(409,state.working?'Лимит первого рабочего контура: 100 объектов':'Достигнут лимит демонстрационных заказов CRM');
 const managers=state.actors.filter(x=>x.active&&x.role==='manager').sort((x,y)=>state.orders.filter(o=>o.managerId===x.id&&o.stage!=='Завершён').length-state.orders.filter(o=>o.managerId===y.id&&o.stage!=='Завершён').length);
 const manager=managers.find(x=>x.id===r.creatorId)||managers[0];if(!manager)throw new Denied(409,'Нет активного менеджера для передачи в CRM');
 const o:Order={...seed().orders[4],id:'D-'+crypto.randomUUID().slice(0,8).toUpperCase(),title:constructionKinds[r.kind as keyof typeof constructionKinds]+' · биржа',client:state.working?(state.actors.find(x=>x.id===r.creatorId)?.name||'Заказчик биржи'):'Вымышленный заказчик биржи',address:(state.working?'':'Демонстрационный объект · ')+r.region,managerId:manager.id,stage:'Новая заявка',due:r.due,quantity:r.quantity,area:r.area,system:constructionKinds[r.kind as keyof typeof constructionKinds],quote:response.amount,contract:0,paid:0,purchase:0,cost:0,source:'Биржа СПК · '+r.id+(state.working?'':' · демо'),revision:1,...(state.working?{engineerId:'',productionId:'',installerId:'',task:'',assembly:'',installation:'',report:'',readiness:0}:{})};
 state.orders.push(o);r.status='selected';r.selectedResponseId=response.id;r.orderId=o.id;r.revision++;
 for(const x of s.responses.filter(x=>x.requestId===r.id))x.status=x.id===response.id?'selected':'declined';
 state.notices.push({id:'market:'+r.id,orderId:o.id,recipientId:manager.id,text:`P1 CONTROL · ${o.id}: новая заявка с биржи. Откройте карточку в CRM.`,status:'simulation',at:new Date().toISOString()});state.notices=state.notices.slice(-100);
 log(state,a,action,r.id,'Исполнитель выбран; создана связанная заявка CRM');return projectRequest(state,a,r);
}
