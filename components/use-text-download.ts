'use client';
import {useMemo,useSyncExternalStore} from 'react';

type Download={url:string;file:Blob};
const empty=()=>null;

// Allocate browser URLs only for mounted views and revoke on replacement.
function createDownload(text:string|null,type:string){
  let current:Download|null=null;
  const subscribers=new Set<()=>void>();
  return {
   read:()=>current,
   subscribe(notify:()=>void){
    subscribers.add(notify);
    if(text!==null&&!current){
     const file=new Blob([text],{type});
     current={file,url:URL.createObjectURL(file)};
     notify();
    }
    return ()=>{
     subscribers.delete(notify);
     if(!subscribers.size&&current){URL.revokeObjectURL(current.url);current=null}
    };
   }
  };
}

export function useTextDownload(text:string|null,type:string){
 const store=useMemo(()=>createDownload(text,type),[text,type]);
 return useSyncExternalStore(store.subscribe,store.read,empty);
}
