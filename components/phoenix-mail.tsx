'use client';
import {useEffect,useState} from 'react';
import {clientId} from '../lib/client-id';
import {billPartyFields,type BillParty} from '../lib/billing-shared';
type Info={connected:boolean;party:BillParty;details:{ogrn:string;okpo:string;okved:string;registration:string;director:string;accountant:string;contact:string;secondPhone:string}};
export default function PhoenixMail({request}:{request:<T>(path:string,body?:unknown)=>Promise<T>}){
 const [info,setInfo]=useState<Info>(),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[id,setId]=useState(clientId);
 useEffect(()=>{let active=true;request<Info>('phoenix-mail').then(r=>{if(active)setInfo(r)}).catch(e=>{if(active)setNotice(e.message)});return()=>{active=false}},[request]);
 async function run(f:()=>Promise<void>){setBusy(true);setNotice('');try{await f()}catch(e){setNotice((e as Error).message)}finally{setBusy(false)}}
 return <section><h3 id="phoenix-mail">Организация и почта для КП</h3>{info&&<>
 <details><summary>{info.party.name} · карточка организации</summary>
 {billPartyFields.map(([k,label])=><p key={k}>{label} — {info.party[k]}</p>)}
 <p>ОГРН {info.details.ogrn} · ОКПО {info.details.okpo} · ОКВЭД {info.details.okved}</p><p>Дата постановки на учёт — {info.details.registration}</p>
 <p>Генеральный директор и главный бухгалтер — {info.details.director}</p><p>Контакт — {info.details.contact} · дополнительный телефон {info.details.secondPhone}</p></details>
 <p>ООО «Партнёр» · {info.party.email||'Почта не указана'} · {info.connected?'Почта подключена':'Ожидает подключения'}</p>
 <p>Ответы клиентов поступают в почту партнёра.</p>
 {info.connected&&<>
 <details><summary>Отправить КП</summary><form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const data=new FormData(form);data.set('id',id);void run(async()=>{const result=await request<{status:string}>('phoenix-mail-send',data);if(result.status==='sent'){setNotice('Письмо принято почтовым сервером');form.reset();setId(clientId())}else if(result.status==='failed'){setNotice('Письмо отклонено. Проверьте поля и повторите отправку.');setId(clientId())}else setNotice('Подтверждение доставки ещё не получено. Проверьте у получателя перед повтором.')})}}>
 <label>Кому<input required type="email" name="to"/></label><label>Тема<input name="subject" required defaultValue="Коммерческое предложение"/></label><label>Текст<textarea required name="body"/></label><label>Файл КП до 10 МБ<input name="file" type="file" required/></label><button disabled={busy}>Отправить КП</button></form></details></>}</>}
 <p role="status">{notice}</p></section>
}
