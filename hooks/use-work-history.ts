'use client';
import {telegramApp} from '../lib/work-startup';
import {historyStamp} from '../lib/work-back';
import {clientId} from '../lib/client-id';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';

type Location<S>={key:string;snapshot:S;scroll:number};
type Options<S>={scope:string|null;routeKey:string;snapshot:S;busy:boolean;restore:(snapshot:S)=>void;home:()=>void;closeExtra:()=>boolean;extraOpen:boolean};
 const nativeDialog=()=>Array.from(document.querySelectorAll<HTMLDialogElement>('dialog.p1-profile-dialog[open]')).at(-1)??null;
 function closeNative(){
  const dialog=nativeDialog();if(!dialog)return false;
  dialog.querySelector<HTMLButtonElement>('header button[aria-label="Закрыть карточку"]')?.click();
  return true;
 }
 function localBack(){
  const nodes=Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-p1-local-back]')).filter(button=>!button.closest('[inert]')&&button.getClientRects().length>0);
  return nodes.filter(button=>button.closest('form')).at(-1)??nodes.at(-1);
 }
 function closeLocal(){const button=localBack();if(!button)return false;button.click();return true;}

export default function useWorkHistory<S>(options:Options<S>){
 const current=useRef(options);
 useLayoutEffect(()=>{current.current=options},[options]);
 const state=useRef<{scope:string|null;id:string;items:Location<S>[];index:number;restoring:boolean;pendingBack:boolean;replaceNext:boolean}>({scope:null,id:'',items:[],index:0,restoring:false,pendingBack:false,replaceNext:false});
 const [nativeOpen,setNativeOpen]=useState(false),[localOpen,setLocalOpen]=useState(false);
 const pendingTimer=useRef<number|undefined>(undefined);
 const previous=useCallback(()=>{
  const s=state.current;
  if(s.pendingBack||s.index<1)return;
  const id=s.id,index=s.index;
  s.pendingBack=true;
  // Embedded browsers can ignore history.back(). Restore the same scoped screen locally.
  const recover=()=>{
   if(!s.pendingBack||s.id!==id||s.index!==index)return;
   s.pendingBack=false;
   if(current.current.busy)return;
   s.index=index-1;s.restoring=true;
   historyStamp(window.history,id,s.index,false);
   current.current.restore(s.items[s.index].snapshot);
   requestAnimationFrame(()=>window.scrollTo(0,s.items[s.index]?.scroll??0));
  };
  window.clearTimeout(pendingTimer.current);
  pendingTimer.current=window.setTimeout(recover,500);
  try{
   const entry=window.history.state?.p1WorkNav;
   if(entry?.id!==id||entry.index!==index)recover();
   else window.history.back();
  }catch{recover()}
 },[]);
 const back=useCallback(()=>{
  const s=state.current,o=current.current;
  if(o.busy)return;
  if(closeNative()||o.closeExtra()||closeLocal())return;
  if(s.index>0)previous();else {s.replaceNext=true;o.home();}
 },[previous]);
 useEffect(()=>{
  const s=state.current,o=current.current;
  if(!o.scope){s.scope=null;s.items=[];s.index=0;return;}
  if(s.scope!==o.scope){
   s.scope=o.scope;s.id=clientId();s.items=[{key:o.routeKey,snapshot:o.snapshot,scroll:window.scrollY}];s.index=0;s.restoring=false;s.pendingBack=false;s.replaceNext=false;
   historyStamp(window.history,s.id,0,false);return;
  }
  if(s.pendingBack)return;
  if(s.restoring){s.restoring=false;s.items[s.index].snapshot=o.snapshot;return;}
  if(s.items[s.index]?.key===o.routeKey){s.items[s.index].snapshot=o.snapshot;return;}
  if(s.replaceNext){s.replaceNext=false;s.items[s.index]={key:o.routeKey,snapshot:o.snapshot,scroll:0};historyStamp(window.history,s.id,s.index,false);window.scrollTo(0,0);return;}
  if(s.index>0&&s.items[s.index-1].key===o.routeKey){previous();return;}
  s.items=s.items.slice(0,s.index+1);s.items.push({key:o.routeKey,snapshot:o.snapshot,scroll:0});s.index++;
  historyStamp(window.history,s.id,s.index,true);window.scrollTo(0,0);
 });
 useEffect(()=>{
  function pop(e:PopStateEvent){
   const s=state.current,o=current.current,entry=e.state?.p1WorkNav;
   if(!s.scope)return;
   if(s.pendingBack&&entry?.id!==s.id)return;
   window.clearTimeout(pendingTimer.current);
   s.pendingBack=false;
   if(o.busy||nativeDialog()||o.extraOpen||localBack()){
    if(!o.busy&&!closeNative()&&!o.closeExtra())closeLocal();
    historyStamp(window.history,s.id,s.index,true);
    return;
   }
   if(entry?.id!==s.id||!Number.isInteger(entry.index)||!s.items[entry.index])return;
   s.index=entry.index;s.restoring=true;o.restore(s.items[s.index].snapshot);
   requestAnimationFrame(()=>window.scrollTo(0,s.items[s.index]?.scroll??0));
  }
  function scroll(){const s=state.current;if(s.items[s.index])s.items[s.index].scroll=window.scrollY;}
  const changed=()=>{setNativeOpen(!!nativeDialog());setLocalOpen(!!localBack());};
  const observer=new MutationObserver(changed);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','data-p1-local-back']});
  window.addEventListener('popstate',pop);window.addEventListener('scroll',scroll,{passive:true});
  window.addEventListener('p1-profile-dialog',changed);
  return()=>{window.clearTimeout(pendingTimer.current);observer.disconnect();window.removeEventListener('popstate',pop);window.removeEventListener('scroll',scroll);window.removeEventListener('p1-profile-dialog',changed)};
 },[]);
 const canBack=!!options.scope||nativeOpen||localOpen||options.extraOpen;
 useEffect(()=>{
  const button=telegramApp()?.BackButton;
  if(!button)return;
  button.onClick(back);
  if(canBack)button.show();else button.hide();
  return()=>{button.offClick(back);button.hide()};
 },[back,canBack,options.scope]);
 return {back,canBack,replaceCurrent:()=>{state.current.replaceNext=true;}};
}
