'use client';

export type AssignmentSource={managerId?:string;engineerId?:string;engineerName?:string;productionId?:string;productionName?:string;installerId?:string;installerName?:string};
export type AssignmentDraft=Required<AssignmentSource>;
type Staff={id:string;name:string;role:string};
export const manualAssignment='__manual__';
export const assignmentFields=[
 {id:'engineerId',name:'engineerName',role:'engineer',label:'Инженер',manualLabel:'Имя инженера',placeholder:'Например, Иван Петров',empty:'В команде пока нет инженеров.'},
 {id:'productionId',name:'productionName',role:'production',label:'Производство',manualLabel:'Название производства или имя ответственного',placeholder:'Например, цех на Южной',empty:'В команде пока нет сотрудников производства.'},
 {id:'installerId',name:'installerName',role:'installer',label:'Монтажная бригада',manualLabel:'Название бригады или имя бригадира',placeholder:'Например, бригада Сергея',empty:'В команде пока нет монтажников.'},
] as const;

export function draftAssignments(order:AssignmentSource):AssignmentDraft{
 const draft:AssignmentDraft={managerId:order.managerId||'',engineerId:'',engineerName:'',productionId:'',productionName:'',installerId:'',installerName:''};
 for(const field of assignmentFields){
  const id=order[field.id]||'',name=order[field.name]||'';
  draft[field.id]=id||(name?manualAssignment:'');
  draft[field.name]=id?'':name;
 }
 return draft;
}

export function assignmentPayload(draft:AssignmentDraft,isDirector:boolean){
 const body:Record<string,string>={};
 if(isDirector&&draft.managerId)body.managerId=draft.managerId;
 for(const field of assignmentFields){
  const manual=draft[field.id]===manualAssignment;
  body[field.id]=manual?'':draft[field.id];
  body[field.name]=manual?draft[field.name].trim():'';
 }
 return body;
}

export function assignmentDisplay(order:AssignmentSource,field:typeof assignmentFields[number],staff:Staff[]){
 return order[field.id]?staff.find(person=>person.id===order[field.id])?.name||'Сотрудник больше недоступен':order[field.name]||'Не назначен';
}

export default function WorkAssignments({values,onChange,staff,isDirector,isOwner,busy,conflict,saved,onTeam,onReload,onSave,onError}:{
 values:AssignmentDraft;onChange:(value:AssignmentDraft)=>void;staff:Staff[];isDirector:boolean;isOwner:boolean;busy:boolean;conflict:boolean;saved:boolean;
 onTeam:()=>void;onReload:()=>void;onSave:()=>void;onError:(message:string)=>void;
}){
 const managers=staff.filter(person=>['director','manager'].includes(person.role));
 return <form className="p1-form p1-assignment" onSubmit={event=>{
  event.preventDefault();
  const empty=assignmentFields.find(field=>values[field.id]===manualAssignment&&!values[field.name].trim());
  if(empty){onError('Заполните поле «'+empty.manualLabel+'» или выберите «Не назначен».');return;}
  onSave();
 }}>
  <div className="p1-assignment-heading">
   <h3>Ответственные по объекту</h3>
   <p>Выберите сотрудника команды или укажите имя вручную.</p>
   {isOwner?<button type="button" className="p1-link" disabled={busy} onClick={onTeam}>Открыть «Команду»</button>:<p>Для подключения сотрудников к кабинету обратитесь к руководителю.</p>}
  </div>
  {isDirector&&<label>Менеджер<select disabled={busy} value={values.managerId} onChange={event=>onChange({...values,managerId:event.target.value})}>
   <option value="">Не менять</option>
   {!!values.managerId&&!managers.some(person=>person.id===values.managerId)&&<option value={values.managerId}>Сотрудник больше недоступен</option>}
   {managers.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
  </select></label>}
  {assignmentFields.map(field=>{
   const candidates=staff.filter(person=>person.role===field.role),manual=values[field.id]===manualAssignment;
   const unavailable=!!values[field.id]&&!manual&&!candidates.some(person=>person.id===values[field.id]);
   const hintId='assignment-hint-'+field.id;
   return <div className="p1-assignment-field" key={field.id}>
    <label>{field.label}<select disabled={busy} value={values[field.id]} aria-describedby={!candidates.length||unavailable?hintId:undefined} onChange={event=>onChange({...values,[field.id]:event.target.value,[field.name]:event.target.value===manualAssignment?values[field.name]:''})}>
     <option value="">Не назначен</option>
     {unavailable&&<option value={values[field.id]}>Сотрудник больше недоступен</option>}
     {candidates.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
     <option value={manualAssignment}>Указать вручную</option>
    </select></label>
    {unavailable?<p className="p1-assignment-hint" id={hintId}>У сотрудника изменились роль или доступ. Выберите другого исполнителя или укажите имя вручную.</p>:!candidates.length&&<p className="p1-assignment-hint" id={hintId}>{field.empty}{!manual&&<> <button type="button" className="p1-link" disabled={busy} onClick={()=>onChange({...values,[field.id]:manualAssignment})}>Указать вручную</button></>}</p>}
    {manual&&<label className="p1-manual-assignment">{field.manualLabel}<input value={values[field.name]} disabled={busy} required maxLength={120} autoComplete="off" placeholder={field.placeholder} onChange={event=>onChange({...values,[field.name]:event.target.value})}/></label>}
   </div>;
  })}
  {assignmentFields.some(field=>values[field.id]===manualAssignment)&&<p className="p1-assignment-note">Имя сохранится в карточке объекта. Для работы с задачами в кабинете сотрудника нужно подключить к команде; до этого задачи остаются у менеджера.</p>}
  {conflict&&<div className="p1-assignment-conflict" role="alert"><p>Ответственных изменили после открытия карточки. Ваш ввод остался в форме. Перед сохранением загрузите актуальные назначения.</p><button type="button" className="p1-link" disabled={busy} onClick={onReload}>Заменить мой ввод актуальными назначениями</button></div>}
  <button type="submit" className="p1-secondary p1-wide" disabled={busy||conflict}>{busy?'Сохраняем…':'Сохранить ответственных'}</button>
  {saved&&<div className="p1-success" role="status">Ответственные сохранены</div>}
 </form>;
}
