import {Denied,type Actor} from './model.ts';
import {attendanceStatuses,clockMinutes,workMinutes,type Attendance,type AttendanceStatus} from './timesheet-shared.ts';
import {importedWorkshopEmployee,mergeWorkshopRoster,workshopEmployees,type WorkshopState} from './workshop.ts';
import {moscowDay} from './workflow-shared.ts';

export type TimesheetState=WorkshopState&{attendance?:Record<string,Record<string,Attendance>>};

function date(value:unknown) {
 if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value))throw new Denied(400,'Укажите дату');
 const day=new Date(value);
 if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==value)throw new Denied(400,'Укажите дату');
 return value;
}

type ImportRow={id?:string;name:string;position?:string;hours:(number|'О')[]};
type ImportSheet={importedAt:string;month:string;days:number[];rows:ImportRow[]};

// One historical sheet was approved through 14 December. Subsequent imports are roster-only.
function historicalDay(day:string){
 return day>='2026-12-01'&&day<='2026-12-14'&&day<=moscowDay();
}
// Ignore previously generated future facts without removing historical records from storage.
function visibleEntry(entry:Attendance){
 if(entry.updatedBy!=='Перенос из табеля'||entry.revision!==1)return true;
 const imported=new Date(entry.updatedAt);
 return historicalDay(entry.day)||(Number.isFinite(imported.getTime())&&entry.day<=moscowDay(imported)&&entry.day<=moscowDay());
}
export function mergeAttendanceImport(state:TimesheetState,raw?:string){
 if(!raw)return;
 const sheet:ImportSheet=JSON.parse(raw);

 mergeWorkshopRoster(state,JSON.stringify(sheet.rows.filter(row=>row.id)));
 if(sheet.month!=='2026-12')return;
 for(const row of sheet.rows){
  const employee=importedWorkshopEmployee(state,row.id,row.name);
  if(!employee)continue;
  for(const [index,value] of row.hours.entries()){
   const day=date(sheet.month+'-'+String(sheet.days[index]).padStart(2,'0'));
   if(!historicalDay(day))continue;
   const entries=(state.attendance??={})[day]??={};
   if(entries[employee.id])continue;
   const status=value==='О'?'leave':value===0?'absent':'working';
   const minutes=typeof value==='number'?value*60:0;
   entries[employee.id]={employeeId:employee.id,day,status,start:'',end:'',nextDay:false,breakMinutes:0,
    minutes,manualMinutes:minutes||undefined,revision:1,updatedAt:sheet.importedAt,updatedBy:'Перенос из табеля'};
  }
 }
}

export function timesheetOverview(state:TimesheetState,actor:Actor,month:string) {
 if(!['director','accountant','engineer'].includes(actor.role))throw new Denied();
 date(month+'-01');
 const days=Object.entries(state.attendance??{}).filter(([day])=>day.startsWith(month+'-'));
 const entries=days.flatMap(([,rows])=>Object.values(rows)).filter(visibleEntry);
 const recorded=new Set(entries.map(entry=>entry.employeeId));
 const active=new Set(workshopEmployees(state,actor,true).filter(employee=>employee.active).map(employee=>employee.id));
 const employees=(state.workshopContacts??[]).filter(employee=>active.has(employee.id)||recorded.has(employee.id));
 const ids=new Set(employees.map(employee=>employee.id));
 return {
  month, canEdit:actor.role==='engineer',
  employees:employees.map(({id,name})=>({id,name,active:active.has(id)})),
  entries:entries.filter(entry=>ids.has(entry.employeeId)),
 };
}

export function saveAttendance(state:TimesheetState,actor:Actor,body:Record<string,unknown>) {
 if(actor.role!=='engineer')throw new Denied();
 const day=date(body.day);
 const planned=day>moscowDay();
 const employee=state.workshopContacts?.find(employee=>employee.id===body.employeeId);
 const stored=state.attendance?.[day]?.[String(body.employeeId)];
 const previous=stored&&visibleEntry(stored)?stored:undefined;
 if(!employee||!previous&&(!employee.active||!workshopEmployees(state,actor,true).includes(employee)))
  throw new Denied(404,'Сотрудник недоступен');
 if(body.revision!==(previous?.revision??0))throw new Denied(409,'Запись изменена. Обновите табель.');
 if(typeof body.status!=='string'||!Object.hasOwn(attendanceStatuses,body.status))throw new Denied(400,'Укажите статус');
 const status=body.status as AttendanceStatus;
 const working=status==='working';
 const manual=working&&body.manualMinutes!==undefined;
 if(manual&&(typeof body.manualMinutes!=='number'||!Number.isInteger(body.manualMinutes)||body.manualMinutes<1||body.manualMinutes>1440))
  throw new Denied(400,'Укажите фактическое время от 1 минуты до 24 часов');
 const timed=working&&!manual;
 if(planned&&timed)throw new Denied(400,'Укажите плановые часы');
 const start=timed?String(body.start??''):'';
 const end=timed?String(body.end??''):'';
 const nextDay=!!end&&body.nextDay===true;
 const breakMinutes=timed?body.breakMinutes:0;
 if(typeof breakMinutes!=='number'||!Number.isInteger(breakMinutes)||breakMinutes<0||breakMinutes>=1440)throw new Denied(400,'Укажите перерыв в минутах');
 if(timed&&!Number.isFinite(clockMinutes(start)))throw new Denied(400,'Укажите время прихода');
 const manualMinutes=manual?body.manualMinutes as number:undefined;
 const minutes=timed?workMinutes(start,end,nextDay,breakMinutes):manualMinutes??0;
 const length=minutes===null?0:minutes+breakMinutes;
 if(minutes!==null&&(!Number.isFinite(minutes)||minutes<0||length>1440||working&&length===0))
  throw new Denied(400,'Проверьте время ухода и перерыв. Для ночной смены отметьте следующий день.');
 const entry={employeeId:employee.id,day,status,start,end,nextDay,breakMinutes,minutes:planned?null:minutes,manualMinutes,planned:planned||undefined};
 if(previous&&Object.entries(entry).every(([key,value])=>previous[key as keyof Attendance]===value))return previous;
 const rows=(state.attendance??={})[day]??={};
 return rows[employee.id]={...entry,revision:(previous?.revision??0)+1,updatedAt:new Date().toISOString(),updatedBy:actor.name};
}
