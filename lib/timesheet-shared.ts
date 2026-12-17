export const attendanceStatuses = {
 working:'Явка', sick:'Больничный', absent:'Отсутствие', leave:'Отпуск', off:'Выходной',
} as const;
export type AttendanceStatus = keyof typeof attendanceStatuses;
export type Attendance = {
 employeeId:string; day:string; status:AttendanceStatus;
 start:string; end:string; nextDay:boolean; breakMinutes:number; minutes:number|null; manualMinutes?:number; planned?:boolean;
 revision:number; updatedAt:string; updatedBy:string;
};
export function clockMinutes(value:string) {
 if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))return NaN;
 const [hour,minute]=value.split(':').map(Number);
 return hour*60+minute;
}
export function workMinutes(start:string,end:string,nextDay:boolean,breakMinutes:number) {
 if(!end)return null;
 return clockMinutes(end)-clockMinutes(start)+(nextDay?1440:0)-breakMinutes;
}
const hoursFormat=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
export function hoursLabel(minutes:number) {
 return hoursFormat.format(minutes/60);
}

const dayCodes={sick:'Б',absent:'0',leave:'О',off:'В'} as const;
export function monthCell(entry?:Attendance){
 if(!entry)return '';
 if(entry.planned)return 'П·'+(entry.status==='working'?hoursLabel(entry.manualMinutes??0):dayCodes[entry.status]);
 if(entry.status!=='working')return dayCodes[entry.status];
 return entry.minutes===null?'В смене':hoursLabel(entry.minutes);
}
export function excelDay(entry?:Attendance){
 if(entry&&!entry.planned){
  if(entry.status==='working'&&entry.minutes!==null)return entry.minutes/60;
  if(entry.status==='absent')return 0;
 }
 return monthCell(entry);
}
