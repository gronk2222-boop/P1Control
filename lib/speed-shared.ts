export const indicators={
 launch:['Запуск кабинета',2000],overview:['Объекты и задачи',2000],sales:['Продажи',2000],
 accounting:['Бухгалтерия',2000],engineering:['Инженеры',2000],timesheet:['Табель',2000],
 dispatch:['Логистика и монтаж',2000],calendar:['Календарь',2000],director:['Сводка директора',2000],
 file:['Чтение документов',3000],upload:['Загрузка файлов',5000],save:['Сохранение',1000],
 stock:['Склад',2000],team:['Команда',2000],workshop:['Цех',2000],legal:['Юридический отдел',2000]
} as const;
export type Indicator=keyof typeof indicators;
export type Measurement={key:Indicator;ms:number;ok:boolean};
export type SpeedRow={key:Indicator;count:number;errors:number;slow:number;average:number|null;previous:number|null;change:number|null};
export type SpeedReport={build:number;previous:number|null;rows:SpeedRow[]};
export function classify(path:string,body:unknown):Indicator|null{
 const route=path.split(/[/?]/,1)[0];
 if(/^(auth|browser-auth|logout|me|status|workspace-loaded|speed|security|notifications|system-control|role-request|call-|password|sms|telegram)/.test(route))return null;
 if(typeof FormData!=='undefined'&&body instanceof FormData||/upload/.test(route))return 'upload';
 if(/file|download|export|document|archive|receipt-read/.test(route))return 'file';
 if(body!==undefined)return 'save';
 if(path==='overview?updates=1')return 'sales';
 const routes:Record<string,Indicator>={'director-center':'director','workshop-timesheet':'timesheet','dispatch-board':'dispatch',logistics:'dispatch',inquiries:'sales',overview:'overview',team:'team',workshop:'workshop',legal:'legal',calendar:'calendar',accounting:'accounting',engineering:'engineering',stock:'stock'};
 return Object.hasOwn(routes,route)?routes[route]:null;
}

// Called at the start of asynchronous work, outside the rendering lifecycle.
export function stopwatch(){
 const start=performance.now();
 return ()=>performance.now()-start;
}
export async function timedRequest<T>(key:Indicator,run:()=>Promise<T>,report:(key:Indicator,elapsed:number,ok:boolean)=>void){
 const elapsed=stopwatch();
 try{
  const result=await run();
  report(key,elapsed(),true);
  return result;
 }catch(error){
  report(key,elapsed(),false);
  throw error;
 }
}
