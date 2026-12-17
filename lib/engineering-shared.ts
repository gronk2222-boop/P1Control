import {expenseKinds} from './order-pack.ts';
import type {InstallersState} from './installers-shared.ts';
export const vidnalSender='partner@example.invalid';
export const vidnalFolders={vidnal_invoice:'Счета',vidnal_quote:'КП и пересчёты',vidnal_cutting:'Раскрои',vidnal_spec:'Спецификации',vidnal_drawing:'Чертежи',vidnal_updates:'Обновления ПрофСтрой',vidnal_other:'Прочие документы'} as const;
export function vidnalFolder(address:string,filename:string){
 if(address.trim().toLowerCase()!==vidnalSender)return null;
 const name=filename.toLowerCase().replace(/ё/g,'е');
 if(/счет|впнф[- ]?\d/.test(name))return 'vidnal_invoice';
 if(/(?:^|[^а-я])кп(?:[^а-я]|$)|коммерческ|пересчет/.test(name))return 'vidnal_quote';
 if(/раскро|карт[аы] реза/.test(name))return 'vidnal_cutting';
 if(/спецификац/.test(name))return 'vidnal_spec';
 if(/чертеж|\.(dwg|dxf)$/.test(name))return 'vidnal_drawing';
 if(/профстрой/.test(name))return 'vidnal_updates';
 return 'vidnal_other';
}
export const engineeringKinds={object_attachment:'Файлы и фото',contract_draft:"Проект договора",supplier_receipt:"Первичный документ поставщика",...expenseKinds,client_act:"Акт клиента",client_invoice:"Счёт клиенту",...vidnalFolders,contract_appendix:'Приложение №1',contract:'Договор с клиентом',quotation:'Коммерческое предложение',drawing:'Чертежи',specification:'Спецификации',cutting:'Раскрой для цеха'} as const;
export const supplyStatuses={draft:'Черновик',submitted:'На рассмотрении',approved:'Согласована',ordered:'Заказано',received:'Получено',rejected:'Отклонена',cancelled:'Отменена'} as const;
export type SupplyItem={name:string;article:string;quantity:number;unit:string};
export type SupplyRequest={id:string;orderId:string;authorId:string;authorName:string;neededBy:string;comment:string;items:SupplyItem[];status:keyof typeof supplyStatuses;decision:string;revision:number;createdAt:string;updatedAt:string;submittedAt:string};
export type EngineeringState=InstallersState&{supplyRequests?:SupplyRequest[]};
export type EngineeringFile={canChange?:boolean;id:string;orderId:string;kind:keyof typeof engineeringKinds;title:string;version:number;name:string;size:number;mime:string;status:'draft'|'released'|'withdrawn';createdAt:string;releasedAt:string;revision:number};

export const commercialDocument = (kind:string) => ['contract_draft','contract','quotation','client_act','client_invoice'].includes(kind);
