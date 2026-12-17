import type {ReactNode} from 'react';
import {Phone,Mail} from 'lucide-react';
import {contactChannels,type ContactChannel} from '../lib/workflow-shared';

export function ObjectTabs({active,change,count,history=true}:{active:string;change:(tab:string)=>void;count:number;history?:boolean}){
 return <div className="p1-card-tabs">{['Обзор','Задачи','Работа',...(history?['История']:[])].map(tab=><button type="button" key={tab} aria-pressed={active===tab} className={active===tab?'active':''} onClick={()=>change(tab)}>{tab}{tab==='Задачи'&&<b>{count}</b>}</button>)}</div>;
}
export function Field({label,value}:{label:string;value?:string}){return value===undefined?null:<div className="p1-field"><small>{label}</small><strong>{value}</strong></div>}
export function Contact({phone,email}:{phone?:string;email?:string}){return <div className="p1-contact">{phone&&<a href={'tel:'+phone.replace(/[^+\d]/g,'')}><Phone size={15}/>{phone}</a>}{email&&<a href={'mailto:'+encodeURIComponent(email)}><Mail size={15}/>{email}</a>}</div>}
type Details={address?:string;system?:string;quantity?:number;area?:number;due:string;managerName?:string;phone?:string;email?:string;contactChannel?:ContactChannel;telegramContact?:string;maxContact?:string};
export function ObjectOverview({order,children,contacts}:{order:Details;children?:ReactNode;contacts:boolean}){
 const address=order.address&&/[а-яёa-z0-9]/i.test(order.address)?order.address:'Адрес объекта не указан';
 return <>
 <div className="p1-card-info">
  <Field label="Адрес" value={address}/>
  <Field label="Система / конструкции" value={order.system}/>
  <Field label="Объём" value={[order.quantity!==undefined?order.quantity+' шт.':'',order.area!==undefined?order.area.toLocaleString('ru-RU')+' м²':''].filter(Boolean).join(' · ')||undefined}/>
  <Field label="Плановый срок" value={order.due?.split('-').reverse().join('.')}/>
  <Field label="Менеджер" value={order.managerName||'Не назначен'}/>
  {children}
 </div>
 {contacts&&<><Contact phone={order.phone} email={order.email}/><div className="p1-object-channels">
 {order.contactChannel&&order.contactChannel!=='unspecified'&&<Field label="Предпочтительный канал связи" value={contactChannels[order.contactChannel]}/>}
 <Field label="Telegram" value={order.telegramContact||undefined}/><Field label="MAX" value={order.maxContact||undefined}/></div></>}
 </>;
}
