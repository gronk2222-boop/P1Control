export const directoryKinds = {
  dealer: 'Дилеры',
  installer: 'Монтажные бригады',
  profile: 'Производители алюминиевого профиля',
  driver: 'Водители и перевозчики',
  coating: 'Покраска профиля',
  consumables: 'Расходники и сервис цеха',
  glass: 'Поставщики стекла и стеклопакетов',
  aluminum: 'Поставщики алюминия',
  supplier: 'Другие поставщики',
  hardware: 'Поставщики фурнитуры',
} as const;

export type DirectoryKind = keyof typeof directoryKinds;
export const supplierKinds:ReadonlySet<string> = new Set(['profile','coating','consumables','hardware','glass','aluminum','supplier']);
export type DirectoryContact = {
  id: string; revision: number; kind: DirectoryKind; name: string; region: string;
  city: string; contact: string; phone: string; email: string; website: string;
  assortment: string; note: string; companyName?:string; legalForm?:string; taxId?:string; bank?:string;bik?:string;account?:string;correspondent?:string;kpp?:string; registrationNumber?:string; vehicle?:string; pickupAddress?:string; telegramActorId?:string;
};

export type StockMovement = {
  id: string; direction: 'in' | 'out' | 'document'; date: string; warehouse: string; sku: string;
  item: string; unit: string; quantity: number; counterparty: string; document: string;
  orderId: string; note: string; enteredBy: string;
  workshopReceipt?: {
    authorId:string; at?:string; fileIds?:string[]; contents?:string;
    review?:{status:'verified'|'clarify'; by:string; at:string; note:string};
  };
};

export const stockUnits = ['шт.', 'компл.', 'м', 'м²', 'кг', 'упак.'] as const;


export const legalForms = ['ИП','ООО','Самозанятый','Физлицо'] as const;
export const equipmentEvents = ['Пусконаладка','Замена масла','Замена диска','Обслуживание','Ремонт'] as const;
export type Equipment = {id:string;name:string;model:string;serial:string;started:string;events:{id:string;date:string;kind:string;details:string;by:string}[]};
export type CoatingOrder = {
 id:string;revision:number;orderId:string;profile:string;color:string;quantity:string;deadline:string;pickup:string;
 suppliers:{id:string;price:number|null;ready:string;note:string}[];
 selected:string;driverId:string;destination:string; routeAssignedAt?:number; routeRecipient?:string;
};

export const tripKinds = {profile:'Забрать профиль',coating_out:'Доставить на покраску',coating_back:'Забрать с покраски',hardware:'Забрать фурнитуру',glass:'Забрать стекло',warehouse:'Доставить на склад / завод',site:'Доставить на объект',other:'Другой рейс'} as const;
export type TripKind=keyof typeof tripKinds;
export type LogisticsTrip={batchId?:string;releaseDispatch?:boolean;id:string;revision:number;kind:TripKind;orderId:string;previousId:string;driverId:string;cargo:string;pickup:string;destination:string;deadline:string;note:string;status:'planned'|'in_transit'|'delivered'|'cancelled';routeAssignedAt:number;routeRecipient:string};
