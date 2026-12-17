'use client';
import {useLayoutEffect,useState} from 'react';
import {draftStore} from '../lib/work-resilience';

export default function CardDraft({scope,kind,id,form,reset,disabled}:{scope:string;kind:string;id:string;form:Record<string,string>;reset:()=>void;disabled:boolean}){
 const [failed,setFailed]=useState(false);
 useLayoutEffect(()=>{
  if(!scope)return;
  const ok=draftStore(scope,kind,form).save(id,form);
  let active=true;
  queueMicrotask(()=>{if(active)setFailed(!ok)});
  return ()=>{active=false};
 },[scope,kind,id,form]);
 if(!scope)return null;
 return <div className="p1-action-row"><small role="status">{failed?'Черновик не сохранён. Не закрывайте форму.':'Черновик в этой вкладке · до 8 часов. В CRM попадёт после сохранения.'}</small>
 <button type="button" className="p1-link" disabled={disabled} onClick={()=>{if(window.confirm('Очистить черновик и начать заново?')){draftStore(scope,kind,form).remove();reset()}}}>Начать заново</button></div>;
}
