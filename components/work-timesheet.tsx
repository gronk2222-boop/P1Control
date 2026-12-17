'use client';
import ExcelDownload from './excel-download';
import {useEffectEvent,useEffect,useRef,useState} from 'react';

import SaveCopy from './save-copy';
import {csvBlob,downloadCsv} from '../lib/csv-export';
import {attendanceStatuses,excelDay,monthCell,hoursLabel,workMinutes,type Attendance,type AttendanceStatus} from '../lib/timesheet-shared';
import {moscowDay} from '../lib/workflow-shared';
import WorkProfileDialog from './work-profile-dialog';

type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type Employee={id:string;name:string;active:boolean};
type Data={month:string;canEdit:boolean;employees:Employee[];entries:Attendance[]};
type Selection={employee:Employee;day:string};
const moscowTime=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());


function CellEditor({selection,entry,editable,onClose,onSave}:{
 selection:Selection;entry?:Attendance;editable:boolean;onClose:()=>void;onSave:(body:unknown)=>Promise<void>;
}){
 const {employee,day}=selection;
 const future=day>moscowDay();
 const initialRevision=useRef(entry?.revision??0);
 const [status,setStatus]=useState<AttendanceStatus>(entry?.status??'working');
 const [timed,setTimed]=useState(!!entry?.start);
 const [hours,setHours]=useState(entry?.manualMinutes===undefined?'':String(entry.manualMinutes/60).replace('.',','));
 const [start,setStart]=useState(entry?.start??''),[end,setEnd]=useState(entry?.end??'');
 const [breakMinutes,setBreakMinutes]=useState(entry?.breakMinutes??0);
 const [nextDay,setNextDay]=useState(entry?.nextDay??false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const label=new Date(day+'T12:00:00+03:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Moscow'});
 const preview=status==='working'&&timed&&start&&end?workMinutes(start,end,nextDay,breakMinutes):null;
 async function save(action?:'start'|'end'|'full'|'absent'|'sick'){
  if(!editable||busy)return;
  const time=moscowTime();
  const picked=action==='absent'||action==='sick'?action:action?'working':status;
  const actualTime=action==='start'||action==='end'||(!action&&timed);
  const manualMinutes=picked==='working'&&!actualTime?action==='full'?480:Math.round(Number(hours.replace(',','.'))*60):undefined;
  if(manualMinutes!==undefined&&(!hours.trim()&&action!=='full'||!Number.isInteger(manualMinutes)||manualMinutes<1||manualMinutes>1440)){
   setError('Введите фактическое количество часов от 1 минуты до 24 часов.');return;
  }
  setBusy(true);setError('');
  try{
   await onSave({employeeId:employee.id,day,revision:initialRevision.current,status:picked,manualMinutes,
    start:action==='start'?time:start,end:action==='start'?'':action==='end'?time:end,
    nextDay:action==='start'?false:nextDay,breakMinutes});
   onClose();
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <WorkProfileDialog title={employee.name+' · '+label} busy={busy} error={error} onClose={onClose}>
  {editable?<form className="p1-form" onSubmit={e=>{e.preventDefault();void save()}}>
   {future&&<p>План на будущую дату. Часы попадут в итог после подтверждения в день смены или позже.</p>}
   {entry?.planned&&!future&&<p>Проверьте план и сохраните фактическую отметку.</p>}
   <div className="p1-action-row" aria-label="Быстрые отметки">
    <button type="button" className="p1-secondary" disabled={busy} onClick={()=>void save('full')}>8 ч</button>
    <button type="button" className="p1-secondary" disabled={busy} onClick={()=>void save('absent')}>0 · отсутствие</button>
    <button type="button" className="p1-secondary" disabled={busy} onClick={()=>void save('sick')}>Б · больничный</button>
   </div>
   <label>Статус<select value={status} onChange={e=>setStatus(e.target.value as AttendanceStatus)}>
    {Object.entries(attendanceStatuses).map(([value,name])=><option key={value} value={value}>{name}</option>)}
   </select></label>
   {status==='working'&&<>
    {!future&&<label>Учёт времени<select value={timed?'clock':'hours'} onChange={e=>setTimed(e.target.value==='clock')}>
     <option value="hours">Фактические часы</option><option value="clock">Приход и уход</option>
    </select></label>}
    {timed?<><div className="p1-form-pair">
     <label>Приход<input type="time" required value={start} onChange={e=>setStart(e.target.value)}/></label>
     <label>Уход<input type="time" value={end} onChange={e=>setEnd(e.target.value)}/></label>
    </div><div className="p1-form-pair">
     <label>Перерыв, мин<input type="number" min="0" max="1439" required value={breakMinutes} onChange={e=>setBreakMinutes(e.target.valueAsNumber)}/></label>
     <label className="p1-contact-checkbox"><input type="checkbox" checked={nextDay} onChange={e=>setNextDay(e.target.checked)}/>Уход на следующий день</label>
    </div></>:<label>{future?'План, ч':'Фактически отработано, ч'}<input required inputMode="decimal" placeholder="Например, 7,5" value={hours} onChange={e=>setHours(e.target.value)}/></label>}
   </>}
   {preview!==null&&Number.isFinite(preview)&&preview>=0&&<p>По введённому времени · {hoursLabel(preview)} ч</p>}
   <div className="p1-action-row">
    {day===moscowDay()&&!entry&&<button type="button" className="p1-secondary" disabled={busy} onClick={()=>void save('start')}>Пришёл сейчас</button>}
    {day===moscowDay()&&status==='working'&&timed&&start&&!end&&<button type="button" className="p1-secondary" disabled={busy} onClick={()=>void save('end')}>Ушёл сейчас</button>}
    <button className="p1-primary" disabled={busy}>{future?'Сохранить план':'Сохранить отметку'}</button>
   </div>
  </form>:<p>{entry?.planned?'План · '+monthCell(entry):entry?attendanceStatuses[entry.status]:'Отметки за день нет'}{entry?.minutes!=null?' · '+hoursLabel(entry.minutes)+' ч':''}</p>}
  {entry?.start&&<p>Приход {entry.start} · {entry.end?'уход '+entry.end:'смена открыта'}{entry.nextDay?' (+1 день)':''} · перерыв {entry.breakMinutes} мин</p>}
  {entry&&<p className="p1-file-status">Сохранил: {entry.updatedBy}</p>}
 </WorkProfileDialog>;
}

export default function WorkTimesheet({request,readOnly=false}:{request:Request;readOnly?:boolean}){
 const today=moscowDay();
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[selection,setSelection]=useState<Selection|null>(null);
 const [chosenMonth,setMonth]=useState<string|null>(null);
 const [currentMonth,setCurrentMonth]=useState(today.slice(0,7));
 const month=chosenMonth??currentMonth;
 useEffect(()=>{
  function checkPeriod(){if(!selection)setCurrentMonth(moscowDay().slice(0,7))}
  checkPeriod();
  const timer=window.setInterval(checkPeriod,30000);
  document.addEventListener('visibilitychange',checkPeriod);
  return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',checkPeriod)};
 },[selection]);
 const generation=useRef(0);
 const grid=useRef<HTMLDivElement>(null);
 const fetchResource=useEffectEvent(request);
 useEffect(()=>{
  let current=true;
  const load=async()=>{const version=++generation.current;try{const value=await fetchResource<Data>('workshop-timesheet?month='+month);if(current&&generation.current===version){setData(value);setError('')}}
   catch(e){if(current&&generation.current===version)setError((e as Error).message)}};
  void load();
  const refresh=()=>{if(document.visibilityState==='visible')void load()};
  const timer=window.setInterval(refresh,10000);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{current=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[month]);
 const rows=data?.month===month?data:null;
 const [year,monthNumber]=month.split('-').map(Number);
 const days=Array.from({length:new Date(Date.UTC(year,monthNumber,0)).getUTCDate()},(_,i)=>i+1);
 const date=(number:number)=>month+'-'+String(number).padStart(2,'0');
 const entries=new Map(rows?.entries.map(entry=>[entry.employeeId+entry.day,entry]));
 const onDate=(employeeId:string,number:number)=>entries.get(employeeId+date(number));
 const rowTotal=(employeeId:string)=>days.reduce((total,number)=>total+(onDate(employeeId,number)?.minutes??0),0);
 async function save(body:unknown){
  const entry=await request<Attendance>('workshop-attendance-save',body);
  generation.current++;
  setData(current=>current&&({...current,entries:[...current.entries.filter(row=>row.employeeId!==entry.employeeId||row.day!==entry.day),entry]}));
 }
 function jumpToday(){
  const cell=grid.current?.querySelector<HTMLElement>('[data-today=true]');
  const name=grid.current?.querySelector<HTMLElement>('th:first-child');
  if(cell&&name&&grid.current)grid.current.scrollLeft=cell.offsetLeft-name.offsetWidth;
 }
 useEffect(()=>{
  if(!rows||!grid.current)return;
  if(month===today.slice(0,7))jumpToday();
  else grid.current.scrollLeft=0;
 },[rows,month,today]);
 const table=(excel=false)=>[['ФИО',...days,'Итого, ч'],...(rows?.employees??[]).map(employee=>[
  employee.name,...days.map(number=>(excel?excelDay:monthCell)(onDate(employee.id,number))),
  excel?rowTotal(employee.id)/60:hoursLabel(rowTotal(employee.id)),
 ])];
 const filename='Tabel_'+month;
 const currentEntry=selection?entries.get(selection.employee.id+selection.day):undefined;
 return <section>
  <div className="p1-section-head"><h2>Табель рабочего времени</h2></div>
  <div className="p1-action-row">
   <label>Месяц <select value={monthNumber} onChange={e=>setMonth(year+'-'+e.target.value.padStart(2,'0'))}>
    {['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'].map((name,i)=><option key={name} value={i+1}>{name}</option>)}
   </select></label>
   <label>Год <select value={year} onChange={e=>setMonth(e.target.value+month.slice(4))}>
    {Array.from({length:100},(_,i)=><option key={i} value={2000+i}>{2000+i}</option>)}
   </select></label>
   <button className="p1-secondary" onClick={()=>{setMonth(null);jumpToday()}}>К сегодняшнему дню</button>
   {rows&&!error&&<>
    <ExcelDownload name={filename} label="Скачать для Excel" build={()=>({title:'Табель '+month,widths:[32,...days.map(()=>9),13],rows:table(true),landscape:true})}/>
    <button type="button" className="p1-secondary" onClick={()=>downloadCsv(filename+'.csv',table())}>Скачать CSV</button>
    <SaveCopy key={filename+rows.entries.map(e=>e.employeeId+e.day+e.revision).join('|')+rows.employees.map(e=>e.name).join('|')} name={filename+'.csv'} load={async()=>csvBlob(table())}/>
   </>}
  </div>
  {rows&&<p className="p1-file-status">{rows.canEdit&&!readOnly?'Выберите день и внесите отметку вручную. Сохранённые изменения видны руководству и бухгалтерии.':'Отметки вносит инженер. Табель обновляется автоматически каждые 10 секунд.'}</p>}
  <p className="p1-file-status">П· — план до подтверждения, в итог не входит. 8 — полная смена, 0 — отсутствие, Б — больничный, О — отпуск, В — выходной. Пустая ячейка — без отметки.</p>
  {error&&<p className="p1-error" role="alert">{error}</p>}
  {!rows&&!error&&<p>Загружаем табель…</p>}
  {rows&&<div ref={grid} className="p1-timesheet-scroll" tabIndex={0} role="region" aria-label="Табель за месяц"><table className="p1-timesheet-table">
   <thead><tr><th scope="col">ФИО</th>{days.map(number=><th key={number} scope="col" data-today={date(number)===today} data-weekend={[0,6].includes(new Date(date(number)+'T12:00:00Z').getUTCDay())}>{number}</th>)}<th scope="col">Итого, ч</th></tr></thead>
   <tbody>{rows.employees.map(employee=><tr key={employee.id}>
    <th scope="row"><span>{employee.name}</span></th>
    {days.map(number=>{
     const entry=onDate(employee.id,number),day=date(number);
     const openable=!!entry||rows.canEdit&&!readOnly&&employee.active;
     return <td key={number} data-status={entry?.status} data-today={day===today} data-weekend={[0,6].includes(new Date(day+'T12:00:00Z').getUTCDay())}>
      {openable?<button type="button" aria-label={employee.name+' · '+day+' · '+(monthCell(entry)||'без отметки')} onClick={()=>setSelection({employee,day})}>{monthCell(entry)||'＋'}</button>:monthCell(entry)}
     </td>;
    })}<td><strong>{hoursLabel(rowTotal(employee.id))}</strong></td></tr>)}</tbody>
  </table></div>}
  {rows&&month===today.slice(0,7)&&rows.canEdit&&!readOnly&&<details className="p1-panel"><summary>Сегодня · проверить смену</summary>
   {rows.employees.filter(e=>e.active).map(employee=>{
    const entry=entries.get(employee.id+today);
    return <button className="p1-secondary" type="button" key={employee.id} onClick={()=>setSelection({employee,day:today})}>{employee.name} · {monthCell(entry)||'Нет отметки'}</button>
   })}</details>}
  {rows&&!rows.employees.length&&<p>Добавьте сотрудников в справочник цеха.</p>}
  {selection&&<CellEditor key={selection.employee.id+selection.day} selection={selection} entry={currentEntry}
   editable={!!rows?.canEdit&&!readOnly&&(selection.employee.active||!!currentEntry)} onClose={()=>setSelection(null)} onSave={save}/>}
 </section>;
}
