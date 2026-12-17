export const salesStages = ['Новая заявка', 'Замер / ТЗ', 'Расчёт КП', 'КП отправлено', 'Согласование', 'Договор', 'Выиграна', 'Отказ'] as const;
export const executionStages = ['Не запущено', 'Проектирование', 'Закупки', 'Производство', 'Готово к отгрузке', 'Доставка', 'Монтаж', 'Приёмка', 'Завершено'] as const;
export type SalesStage = typeof salesStages[number];
export const salesStageActions = {
  'Новая заявка': 'Связаться с клиентом',
  'Замер / ТЗ': 'Согласовать замер и техническое задание',
  'Расчёт КП': 'Подготовить расчёт и КП',
  'КП отправлено': 'Получить обратную связь по КП',
  'Согласование': 'Согласовать условия заказа',
  'Договор': 'Проверить подписание договора и оплату',
  'Выиграна': 'Подготовить заказ к исполнению',
} as const;
export const inquirySalesStages = salesStages.filter(stage => stage !== 'Выиграна');
export const canHandleInquiryStage = (stage: SalesStage, role: string) =>
  (stage === 'Замер / ТЗ' && (role === 'engineer' || role === 'installer')) ||
  (stage === 'Расчёт КП' && role === 'engineer');
export type ExecutionStage = typeof executionStages[number];
export type WorkTask = {id:string; orderId:string; title:string; due:string; assigneeId:string; createdBy:string; status:'open'|'done'; result:string; revision:number; createdAt:string; completedAt?:string};
export const clientTypes = {individual:'Физлицо', company:'Юрлицо', unspecified:'Тип не указан'} as const;
export type ClientType = keyof typeof clientTypes;
export const contactChannels = {unspecified:'Не выбран', call:'Звонок', sms:'SMS', max:'MAX', whatsapp:'WhatsApp', telegram:'Telegram', email:'Электронная почта'} as const;
export type ContactChannel = keyof typeof contactChannels;
export type WorkflowFields = {contactChannel?:ContactChannel; telegramContact?:string; maxContact?:string;clientType?:ClientType; salesStage?:SalesStage; executionStage?:ExecutionStage; phone?:string; email?:string; priority?:'normal'|'high'};
export function workflowStages(order:{stage:string}&WorkflowFields) {
  const sales = order.salesStage ?? ({'Новая заявка':'Новая заявка','Подготовка КП':'Расчёт КП','Согласование':'Согласование'}[order.stage] || 'Выиграна') as SalesStage;
  const execution = order.executionStage ?? ({'Производство':'Производство','Монтаж':'Монтаж','Завершён':'Завершено'}[order.stage] || 'Не запущено') as ExecutionStage;
  return {salesStage:sales,executionStage:execution};
}
export function isOpenOrder(order:{stage:string}&WorkflowFields) {
  const s=workflowStages(order);return s.salesStage!=='Отказ'&&s.executionStage!=='Завершено';
}
export const moscowDay=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
