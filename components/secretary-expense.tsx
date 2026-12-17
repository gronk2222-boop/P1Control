'use client';
import {useEffectEvent,useEffect,useState} from 'react';

import {expenseKinds} from '../lib/order-pack';
import {addressedOrders} from '../lib/object-address';
import {clientId} from '../lib/client-id';

type OrderChoice={id:string;title:string;client?:string;address?:string};
type Upload={id:string;group:string;name:string};
type Request=<T>(path:string,body?:unknown)=>Promise<T>;
export const expenseCommand=(s:string)=>/(разнес|разнести|отнес|отнести|прикреп|привяж|привяз|распредел)/i.test(s)&&/сч[её]т/i.test(s);

export default function SecretaryExpense({command,orders,request,close}:{command:string;orders:OrderChoice[];request:Request;close:()=>void}){
 const words=command.toLocaleLowerCase('ru');
 const matches=addressedOrders(orders,command);
 const [order,setOrder]=useState(matches.length===1?matches[0].id:'');
 const [kind,setKind]=useState(/покраск/i.test(words)?'expense_paint':/стекл|стёкл/i.test(words)?'expense_glass':/переработ/i.test(words)?'expense_production':/алюмин|профил|материал/i.test(words)?'expense_material':'');
 const [uploads,setUploads]=useState<Upload[]>([]),[selected,setSelected]=useState('');
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[done,setDone]=useState(false);
 const [id]=useState(clientId);
 const fetchResource=useEffectEvent(request);
 useEffect(()=>{let active=true;fetchResource<Upload[]>('visible-uploads').then(rows=>{
  if(!active)return;
  setUploads(rows);
  const number=words.match(/сч[её]т\s*(?:№|номер)?\s*(\d+)/)?.[1];
  const found=rows.filter(r=>words.includes(r.name.toLowerCase())||number&&r.name.match(/\d+/g)?.includes(number));
  if(found.length===1)setSelected(found[0].group+'/'+found[0].id);
 }).catch(e=>{if(active)setNotice(e.message)});return()=>{active=false}},[words]);
 async function save(){
  setBusy(true);setNotice('');
  try{
   const source=uploads.find(r=>r.group+'/'+r.id===selected);
   const attachment=file||(source&&new File([await request<Blob>('visible-upload/'+selected)],source.name));
   if(!attachment)throw new Error('Выберите счёт');
   const body=new FormData();
   for(const [k,v] of Object.entries({id,orderId:order,kind,title:attachment.name.slice(0,120)}))body.set(k,v);
   body.set('file',attachment);
   await request('engineering-file-upload',body);
   setDone(true);setNotice('Счёт прикреплён к заказу «'+orders.find(o=>o.id===order)?.title+'».');
  }catch(e){setNotice((e as Error).message)}finally{setBusy(false)}
 }
 return <form className="p1-form" onSubmit={e=>{e.preventDefault();void save()}}>
 <h3>Прикрепить счёт поставщика</h3>
 <fieldset disabled={busy||done}>
 <label>Заказ<select value={order} required onChange={e=>setOrder(e.target.value)}><option value="">Выберите заказ</option>{orders.map(o=><option key={o.id} value={o.id}>{o.address||o.title} · {o.title} · {o.id}</option>)}</select></label>
 <label>Расход<select value={kind} required onChange={e=>setKind(e.target.value)}><option value="">Выберите вид расхода</option>{Object.entries(expenseKinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Файл из CRM<select disabled={!!file} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Выберите файл</option>{uploads.map(f=><option key={f.group+'/'+f.id} value={f.group+'/'+f.id}>{f.name}</option>)}</select></label>
 <label>Или с устройства<input type="file" onChange={e=>setFile(e.target.files?.[0]||null)}/></label></fieldset>
 {notice&&<p role="status">{notice}</p>}{!done&&<button disabled={busy||!order||!kind||(!file&&!selected)}>Прикрепить к заказу</button>}<button type="button" disabled={busy} onClick={close}>Закрыть</button></form>
}
