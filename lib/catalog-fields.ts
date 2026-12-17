export const catalogFields = {
 name:'Название компании', region:'Регион', category:'Специализация', address:'Адрес',
 phone:'Телефон компании', email:'Почта компании', website:'Сайт', details:'Сведения о компании',
 managerName:'Менеджер поставщика для Производства №1', managerPhone:'Прямой телефон менеджера',
 managerEmail:'Почта менеджера', notes:'Дополнительная информация',
} as const;
export type CatalogValues=Record<keyof typeof catalogFields,string>;
