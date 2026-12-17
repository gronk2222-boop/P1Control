export function engineer(text:string){
 const product=/портал|раздвиж|террас/i.test(text)?'портал':/фасад|витраж/i.test(text)?'фасад':/двер/i.test(text)?'дверь':/окн|окон/i.test(text)?'окно':'остекление';
 const sizes=[...text.matchAll(/\b(\d{1,5}(?:[.,]\d+)?)\s*[xх×*]\s*(\d{1,5}(?:[.,]\d+)?)\s*(мм|см|м)?/gi)].map(m=>m[0].trim());
 return {product,sizes,brief:[product,sizes.length?'Проверить размеры и порядок Ш × В — '+sizes.join(', '):'Уточнить ширину и высоту каждого проёма','Сверить количество, город, режим отопления, открывание, монтаж и срок. Запросить разрезы и фото.'].join('\n')};
}
export function expert(text:string){
 switch(engineer(text).product){
 case 'портал':return 'Для портала важна ширина свободного прохода при открытой створке. Сравним её с распашными дверями. Какая ширина прохода нужна и как расположены пол и настил террасы по высоте?';
 case 'фасад':return 'Для фасада нужны высота между опорами, схема креплений и разрез перекрытий. Есть ли разбивка по стойкам и ригелям?';
 case 'дверь':return 'Для подбора двери уточните направление открывания, требуемый проход и условия у порога. Это вход с улицы или внутренняя дверь?';
 default:return 'Для выбора профиля и стеклопакета важно знать, отапливается ли помещение и куда выходят окна. Какие части должны открываться?';
 }
}
export function sales(text:string){
 return '«Производство №1». '+expert(text)+'\nПришлите город, '+(engineer(text).sizes.length?'подтверждение размеров (ширина × высота и единицы)':'примерные размеры или эскиз')+', количество и желаемые сроки. Проект можно отправить Людмиле на sender@example.invalid, +7 000 000-00-01.';
}
export function hunter(text:string){
 return text.split('\n').filter(s=>/остекл|окн[аоу]|окон|портал|террас|фасад|витраж|коттедж|строим дом/i.test(s)&&!/предлагаем|продаю|скидк|ваканси/i.test(s)).map(s=>({s,score:Number(/москв|подмосков|московск|\bМО\b/.test(s.toLowerCase())||/\bМО\b/.test(s)||/\sМО(\s|$)/.test(s))+2*Number(/ищу|ищем|рассчит|посчита|подскаж|нужн|порекоменду/i.test(s))})).sort((a,b)=>b.score-a.score).map(x=>x.s);
}
export function marketing(t:string){return 'Подбираем решение для дома — '+engineer(t).product+'? '+expert(t)+'\nПТО «Производства №1» поможет сравнить решения по цене, срокам и характеристикам. Людмила, +7 000 000-00-01.'}
export function supply(t:string){const e=engineer(t);return 'Просим подготовить предложение на остекление. Изделие — '+e.product+'. '+(e.sizes.length?'Предварительные размеры — '+e.sizes.join(', ')+'. ':'')+'Просим указать систему, состав заполнения, фурнитуру, стоимость с НДС, срок изготовления, доставку и гарантию. Размеры и спецификацию согласуем отдельно. В производство не запускать.'}
export function director(rows:{status:string;orderId?:string;takenAt?:string;createdAt:string;managerId:string;client:string}[],now:number){
 const open=rows.filter(r=>r.status==='Новое'&&!r.orderId);
 const late=open.filter(r=>!r.takenAt&&now-Date.parse(r.createdAt)>=300000);
 return 'Новых обращений — '+open.length+' · без ответственного — '+open.filter(x=>!x.managerId).length+'\nБез отметки о принятии более 5 минут — '+late.length+'\n'+late.map(r=>r.client).join('\n');
}
export function commandReply(t:string){
 if(t==='/start'||t==='/help')return 'Здравствуйте! Это «Производство №1». Для расчёта напишите, что нужно остеклить, город и примерные размеры. Можно приложить чертёж.\n/expert портал — вопрос по конструкции\n/calculate — какие данные нужны для расчёта';
 if(t==='/calculate')return sales('');
 if(/^\/expert(\s|$)/.test(t))return expert(t);
 return '';
}
