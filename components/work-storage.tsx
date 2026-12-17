'use client';
import {useEffectEvent,useEffect,useState} from 'react';


type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;
type Copy={audit?:{verified:number;finished:number;failed:number};started:number;state:string;checked:number;records:number;files:number;copied:number;tables_count:number};
const local=(at:number)=>new Date(at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'});
type Storage={changes:{id:number;at:number;actor:string;action:string;target:string;detail:string}[];backups:{latest:Copy|null;copies:Copy[]};records:Record<string,number>;files:Record<string,number>;notifications:Record<string,number>;checkedAt:string};

export default function WorkStorage({request}:{request:Request}){
 const [data,setData]=useState<Storage|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const fetchResource=useEffectEvent(request);
 useEffect(()=>{fetchResource<Storage>('storage-status').then(setData).catch(e=>setError(e.message));},[]);
 async function recover(scope='work',started=0){
  if(busy)return;setBusy(true);setError('');
  try{
   const blob=await request<Blob>(started?'saved-archive?started='+started:'recovery-snapshot?scope='+scope),url=URL.createObjectURL(blob);
   const link=document.createElement('a');link.href=url;link.download='P1-CONTROL-'+(started||scope)+'-recovery.ndjson';document.body.appendChild(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function download(){
  if(busy)return;
  setBusy(true);setError('');
  try{
   const payload=await request('backup');
   const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
   const link=document.createElement('a');link.href=url;link.download='P1-CONTROL-'+new Date().toISOString().slice(0,10)+'.json';link.click();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 const delivery:Record<string,string>={pending:'В очереди',retry:'Ожидают повтора',sending:'Отправляются',sent:'Приняты Telegram',failed:'Ошибки',unknown:'Без подтверждения',cancelled:'Отменены'};
 return <section className="p1-panel p1-ops-panel">
  <h2>Хранение данных</h2>
  {error&&<p className="p1-error" role="alert">{error}</p>}
  {!data&&!error&&<p>Проверяем реестры…</p>}
  {data?.backups&&<div className="p1-ops-form">
   <h3>Ежедневные резервные копии</h3>
   <p>До 7 последних копий рабочих записей и вложений. База знаний выгружается отдельно.</p>
   {!data.backups.latest&&<p role="status">Ожидается первый цикл резервирования.</p>}
   {data.backups.latest?.state==='failed'&&<p className="p1-error" role="alert">Копия не подтверждена. Система повторит проверку.</p>}
   {data.backups.latest&&['running','copying'].includes(data.backups.latest.state)&&<p role="status">Идёт проверка вложений · {data.backups.latest.copied} из {data.backups.latest.files}</p>}
   {data.backups.copies.map(copy=><div key={copy.started}><b>{local(copy.started)} МСК</b>
    <p>{copy.tables_count} таблиц · {copy.records} записей · {copy.files} файлов. Первичная проверка завершена {local(copy.checked)} МСК.</p>
    {copy.audit?.failed?<p role="alert" className="p1-error">Повторное чтение не удалось. Выберите другую проверенную копию.</p>
     :copy.audit?.finished?<p>Архив повторно прочитан {local(copy.audit.finished)} МСК · {copy.audit.verified} из {copy.files} файлов.</p>
     :copy.audit?<p>Повторное чтение · {copy.audit.verified} из {copy.files} файлов проверено.</p>
     :<p>Повторное чтение пока не подтверждено.</p>}
    <button type="button" className="p1-secondary" disabled={busy||!!copy.audit?.failed} onClick={()=>recover('work',copy.started)}>Скачать копию от {local(copy.started)}</button>
   </div>)}
   <p className="p1-ops-muted">В хранилище копия зашифрована. В скачанном архиве записи доступны для чтения. Храните его на защищённом носителе. Восстанавливайте в отдельную пустую базу.</p>
   <button type="button" className="p1-link" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{setData(await request<Storage>('storage-status'))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}>Обновить статус</button>
  </div>}
  {!!data?.changes?.length&&<details className="p1-ops-form"><summary>История прав и документов · последние 30 изменений</summary>
   {data.changes.map(entry=><p key={entry.id}><b>{entry.action} · {entry.target}</b><br/>{entry.detail} · {entry.actor} · {local(entry.at)} МСК</p>)}
  </details>}
  {data&&<><p className="p1-ops-muted">Сверено {new Date(data.checkedAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК</p>
   <div className="p1-ops-grid">
    {[['Рабочие записи',data.records],['Документы в реестрах',data.files],['Очередь уведомлений',Object.fromEntries(Object.entries(data.notifications).map(([key,count])=>[delivery[key]??key,count]))]].map(([title,counts])=><article className="p1-ops-card" key={String(title)}><h3>{String(title)}</h3>{Object.entries(counts).map(([label,count])=><p key={label}>{label} · <b>{count}</b></p>)}</article>)}
   </div></>}
  <div className="p1-ops-form">
   <h3>Архив для восстановления</h3><p className="p1-ops-muted">Рабочие таблицы и зашифрованные оригиналы вложений с контрольными суммами. Храните архив в закрытом месте. Для открытия восстановленных вложений нужны действующие ключи хранения.</p>
   <button className="p1-primary" type="button" disabled={busy} onClick={()=>recover()}>Скачать архив с файлами</button>
   <button className="p1-secondary" type="button" disabled={busy} onClick={()=>recover('knowledge')}>Скачать архив базы знаний</button>
  </div>
  <div className="p1-ops-form">
   <h3>Экспорт рабочих записей</h3><p className="p1-ops-muted">JSON содержит рабочие записи, бухгалтерский реестр и опись вложений. Сами вложения хранятся отдельно. Для восстановления всей CRM нужна копия базы и файлов.</p>
   <button className="p1-primary" type="button" disabled={busy} onClick={download}>{busy?'Готовим экспорт…':'Скачать JSON'}</button>
  </div>
 </section>;
}
