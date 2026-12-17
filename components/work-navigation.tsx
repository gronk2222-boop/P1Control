'use client';
import {useLayoutEffect,useEffect,useRef,type ReactNode} from 'react';
import {X} from 'lucide-react';

export default function WorkNavigation({open,onClose,children}:{open:boolean;onClose:()=>void;children:ReactNode}){
 const panel=useRef<HTMLElement>(null),close=useRef(onClose);useLayoutEffect(()=>{close.current=onClose;},[onClose]);
 useEffect(()=>{
  if(!open)return;
  const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  const frame=requestAnimationFrame(()=>panel.current?.querySelector<HTMLButtonElement>('.p1-menu-close')?.focus());
  const key=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();close.current();return}
   if(e.key!=='Tab')return;
   const nodes=panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]');if(!nodes?.length)return;
   const first=nodes[0],last=nodes[nodes.length-1];
   if(!panel.current?.contains(document.activeElement)){e.preventDefault();(e.shiftKey?last:first).focus()}
   else if(e.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  };
  document.addEventListener('keydown',key);
  return()=>{cancelAnimationFrame(frame);document.body.style.overflow=overflow;document.removeEventListener('keydown',key);previous?.focus()};
 },[open]);
 return <>
  {open&&<button className="p1-menu-backdrop" tabIndex={-1} aria-label="Закрыть меню по фону" onClick={onClose}/>}
  <aside ref={panel} id="p1-work-menu" className={'p1-sidebar p1-drawer'+(open?' is-open':'')} role={open?'dialog':undefined} aria-modal={open?true:undefined} aria-label="Рабочее меню" aria-hidden={!open} inert={!open} onClick={e=>{if((e.target as HTMLElement).closest('nav button'))onClose()}}>
   <button className="p1-menu-close" aria-label="Закрыть меню" onClick={onClose}><X size={20}/></button>
   {children}
  </aside>
 </>;
}
