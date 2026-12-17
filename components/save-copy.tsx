'use client';
import {useState} from 'react';

// The native sheet needs a fresh user gesture after any asynchronous file fetch.
export default function SaveCopy({name,load}:{name:string;load:()=>Promise<Blob>}){
 const [file,setFile]=useState<File|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 async function prepare(){
  if(busy)return;
  setBusy(true);setError('');
  try{
   const blob=await load();
   if(!blob.size)throw Error('Получен пустой файл. Повторите попытку.');
   setFile(new File([blob],name.replace(/[\\/]/g,'_'),{type:blob.type}));
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function save(){
  if(!file||busy)return;
  setBusy(true);setError('');
  try{
   if(navigator.canShare?.({files:[file]})){
    await navigator.share({files:[file]});
   }else{
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.download=file.name;link.href=url;document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
   }
   setFile(null);
  }catch(e){if((e as Error).name!=='AbortError')setError('Сохранение недоступно. Откройте кабинет в браузере.')}
  finally{setBusy(false)}
 }
 return <span><button type="button" className="p1-secondary" disabled={busy} onClick={file?save:prepare}>{busy?'Подождите…':file?'Сохранить копию':'Подготовить копию'}</button>
 {file&&<><small> {file.name} · В системном меню выберите сохранение на устройстве.</small><button type="button" className="p1-link" disabled={busy} onClick={()=>{setFile(null);setError('')}}>Отмена</button></>}
 {error&&<span role="alert">{error}</span>}</span>
}
