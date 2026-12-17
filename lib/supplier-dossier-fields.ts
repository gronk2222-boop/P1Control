export const bankFields={
 legalName:'Полное наименование',inn:'ИНН',kpp:'КПП',ogrn:'ОГРН / ОГРНИП',
 legalAddress:'Юридический адрес',bank:'Банк',bik:'БИК',account:'Расчётный счёт',
 correspondent:'Корреспондентский счёт',signer:'Подписант и основание полномочий',
} as const;
export type BankFields=Record<keyof typeof bankFields,string>;
