export type BillParty = {legalForm?:string;name:string;taxId:string;kpp:string;address:string;bank:string;bik:string;account:string;correspondent:string;email:string;phone:string};
export const presidentParty:BillParty = {
 legalForm:'ООО',name:'ООО «ТОРГОВЫЙ ДОМ ПРЕЗИДЕНТ»',taxId:'0000000030',kpp:'000000029',
 address:'Демо',
 bank:'Демо',bik:'000000021',account:'00000000000000000028',correspondent:'00000000000000000026',
 email:'sender@example.invalid',phone:'+7 000 000-00-04',
};
export const billInbox='billing@example.invalid';
export const billPartyFields:[keyof BillParty,string][]=[
 ['name','Поставщик / исполнитель'],['taxId','ИНН'],['kpp','КПП'],['address','Адрес'],
 ['bank','Банк'],['bik','БИК'],['account','Расчётный счёт'],['correspondent','Корреспондентский счёт'],
 ['email','Электронная почта'],['phone','Телефон'],
];
export const emptyBillParty=():BillParty=>({name:'',taxId:'',kpp:'',address:'',bank:'',bik:'',account:'',correspondent:'',email:'',phone:''});
export const billVatRates=['22'] as const;
export type BillVat=typeof billVatRates[number];
export type BillLine={name:string;unit:string;quantity:number;price:number;sum:number;vat:number};
export type GeneratedBill={
 direction?:'incoming'|'outgoing';inputFingerprint?:string;id:string;number:string;date:string;due:string;orderId:string;seller:BillParty;buyer:BillParty;
 lines:BillLine[];vatRate:BillVat;total:number;vat:number;note:string;authorId:string;authorName:string;createdAt:string;
};
export type BillMail={id:string;billId:string;to:string;subject:string;body:string;actorId:string;state:'queued'|'sending'|'sent'|'failed'|'unknown';createdAt:number;attemptedAt?:number;messageId?:string};
const rubles=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
export const billMoney=(kopecks:number)=>rubles.format(kopecks/100)+' ₽';
const billPartyText=(title:string,p:BillParty)=>[title,p.name,'ИНН '+p.taxId+(p.kpp?' / КПП '+p.kpp:''),'Адрес: '+p.address,'Банк: '+p.bank,'БИК '+p.bik,'Р/с '+p.account,'К/с '+p.correspondent,[p.email,p.phone].filter(Boolean).join(' · ')].join('\n');
export function billText(b:GeneratedBill){
 return [
  'СЧЁТ НА ОПЛАТУ № '+b.number+' от '+b.date,'Оплатить до '+b.due,
  billPartyText('Получатель платежа / исполнитель',b.seller),billPartyText('Покупатель',b.buyer),
  b.orderId?'Объект: '+b.orderId:'',
  ...b.lines.map((l,i)=>(i+1)+'. '+l.name+' — '+l.quantity+' '+l.unit+' × '+billMoney(l.price)+' = '+billMoney(l.sum)),
  'ИТОГО: '+billMoney(b.total),'В том числе НДС '+b.vatRate+'%: '+billMoney(b.vat),
  b.note,'Составил: '+b.authorName,
 ].filter(Boolean).join('\n\n');
}
export function billHtml(b:GeneratedBill){
 const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
 const parties=[billPartyText('Получатель платежа / исполнитель',b.seller),billPartyText('Покупатель',b.buyer)];
 const lines=b.lines.map((item,i)=>'<tr><td>'+(i+1)+'</td><td>'+escape(item.name)+'</td><td>'+escape(String(item.quantity))+' '+escape(item.unit)+'</td><td>'+billMoney(item.price)+'</td><td>'+billMoney(item.sum)+'</td></tr>').join('');
 return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Счёт '+escape(b.number)+'</title><style>'+
 '@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font:14px/1.4 Arial,sans-serif;color:#172f3e;max-width:860px;margin:20px auto;padding:0 14px;overflow-wrap:anywhere}button{padding:12px;cursor:pointer}h1{font-size:20px;border-bottom:2px solid #aa8650;padding-bottom:10px}section{display:grid;grid-template-columns:1fr 1fr;gap:20px}article,p{white-space:pre-wrap}article:first-line{font-weight:bold}table{border-collapse:collapse;width:100%;margin-top:18px;table-layout:fixed}td,th{border:1px solid #a2afb5;padding:6px;text-align:right}td:nth-child(2),th:nth-child(2){text-align:left;width:42%}th:first-child{width:6%}th:nth-child(3){width:14%}aside{text-align:right;margin-top:12px}strong{font-size:1.2em}thead{display:table-header-group}tr,aside,article{break-inside:avoid}h1{break-after:avoid}'+
 '@media screen and (max-width:600px){section{grid-template-columns:1fr}table{font-size:11px}td,th{padding:3px}}@media print{button{display:none}body{font-size:10pt;margin:0;padding:0;max-width:none;color:#111}td,th{padding:4px}section{display:flex}article{width:48%}}</style></head>'+
 '<body><button onclick="window.print()">Печать / сохранить PDF</button><h1>СЧЁТ НА ОПЛАТУ № '+escape(b.number)+' от '+escape(b.date)+'</h1><p>Оплатить до '+escape(b.due)+'</p>'+
 '<section>'+parties.map(text=>'<article>'+escape(text)+'</article>').join('')+'</section>'+
 (b.orderId?'<p>Объект: '+escape(b.orderId)+'</p>':'')+
 '<table><thead><tr><th>№</th><th>Наименование</th><th>Кол-во</th><th>Цена</th><th>Сумма</th></tr></thead><tbody>'+lines+'</tbody></table>'+
 '<aside><strong>ИТОГО: '+billMoney(b.total)+'</strong><br>В том числе НДС '+escape(b.vatRate)+'%: '+billMoney(b.vat)+'</aside>'+
 (b.note?'<p>'+escape(b.note)+'</p>':'')+'<p>Составил: '+escape(b.authorName)+'</p></body></html>';
}
