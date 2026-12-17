'use client';
import SupplierDossier from './work-supplier-dossier';
import {useEffect,useRef,useState} from 'react';
import WorkCorporateMail from "./work-corporate-mail";
import {catalogFields,type CatalogValues} from '../lib/catalog-fields';
export type DirectoryRow=CatalogValues&{revision:number;key:string;region:string;status:string;assigned:string[];name:string;category:string;address:string;details:string;phone:string;email:string;website:string};
export function CompanyDirectory({title,rows,close,managers,request,director,initialKey}:{initialKey?:string;director:boolean;managers:{name:string;telegramId:string}[];request:<T>(path:string,body?:unknown)=>Promise<T>;title:string;rows:DirectoryRow[];close:()=>void}){
 const [items,setItems]=useState(rows),[compose,setCompose]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 async function assign(row:DirectoryRow, manager:string,allow:boolean){
  setSaving(true);setError('');
  try{await request('catalog-access',{company:row.key,manager,allow});
   setItems(old=>old.map(item=>item.key===row.key?{...item,assigned:allow?[...item.assigned,manager]:item.assigned.filter(id=>id!==manager)}:item));
  }catch(e){setError((e as Error).message)}finally{setSaving(false)}
 }
 const [draft,setDraft]=useState<CatalogValues|null>(null),[notice,setNotice]=useState('');
 async function save(row:DirectoryRow){
  if(!draft||saving)return;
  setSaving(true);setError('');
  try{
   const updated=await request<{fields:CatalogValues;revision:number}>('catalog-save',{key:row.key,revision:row.revision,fields:draft});
   setItems(old=>old.map(r=>r.key===row.key?{...r,...updated.fields,revision:updated.revision}:r));
   setDraft(null);setNotice('Карточка сохранена');
  }catch(e){setError((e as Error).message)}finally{setSaving(false)}
 }
 const [selected,setSelected]=useState(initialKey??'');
 const row=items.find(item=>item.key===selected);
 const dialog=useRef<HTMLDialogElement>(null);
 const [query,setQuery]=useState(''),[region,setRegion]=useState('');
 const regions=[...new Set(items.map(item=>item.region))].sort((a,b)=>a.localeCompare(b,'ru'));
 useEffect(()=>{dialog.current?.showModal()},[]);
 const visible=items.filter(row=>(!region||row.region===region)&&Object.values(row).join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <dialog ref={dialog} onClose={close} style={{margin:'auto',width:'min(960px,95vw)',maxHeight:'85vh',padding:'1.25rem',borderRadius:12}}>
 <header className="p1-section-head"><h2>{title}</h2><button onClick={()=>dialog.current?.close()}>Закрыть</button></header>
 {error&&<p role="alert">{error}</p>}
 {!row?<><div className="p1-filter-row">
 <label>Регион<select value={region} onChange={e=>setRegion(e.target.value)}><option value="">Все</option>{regions.map(name=><option key={name}>{name}</option>)}</select></label>
 <label>Поиск<input placeholder="Компания, город, специализация" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
 <div className="p1-department-list">{visible.map(item=><button key={item.key} className="p1-department-card" onClick={()=>{setCompose('');setDraft(null);setNotice('');setError('');setSelected(item.key)}}><strong>{item.name}</strong><span>{item.region}</span></button>)}</div>
 {!visible.length&&<p>Компании не найдены.</p>}</>:<section><button onClick={()=>setSelected('')}>← К списку</button><h3>{row.name}</h3>
 {notice&&<p role="status">{notice}</p>}
 {draft?<form className="p1-form" onSubmit={e=>{e.preventDefault();save(row)}}>{(Object.keys(catalogFields) as (keyof CatalogValues)[]).map(k=><label key={k}>{catalogFields[k]}{k==='notes'||k==='details'?<textarea value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/>:<input type={k==='managerEmail'?'email':'text'} required={k==='region'||k==='name'} value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/>}</label>)}<button disabled={saving}>Сохранить карточку</button><button type="button" disabled={saving} onClick={()=>setDraft(null)}>Отмена</button></form>:<>
 <button onClick={()=>{setNotice('');setDraft(Object.fromEntries(Object.keys(catalogFields).map(k=>[k,row[k as keyof CatalogValues]])) as CatalogValues)}}>Редактировать карточку</button>
 <label>Статус поставщика <select disabled={!director||saving} value={row.status} onChange={async e=>{const status=e.target.value;setSaving(true);try{await request('catalog-status',{company:row.key,status});setItems(old=>old.map(r=>r.key===row.key?{...r,status}:r))}catch(err){setError((err as Error).message)}finally{setSaving(false)}}}>{['На проверке','Одобрен','В резерве','Приостановлен'].map(v=><option key={v}>{v}</option>)}</select></label>
 <p>{row.category}</p><p>{row.address}</p>
 {row.phone.split(';').filter(Boolean).map(phone=><p key={phone}><a href={'tel:'+phone.replace(/[^+0-9]/g,'')}>{phone.trim()}</a></p>)}
 {row.email.split(/[;,\s]+/).filter(e=>e.includes('@')).map(email=><p key={email}><a href={'mailto:'+email+'?subject='+encodeURIComponent('Запрос стоимости от Производства №1')}>{email}</a></p>)}
 {row.website.split(/[;,\s]+/).filter(s=>s.includes('.')).map(site=><p key={site}><a target="_blank" rel="noreferrer" href={'https://'+site.replace(/^https?:\/\//,'')}>{site}</a></p>)}
 {(row.phone||row.email)&&<button onClick={()=>navigator.clipboard.writeText([row.phone,row.email].filter(Boolean).join(' · ')).catch(()=>setError('Выделите контакт и скопируйте вручную'))}>Скопировать контакты</button>}
 <h4>Менеджер поставщика для Производства №1</h4>
 <p>{row.managerName||'Имя не указано'}</p>
 {row.managerPhone&&<p><a href={'tel:'+row.managerPhone.replace(/[^+0-9]/g,'')}>{row.managerPhone}</a></p>}
 {row.managerEmail&&<p><a href={'mailto:'+row.managerEmail}>{row.managerEmail}</a></p>}
 <SupplierDossier key={row.key} company={row.key} request={request}/>
 <details><summary>Примечания</summary><p style={{whiteSpace:'pre-wrap'}}>{row.notes||'Примечаний пока нет'}</p></details>
 <div>{managers.length>0&&<h4>Доступ менеджеров</h4>}{managers.map(m=><label key={m.telegramId}><input type="checkbox" disabled={saving} checked={row.assigned.includes(m.telegramId)} onChange={e=>assign(row,m.telegramId,e.target.checked)}/>{m.name} </label>)}</div>
 {(row.managerEmail||row.email.includes('@'))&&<button onClick={()=>setCompose(compose===row.key?'':row.key)}>Запросить стоимость</button>}
 {compose===row.key&&<WorkCorporateMail request={request} mode="mail" readOnly={false} recipient={row.managerEmail||row.email.split(/[;,\s]+/)[0]}/>}
 <small>{row.details}</small></>}</section>}</dialog>
}
