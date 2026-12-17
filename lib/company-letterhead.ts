import {presidentParty,type BillParty} from './billing-shared.ts';

export const companyPdfFilename='Реквизиты_ТД_Президент.pdf';
export const companyFontPaths=['/fonts/OpenSans-Regular.ttf','/fonts/OpenSans-Bold.ttf'] as const;

type Row={label:string;value:string};
type Section={title:string;rows:Row[]};
const presidentRegistration={
 fullName:'Общество с ограниченной ответственностью «ТОРГОВЫЙ ДОМ ПРЕЗИДЕНТ»',
 ogrn:'0000000000023',
 productionAddress:'Демо',
 director:'Демо Директор, действует на основании Устава',
 website:'proizvodstvo1.ru',
};

export function companyLetterheadSections(party:BillParty):Section[]{
 const details=party.taxId===presidentParty.taxId?presidentRegistration:undefined;
 const columns=(items:[string,string|undefined][]):Row[]=>items.flatMap(([label,value])=>value?.trim()?[{label,value:value.trim()}]:[]);
 return [
  {title:'Сведения о компании',rows:columns([
   ['Полное наименование',details?.fullName],
   ['ИНН',party.taxId],['КПП',party.kpp],['ОГРН',details?.ogrn],
   ['Юридический адрес',party.address],['Адрес производства',details?.productionAddress],
   ['Генеральный директор',details?.director],
  ])},
  {title:'Банковские реквизиты',rows:columns([
   ['Банк',party.bank],['БИК',party.bik],['Расчётный счёт',party.account],['Корреспондентский счёт',party.correspondent],
  ])},
  {title:'Контакты',rows:columns([
   ['Телефон',party.phone],['Электронная почта',party.email],['Сайт',details?.website],
  ])},
 ].filter(section=>section.rows.length);
}
