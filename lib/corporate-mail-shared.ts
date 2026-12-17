import type {BillParty} from './billing-shared.ts';
import {companyLetterheadSections} from './company-letterhead.ts';

export const corporateSender='sender@example.invalid';
export const requisitesSubject='Реквизиты ООО «ТД Президент»';
export type CorporateMailResult={status:'sending'|'sent'|'failed'|'unknown'};

export function companyRequisitesText(party:BillParty){
 const rows=companyLetterheadSections(party).flatMap(section=>section.rows);
 return ['Организация: '+party.name,...rows.map(({label,value})=>label+': '+value)].join('\n');
}
