'use client';
import {useState} from 'react';

type Request=<T=unknown>(path:string,body?:unknown)=>Promise<T>;

export default function WorkShareFile({request,path,name}:{request:Request;path:string;name:string}){
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 const [previousPath,setPreviousPath]=useState(path);
 if(previousPath!==path){setPreviousPath(path);setFile(null);setStatus('')}
 async function prepare(){
  setBusy(true);setStatus('');
  try{
   const blob=await request<Blob>(path);
   const prepared=new File([blob],name,{type:blob.type||'application/octet-stream'});
   setFile(prepared);
   if(!navigator.canShare?.({files:[prepared]}))setStatus('В этом браузере отправьте скачанный файл как вложение.');
  }catch(e){setStatus((e as Error).message);}finally{setBusy(false);}
 }
 async function share(){
  if(!file)return;
  try{await navigator.share({files:[file]});setFile(null);setStatus('');}
  catch(e){if((e as Error).name!=='AbortError')setStatus('Откройте скачанный файл в приложении, через которое хотите его отправить.');}
 }
 return <span className="p1-share-file">
  {file&&typeof navigator!=='undefined'&&navigator.canShare?.({files:[file]})
   ?<button className="p1-link" type="button" onClick={share}>Выбрать приложение</button>
   :<button className="p1-link" type="button" disabled={busy} onClick={prepare}>{busy?'Готовим файл…':'Поделиться'}</button>}
  {status&&<small role="status">{status}</small>}
 </span>;
}
