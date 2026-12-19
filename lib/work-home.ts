import {hasBillingAccess,workAccessRole} from './work-roles.ts';

const homes={
 logistician:'Логистика',manager:'Сделки',lawyer:'Юридический отдел',marketing:'Маркетинг',
 accountant:'Бухгалтерия',engineer:'Инженеры',production:'Цех',installer:'Монтажники',
 customer:'Биржа СПК',partner:'Биржа СПК'
} as const;

export function roleHome(role:string){
 return Object.hasOwn(homes,role)?homes[role as keyof typeof homes]:'Сегодня';
}

// Reuse the same decision for routing and module preloading. No CRM data is prefetched.
export function firstSection(role:string,section:string|null,owner:boolean,partner:boolean){
 const access=workAccessRole(role);
 if(['sales','deals','Сделки'].includes(section||'')&&!partner&&['director','manager'].includes(access))return 'Сделки';
 if(section==='installers'&&['director','manager','accountant','installer','engineer'].includes(access))return 'Монтажники';
 if(section==='engineering'&&['director','engineer','production'].includes(access))return 'Инженеры';
 if(section==='logistics'&&['logistician','director','manager','engineer','production','installer'].includes(access))return 'Логистика';
 if(section==='billing'&&hasBillingAccess(access))return 'Счета и реквизиты';
 if(section==='buyers'&&(owner||role==='deputy'||role==='accountant'))return 'Покупатели';
 if(section==='suppliers'&&(owner||role==='deputy'||role==='accountant'))return 'Поставщики';
 if(section==='contracts'&&['director','manager','accountant','lawyer'].includes(access))return 'Договоры';
 if(section==='calendar')return 'Календарь';
 if(!partner&&section==='phoenix'&&owner)return 'Кабинет Феникса';
 return roleHome(access);
}

export function shareImport<T>(load:()=>Promise<T>){
 let pending:Promise<T>|undefined;
 return ()=>pending??=load().catch(error=>{pending=undefined;throw error});
}
