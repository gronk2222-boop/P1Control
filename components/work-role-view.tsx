'use client';
import {Eye,ArrowLeft} from 'lucide-react';
import {requestableWorkRoles,type RequestableWorkRole} from '../lib/work-roles';
export type ViewRole=''|RequestableWorkRole;
const descriptions:Record<RequestableWorkRole,string>={logistician:'Логист',deputy:'Заместитель директора',manager:'Менеджер',lawyer:'Юрист',marketing:'Маркетинг',engineer:'Инженер',accountant:'Бухгалтер',production:'Производство',installer:'Монтажник'};
const choices=[{value:'' as const,label:'Кабинет руководителя'},...requestableWorkRoles.map(value=>({value,label:descriptions[value]}))];
export default function WorkRoleView({role,member,members,busy,onChange}:{role:ViewRole;member:string;members:{telegramId:string;name:string;role:string;status:string}[];busy:boolean;onChange:(role:ViewRole,member?:string)=>void}){
 const staff=members.filter(m=>m.role===role&&m.status==='active');
 return <>{role&&<div className="p1-role-view-alert" role="status"><span>Режим просмотра · <strong>{descriptions[role]}</strong></span><button className="p1-secondary" disabled={busy} onClick={()=>onChange('')}>Вернуться к руководителю</button></div>}<details className={'p1-role-view '+(role?'is-viewing':'')} open={!!role}>
  <summary className="p1-role-view-title"><Eye size={18}/><b>{role?'Просмотр доступа сотрудника':'Проверить доступ сотрудника'}</b></summary>
  <p>Разделы компании доступны в кабинете руководителя. Здесь проверяются ограничения выбранной роли. </p>
  <div className="p1-role-view-tabs">{choices.map(({value,label})=><button key={value} aria-pressed={role===value} className={role===value?'active':''} disabled={busy} onClick={()=>onChange(value)}>{label}</button>)}</div>
  {role&&<div className="p1-role-view-details"><label>Чей интерфейс показать<select aria-label="Сотрудник для просмотра кабинета" disabled={busy} value={member} onChange={e=>onChange(role,e.target.value)}><option value="">Общий вид роли</option>{staff.map(m=><option key={m.telegramId} value={m.telegramId}>{m.name}</option>)}</select></label><p>{member?'Показаны доступные этому сотруднику записи.':'Выберите сотрудника для проверки его объектов и задач.'} <strong>Режим просмотра: изменения не сохраняются.</strong></p><button className="p1-secondary" disabled={busy} onClick={()=>onChange('')}><ArrowLeft size={16}/>Вернуться к руководителю</button></div>}
 </details></>;
}
