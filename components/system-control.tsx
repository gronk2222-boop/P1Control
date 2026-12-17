'use client';
import {useLayoutEffect,useEffect,useRef,useState} from 'react';

type Snapshot={
 health:{checked:number;delivery:string;issues:string[];staff:{name:string;role:string;session:boolean;ok:boolean|null;loaded:number|null;narrow?:number|null;wide?:number|null;accepted?:number|null}[]};
 checked:number;bot:string;enabled:boolean;counts:Record<string,number>;
 scheduler:{started:number;result:string}|null;
 errors:{updated_at:number;name:string|null;state:string;error_code:number|null}[];
 members:{name:string;status:string}[];unlinked:string[];
};
const time=(n:number)=>new Date(n).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'});
const results:Record<string,string>={running:'выполняется',ready:'завершён',paused:'отправка приостановлена',not_configured:'бот не настроен',error:'ошибка обработки'};
const states:Record<string,string>={retry:'ожидает повтора',failed:'ошибка доставки',unknown:'доставка не подтверждена'};
export default function SystemControl({request}:{request:<T>(path:string)=>Promise<T>}){
 const [data,setData]=useState<Snapshot|null>(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 const api=useRef(request);
 useLayoutEffect(()=>{api.current=request;},[request]);
 useEffect(()=>{
  let live=true,timer:ReturnType<typeof setTimeout>;
  async function load(){
   try{const snapshot=await api.current<Snapshot>('system-control');if(live){setData(snapshot);setError('')}}
   catch{if(live)setError('Не удалось получить состояние CRM. Проверьте соединение и доступ.')}
   finally{if(live)timer=setTimeout(load,60000)}
  }
  void load();
  return ()=>{live=false;clearTimeout(timer)};
 },[refresh]);
 return <section className="p1-panel"><div className="p1-section-head"><h2>Системный контроль</h2><button onClick={()=>setRefresh(n=>n+1)}>Обновить</button></div>
 {error&&<p role="alert">{error}</p>}
 {!data&&!error&&<p>Проверяем CRM и Telegram…</p>}
 {data&&<><p>Проверено {time(data.checked)} МСК · обновление каждую минуту</p>
 <p>CRM и база данных · {error?'последняя проверка не удалась':'на связи'}</p><p>Служебный бот · {data.bot}. Отправка {data.enabled?'включена':'приостановлена'}.</p>
 <p>Последний запуск обработчика планировщика · {data.scheduler?time(data.scheduler.started)+' МСК · '+(results[data.scheduler.result]??data.scheduler.result):'ожидаем первый запуск после обновления'}</p>
 <p>Отправлено за всё время · {data.counts.sent??0}. Ожидают отправки · {(data.counts.pending??0)+(data.counts.retry??0)}. В процессе · {data.counts.sending??0}.</p>
 <h3>Автоматический контроль</h3>
 <p>{data.health.checked?'Последний цикл '+time(data.health.checked)+' МСК':'Ожидаем первый цикл'}</p>
 {data.health.checked>0&&data.checked-data.health.checked>900000&&<p role="alert">Нет новой проверки более 15 минут</p>}
 {data.health.issues.map(issue=><p role="alert" key={issue}>{issue}</p>)}
 {data.health.delivery==='failed'&&<p role="alert">Telegram не подтвердил оповещение руководителя</p>}
 <h3>Приёмка кабинетов</h3>
 <p>Данные сформированы для {data.health.staff.filter(p=>p.ok).length} из {data.health.staff.length}. За последние сутки открыли кабинет {data.health.staff.filter(p=>p.loaded&&p.loaded>=data.checked-86400000).length} из {data.health.staff.length}.</p>
 <p>Ширина окна при загрузке кабинета учитывается с версии 235. Узкое окно — до 768 пикселей включительно. Прочерк означает, что отметки пока нет. Telegram подтверждает приём сообщения сервисом, прочтение сотрудником неизвестно.</p>
 {data.health.staff.map((person,index)=><article className="p1-panel" key={index}>
  <strong>{person.name} · {person.role}</strong>
  <p>Данные по роли · {person.ok===null?'ожидаем проверку':person.ok?'сформированы':'ошибка'}</p>
  <p>{person.session?'Есть сеанс с неистёкшим сроком':'Нет действующих сеансов'}</p>
  <p>{person.loaded?'Последняя загрузка кабинета · '+time(person.loaded)+' МСК':'Открытие пока не подтверждено'}</p>
  <p>Узкое окно · {person.narrow?time(person.narrow)+' МСК':'—'}<br/>Широкое окно · {person.wide?time(person.wide)+' МСК':'—'}</p>
  <p>Последнее подтверждение Telegram · {person.accepted?time(person.accepted)+' МСК':'—'}</p>
 </article>)}
 <h3>Ошибки доставки</h3>{data.errors.length?<ul>{data.errors.map((e,i)=><li key={i}>{time(e.updated_at)} · {e.name||'Получатель'} · {states[e.state]}{e.error_code?' · Telegram '+e.error_code:''}</li>)}</ul>:<p>Ошибок в очереди нет.</p>}
 <h3>Сотрудники без подключения</h3>{!data.members.length&&!data.unlinked.length&&<p>В реестрах CRM таких записей нет.</p>}
 <ul>{data.members.map((m,i)=><li key={'m'+i}>{m.name} · {m.status==='pending'?'ожидает допуска':'доступ отозван'}</li>)}{data.unlinked.map((name,i)=><li key={'i'+i}>{name} · карточка монтажника без привязки к Telegram</li>)}</ul></>}
 </section>
}
