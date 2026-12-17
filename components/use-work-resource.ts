'use client';
import {useEffect,useEffectEvent,useRef} from 'react';

type Request=<T>(path:string)=>Promise<T>;

// The endpoint identifies the data. Updated callbacks must not restart polling.
// Explicit reloads supersede in-flight reads, including reads of the previous endpoint.
export function useWorkResource<T>(
 path:string|null,request:Request,accept:(data:T)=>void,report:(message:string)=>void,interval=0
){
 const version=useRef(0);
 async function reload(){
  if(path===null)return;
  const current=++version.current;
  try{
   const result=await request<T>(path);
   if(current===version.current)accept(result);
  }catch(error){
   if(current===version.current)throw error;
  }
 }
 const read=useEffectEvent(reload);
 const invalidate=useEffectEvent(()=>{version.current++});
 const failed=useEffectEvent((error:unknown)=>report(error instanceof Error?error.message:'Не удалось загрузить данные'));
 useEffect(()=>{
  if(path===null)return;
  let pending=false;
  async function refresh(){
   if(pending)return;
   pending=true;
   try{await read()}catch(error){failed(error)}finally{pending=false}
  }
  const online=()=>{void refresh()};
  window.addEventListener("online",online);
  void refresh();
  const timer=interval?window.setInterval(()=>{if(document.visibilityState==='visible')void refresh()},interval):undefined;
  return ()=>{window.removeEventListener("online",online);invalidate();window.clearInterval(timer)};
 },[path,interval]);
 return reload;
}
