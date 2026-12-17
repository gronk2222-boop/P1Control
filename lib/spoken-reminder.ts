const months='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
const command=/^(?:напомни(?: мне)?|(?:поставь|создай|добавь)(?: мне)? напоминание)\s+/i;
const datePattern=new RegExp('^(?:на )?(\\d{1,2}) ('+months.join('|')+')(?: (20\\d{2})(?: года)?)?(?=[ ,.:]|$)','i');
const clock=/^(?:в\s+)?(\d{1,2})(?:[:.](\d{2}))?(?:\s+(утра|дня|вечера|ночи|часов|часа|час))?(?=[\s,.:!?]|$)/i;
export function isReminderCommand(text:string){return command.test(text.trim())}
export function spokenReminder(query:string,previous?:{action:string;query:string},now=new Date()){
 const taskCommand=/^(?:поставь|создай|добавь|запиши)\s+(?:мне\s+)?задачу(?:\s+себе)?[,:]?\s+/i;
 const isTask=taskCommand.test(query.trim())||previous?.action==='task-time'&&clock.test(query.trim());
 let source=query.trim(),timeReply='';
 if(!isReminderCommand(source)&&!taskCommand.test(source)){
  if((!previous||!['reminder-time','task-time'].includes(previous.action))||!clock.test(source)||source.replace(clock,'').replace(/[.!?]/g,'').trim())return null;
  timeReply=source;source=previous.query;
 }
 let rest=source.replace(isTask?taskCommand:command,'').trim();
 const relative=/^(?:на )?(сегодня|завтра|послезавтра)(?=\s|,)/i;
 rest=rest.replace(relative,(_,word:string)=>{
  const offset=word.toLowerCase()==='сегодня'?0:word.toLowerCase()==='завтра'?1:2;
  const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date(now.getTime()+offset*86400000)).split('-');
  return Number(parts[2])+' '+months[Number(parts[1])-1]+' '+parts[0];
 });
 const date=datePattern.exec(rest);
 if(!date)return null;
 let title=rest.slice(date[0].length).replace(/^[\s,:—-]+/,'');
 const time=timeReply?clock.exec(timeReply):/^в\s+\d/i.test(title)?clock.exec(title):null;
 if(time&&!timeReply)title=title.slice(time[0].length).replace(/^[\s,:—-]+/,'');
 if(!title||title.length>160)return null;
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(now);
 const day=Number(date[1]),month=months.indexOf(date[2].toLowerCase())+1;
 let year=Number(date[3]||today.slice(0,4));
 const md=[month,day].map(v=>String(v).padStart(2,'0')).join('-');
 if(!date[3]&&md<today.slice(5))year++;
 const iso=year+'-'+md;
 if(day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate())return {action:'clarify',answer:'Проверьте дату и повторите поручение.'};
 if(!time)return {action:isTask?'task-time':'reminder-time',answer:'Во сколько '+day+' '+date[2]+' напомнить: '+title+'? Укажите время по Москве, например «в 10:30».'};
 let hour=Number(time[1]);const minute=Number(time[2]||0);
 if(['дня','вечера'].includes(time[3])&&hour<12)hour+=12;
 if(time[3]==='ночи'&&hour===12)hour=0;
 const hm=[hour,minute].map(v=>String(v).padStart(2,'0')).join(':');
 const due=iso+'T'+hm+':00+03:00';
 if(hour>23||minute>59||Date.parse(due)<=now.getTime())return {action:'clarify',answer:'Укажите будущую дату и время и повторите поручение.'};
 return {action:isTask?'task':'reminder',due,title,answer:(isTask?'Задача поставлена на ':'Напомню ')+day+' '+date[2]+' '+year+' года в '+hm+' по Москве: '+title+(isTask?'.':'. Запись сохранена в календаре.')};
}
