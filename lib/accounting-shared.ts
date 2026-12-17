import {csvText} from './csv-export.ts';
export const accountingFolders={act:'Акты с заказчиками',contract:'Договоры с заказчиками',realization:'Реализация по ТД',payable:'Счета на оплату'} as const;
export type AccountingKind=keyof typeof accountingFolders;
export type AccountingStaff={id:string;name:string;phone:string;position:string;duty:'chief'|'deputy';telegramId:string|null;status:'pending'|'active'|'revoked';revision:number};
export type AccountingRecord={id:string;kind:'act'|'contract'|'payable';number:string;date:string;counterparty:string;orderId:string;amount:number;due:string;description:string;status:'draft'|'signed'|'registered'|'approved'|'paid'|'rejected';paymentReference:string;paidAt:string;revision:number;createdAt:string;updatedAt:string;updatedBy:string};
export type AccountingFile={id:string;kind:AccountingKind;recordId:string;name:string;mime:string;size:number;createdAt:string};
export type AccountingData={requests:Awaited<ReturnType<typeof import('./corporate-mail.ts').supplierRequestHistory>>;objects:import('./accounting-object.ts').AccountingObject[];staff:AccountingStaff[];me:AccountingStaff|null;isOwner:boolean;records:AccountingRecord[];files:AccountingFile[];orders:{id:string;title:string;client:string;contract:number;paid:number;balance:number;revision:number;stage:string}[];candidates:{telegramId:string;name:string;username:string;role:string;status:string}[];fileStorage:boolean};
export const accountingStatuses:Record<string,string>={draft:'Черновик',signed:'Подписан',registered:'На согласовании',approved:'Согласован',paid:'Оплачен',rejected:'Отклонён'};
export function realizationRows(rows:AccountingData['orders']){
 return [['Объект','Заказчик','Сумма договора, ₽','Поступило, ₽','Остаток, ₽','Этап'],...rows.map(r=>[r.title,r.client,r.contract,r.paid,r.balance,r.stage])];
}
export function accountingCsv(rows:AccountingData['orders']){return csvText(realizationRows(rows))}
