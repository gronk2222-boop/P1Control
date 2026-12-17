'use client';
import {useEffect,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
export default function WorkProfileDialog({title,busy,error,onClose,children}:{title:string;busy:boolean;error?:string;onClose:()=>void;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const current=dialog.current;current?.showModal();window.dispatchEvent(new Event('p1-profile-dialog'));return()=>{current?.close();window.dispatchEvent(new Event('p1-profile-dialog'))}},[]);
 return createPortal(<dialog ref={dialog} className="p1-profile-dialog" aria-label={title} onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(!busy)onClose()}}>
  <header><h2>{title}</h2><button type="button" disabled={busy} onClick={onClose} aria-label="Закрыть карточку">Назад</button></header>
  {error&&<p role="alert" className="p1-error">{error}</p>}{children}
 </dialog>,document.body);
}
