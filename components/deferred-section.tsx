'use client';

import {shareImport} from '../lib/work-home';
import {lazy, Suspense, useState, type ComponentType} from 'react';

// Each section has its own loading state. Keep the shell, navigation and
// neighbouring forms mounted if the network fails during an import.
export function deferredSection<P extends object>(load:()=>Promise<{default:ComponentType<P>}>) {
 let resolved:ComponentType<P>|undefined;
 const fetchComponent=shareImport(async()=>{
  const loaded=await load();
  resolved=loaded.default;
  return loaded;
 });
 function Retry(props:P){
  const [busy,setBusy]=useState(false);
  const [Section,setSection]=useState(()=>resolved);
  if(Section)return <Section {...props}/>;
  async function retry(){
   setBusy(true);
   try{
    const loaded=await fetchComponent();
    setSection(()=>loaded.default);
   }catch{setBusy(false)}
  }
  return <section className="p1-panel" role="alert">
   <p>Не удалось загрузить раздел. Проверьте соединение и повторите попытку.</p>
   <button type="button" className="p1-secondary" disabled={busy} onClick={retry}>{busy?'Загрузка…':'Повторить загрузку раздела'}</button>
   <p>Если ошибка повторяется, сохраните открытые формы и обновите страницу.</p>
  </section>;
 }
 const Section=lazy(()=>fetchComponent().catch(()=>({default:Retry})));
 function DeferredSection(props:P){
  return <Suspense fallback={<div className="p1-panel" role="status">Загрузка раздела…</div>}>
   <Section {...props}/>
  </Suspense>;
 }
 // A failed speculative import must still allow the normal render to retry.
 return Object.assign(DeferredSection,{preload:()=>{void fetchComponent().catch(()=>undefined)}});
}
