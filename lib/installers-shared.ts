import type {InquiryState} from './inquiries';
export const contractorKinds=['Физлицо','Самозанятый','ИП','ООО'] as const;
export type InstallerProfile={email?:string;address?:string;companyName?:string;kpp?:string;id:string;name:string;phone:string;car:string;legalStatus:typeof contractorKinds[number];telegramActorId:string;notes:string;taxId:string;ogrnip:string;bankName:string;bik:string;account:string;correspondent:string;revision:number;createdAt:string;updatedAt:string};
export type InstallationVisit={kind?:'measurement'|'installation';result?:string;resultRevision?:number;id:string;profileId:string;orderId:string;start:string;end:string;address:string;instructions:string;status:'planned'|'confirmed'|'completed'|'cancelled';revision:number;createdAt:string;updatedAt:string;confirmedAt?:string;confirmedBy?:{id:string;name:string};delivery?:string};
export type InstallerInvoice={id:string;profileId:string;orderId:string;number:string;date:string;due:string;amount:number;description:string;status:'submitted'|'approved'|'paid'|'rejected';revision:number;createdAt:string;updatedAt:string;paymentReference:string;paidAt:string};
export type InstallerFile={id:string;profileId:string;invoiceId:string;kind:string;name:string;mime:string;size:number;createdAt:string};
export type InstallersState=InquiryState&{installerProfiles?:InstallerProfile[];installationVisits?:InstallationVisit[];installerInvoices?:InstallerInvoice[]};
export type InstallerRow=Pick<InstallerProfile,'id'|'name'|'phone'|'car'|'telegramActorId'|'notes'|'revision'>&Partial<InstallerProfile>&{telegramConnected:boolean};
export type InstallersData={objects?:{id:string;title:string;address?:string}[];actorId?:string;profiles:InstallerRow[];visits:InstallationVisit[];invoices:InstallerInvoice[];files:InstallerFile[];staff:{id:string;name:string}[];canManage:boolean;canEditContacts?:boolean;canMeasure?:boolean;measurementStorage?:boolean;measurementFiles?:{id:string;record_id:string;name:string}[];canFinance:boolean;fileStorage:boolean;notificationsEnabled:boolean};
export const visitDeliveryLabels:Record<string,string>={
 sent:'Отправлено в Telegram',pending:'В очереди на отправку',sending:'Отправляется',
 retry:'Ожидает повторной отправки',failed:'Telegram отклонил отправку',unknown:'Telegram не подтвердил доставку',
 cancelled:'Отправка отменена',unlinked:'Telegram бригады не подключён',paused:'Уведомления приостановлены',
 not_configured:'Уведомления не настроены',not_queued:'Уведомление ещё не поставлено в очередь',
};
export const fileKinds={passport:'Паспорт',tax:'Статус самозанятого / ИП',bank:'Реквизиты',contract:'Договор',crew_admission:'Допуск бригады на объект',invoice:'Счёт на оплату',receipt:'Подтверждение оплаты',act:'Акт'} as const;
