'use client';
import {useEffect,useState} from 'react';

type Result = {
 mode:'synthetic-pilot';
 specification:{id:string;deal_id:string;items:{item_code:string;quantity:string}[]};
 erpnext:{order:string;material_request:string;purchase_order:string;purchase_receipt:string;
  stock_reservation:string;required:number;initial:number;shortage:number;on_hand:number;
  reserved:number;available:number};
};

export default function WorkProcurementPilot(){
 const [result,setResult]=useState<Result|null>(null);
 const [status,setStatus]=useState('Проверяем подключение…');
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setResult(null);setStatus('Проверяем подключение…');
  void fetch('/api/work/procurement-pilot',{signal:controller.signal,cache:'no-store'}).then(async response=>{
   if(!response.ok){
    setStatus(response.status===404?'Подтверждённого тестового заказа пока нет.':'Тестовый контур не подключён или недоступен.');
    return;
   }
   const data:Result=await response.json();
   if(data.mode!=='synthetic-pilot'||!data.specification?.deal_id||!data.erpnext?.stock_reservation)
    throw Error('Несогласованный результат');
   setResult(data);setStatus('Документы подтверждены тестовым прогоном ERPNext.');
  }).catch(()=>{if(!controller.signal.aborted)setStatus('Не удалось получить подтверждение ERPNext.');});
  return ()=>controller.abort();
 },[refresh]);
 return <section className="p1-panel p1-ops-panel" aria-label="Тест закупки и склада">
  <h2>Закупка и резерв в ERPNext</h2>
  <p>Локальный тест: учебный заказ, без реальных закупок и писем поставщикам.</p>
  <p role="status">{status}</p>
  <button type="button" className="p1-secondary" onClick={()=>setRefresh(value=>value+1)}>Обновить результат</button>
  {result&&<div className="p1-ops-grid">
   <article className="p1-ops-card"><h3>Сделка и спецификация</h3>
    <p>Заказ CRM: {result.specification.deal_id}</p><p>Спецификация: {result.specification.id}</p>
    {result.specification.items.map(item=><p key={item.item_code}>{item.item_code}: {item.quantity} шт.</p>)}
    <p>Заказ ERPNext: {result.erpnext.order}</p></article>
   <article className="p1-ops-card"><h3>Потребность, закупка, приёмка</h3>
    <p>Потребность: {result.erpnext.required} шт.; начальный остаток: {result.erpnext.initial} шт.; дефицит: {result.erpnext.shortage} шт.</p>
    <p>Заявка на материалы: {result.erpnext.material_request}</p>
    <p>Закупка: {result.erpnext.purchase_order}</p><p>Приход: {result.erpnext.purchase_receipt}</p></article>
   <article className="p1-ops-card"><h3>Резерв</h3>
    <p>Запись резерва: {result.erpnext.stock_reservation}</p>
    <p>На складе: {result.erpnext.on_hand} шт.</p>
    <p>В резерве: {result.erpnext.reserved} шт.</p>
    <p>Свободно: {result.erpnext.available} шт.</p></article>
  </div>}
 </section>;
}
