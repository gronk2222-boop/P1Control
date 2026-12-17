import {moscowDay,type SalesStage} from './workflow-shared.ts';
export const inquiryStatuses=['Новое','Думает','Перезвонить','Не дозвонились','Отказ','В сделке'] as const;
export type InquiryStatus=typeof inquiryStatuses[number];
export type InquiryEvent={social?:{hash:string;names:string[]};mail?:{from:string;mid:string;topic:string;hash:string;names:string[]};id:string;at:string;actorId:string;actorName:string;text:string};
export type Inquiry={takenAt?:string;takenBy?:string;autoRouted?:boolean;id:string;client:string;phone:string;source:string;subject:string;status:InquiryStatus;callback:string;managerId:string;createdBy:string;createdAt:string;updatedAt:string;revision:number;history:InquiryEvent[];orderId?:string;salesStage?:SalesStage;stageTaskId?:string;creationKey:string};
export type InquiryRow=Omit<Inquiry,'creationKey'|'stageTaskId'>&{
 managerName:string;
 stageTask?:{title:string;due:string;assigneeName:string;status:'open'|'in_progress'|'review'|'done'|'cancelled'};
};
export function inquirySalesStage(inquiry: Pick<Inquiry,'status'|'salesStage'>): SalesStage {
 return inquiry.status === 'Отказ' ? 'Отказ' : inquiry.salesStage ?? 'Новая заявка';
}
export function phoneKey(value:string){const digits=value.replace(/\D/g,'');return digits.length===11&&digits[0]==='8'?'7'+digits.slice(1):digits.length===10?'7'+digits:digits;}
export function inquiryMatches(row:{client:string;phone:string;source:string;subject:string},query:string){const q=query.trim().toLowerCase();if(!q)return true;const digits=query.replace(/\D/g,'');return [row.client,row.phone,row.source,row.subject].some(v=>v.toLowerCase().includes(q))||digits.length>=3&&(phoneKey(row.phone).includes(phoneKey(query))||row.phone.replace(/\D/g,'').includes(digits));}
export const needsCallback=(status:string)=>['Думает','Перезвонить','Не дозвонились'].includes(status);

export type CallbackPeriod = 'Все' | 'На сегодня' | 'Просроченные' | 'Без срока';

export function matchesCallbackPeriod(inquiry: InquiryRow, period: CallbackPeriod, now = new Date()) {
  if (period === 'Все') return true;
  if (inquiry.orderId || inquiry.status === 'В сделке' || inquiry.status === 'Отказ') return false;
  const deadline = Date.parse(inquiry.callback);
  if (period === 'Без срока') return !Number.isFinite(deadline);
  if (!Number.isFinite(deadline)) return false;
  if (period === 'Просроченные') return deadline < now.getTime();
  return moscowDay(new Date(deadline)) === moscowDay(now);
}
