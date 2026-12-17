import {Denied} from './model.ts';
export const labels={metal:'Алюминий и материалы',glass:'Стеклопакеты',hardware:'Фурнитура',paint:'Покраска',factory:'Производство',delivery:'Доставка',installation:'Монтаж',overhead:'Накладные расходы',vat:'НДС за вычетом входного',tax:'Налог на прибыль и прочие налоги'};
export type Item=keyof typeof labels;
export const items=Object.keys(labels) as Item[];
export type Amounts=Record<Item,number>;
export const sourceKeys={expense_material:'metal',expense_glass:'glass',expense_paint:'paint',expense_production:'factory'} as const;
export type Sources=Partial<Record<Item,number>>;
export type Sheet={id:string;revision:number;basis:string;amounts:Amounts;final:boolean;at:number};
type Deal={id:string;title:string;contract:number;cost:number};
export function calculate(contract:number,a:Amounts){
 const direct=items.slice(0,7).reduce((s,k)=>s+a[k],0);
 const cost=direct+a.overhead;
 const net=contract>0?contract-cost-a.vat-a.tax:null;
 return {direct,cost,net,margin:net===null?null:net*100/contract};
}
export function objectCosts(o:Deal,docs:Sources,sheet?:Sheet){
 const contract=Math.round(o.contract*100),legacy=Math.round(o.cost*100);
 const basis=[contract,legacy,...items.map(k=>docs[k]??0)].join('/');
 const status=!sheet?'Нет расчёта':sheet.basis!==basis?'Нужна сверка':sheet.final?'Сверено':'Черновик';
 return {id:o.id,title:o.title,contract,legacy,docs,basis,sheet,status,result:sheet?calculate(contract,sheet.amounts):null};
}
export type CostRow=ReturnType<typeof objectCosts>;
export function saveSheet(row:CostRow,b:Record<string,unknown>):Sheet{
 if(b.revision!==(row.sheet?.revision??0)||b.basis!==row.basis)throw new Denied(409,'Данные изменились. Обновите сводку и заново откройте расчёт.');
 const a=b.amounts as Amounts;
 if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==items.length||items.some(k=>!Number.isSafeInteger(a[k])||Math.abs(a[k])>1e13||(k!=='vat'&&a[k]<0))||typeof b.final!=='boolean')throw new Denied(400,'Проверьте суммы по всем статьям');
 const {cost}=calculate(row.contract,a);
 if(b.final&&(!row.contract||!cost||cost<Object.values(row.docs).reduce((n,v)=>n+v,0)))throw new Denied(400,'Для сверки нужен договор и себестоимость не ниже подтверждённых расходов');
 return {id:row.id,revision:(row.sheet?.revision??0)+1,basis:row.basis,amounts:a,final:b.final,at:Date.now()};
}
