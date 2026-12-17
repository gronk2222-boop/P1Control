'use client';
import {useEffectEvent,useEffect,useRef,useState} from 'react';

import type {InquiryRow} from '../lib/inquiries-shared';
import {Download,Paperclip} from 'lucide-react';
import WorkProfileDialog from './work-profile-dialog';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {paintPhoto,previewKind,sheetScale} from '../lib/attachment-preview';

export default function MailDrawings({row,request,download}:{row:InquiryRow;request:(path:string)=>Promise<Blob>;download:(id:string,n:string,name:string)=>void}){
 const files=[...row.history].reverse().flatMap(e=>(e.mail||e.social)?.names.map((name,n)=>({name,id:e.id,n:String(n)}))||[]);
 return <AttachmentViewer files={files} request={request} download={download}/>;
}

export function FilePreview({name,load,disabled=false}:{name:string;load:()=>Promise<Blob>;disabled?:boolean}){
 const [opened,setOpened]=useState(false);
 if(name.includes('.')&&!/\.(pdf|png|webp|jpe?g)$/i.test(name))return null;
 return <>
  <button type="button" className="p1-link" disabled={disabled} aria-label={'Открыть · '+name} onClick={()=>setOpened(true)}>Открыть</button>
  {opened&&<WorkProfileDialog title={name} busy={false} onClose={()=>setOpened(false)}>
   <AttachmentViewer files={[{id:'preview',n:'0',name}]} request={load}/>
  </WorkProfileDialog>}
 </>;
}

function AttachmentViewer({files,request,download}:{files:{id:string;n:string;name:string}[];request:(path:string)=>Promise<Blob>;download?:(id:string,n:string,name:string)=>void}){
 const [selected,select]=useState('');
 const file=download?files.find(f=>f.id+':'+f.n===selected):files[0];
 if(!files.length)return null;
 return <section style={{margin:'12px 0',padding:12,background:'#eef3f6',borderRadius:14,minWidth:0}}>
 {download&&<><div style={{display:'flex',gap:8,alignItems:'center',fontSize:14,color:'#20394a'}}><Paperclip size={16}/><b>Вложения · {files.length}</b></div>
 <div style={{display:'flex',flexWrap:'wrap',gap:6,margin:'10px 0'}}>{files.map(f=><button type="button" key={f.id+':'+f.n} aria-pressed={f===file} style={{...btn,overflowWrap:'anywhere',...(f===file?{background:'#20394a',color:'white'}:{})}} onClick={()=>select(f===file?'':f.id+':'+f.n)}>{f.name}</button>)}</div></>}
 {file&&<>
 {download&&!/\.(pdf|jpe?g|png|webp)$/i.test(file.name)?<p>Для просмотра скачайте файл</p>:
 <Preview key={file.id+':'+file.n+':'+file.name} name={file.name} load={()=>request('sales-mail-file/'+file.id+'/'+file.n)}/>}
 {download&&<div style={controls}><button type="button" style={btn} onClick={()=>select('')}>Закрыть</button>
 <button type="button" style={btn} onClick={()=>download(file.id,file.n,file.name)}><Download size={13}/> Скачать</button></div>}
 </>}</section>
}

const btn={border:'1px solid #cdd6dc',borderRadius:8,padding:'8px 10px',fontSize:13,cursor:'pointer',background:'white',color:'#23384a'};
const controls={display:'flex',alignItems:'center',flexWrap:'wrap',gap:6,marginTop:8} as const;
type Source=Blob|PDFDocumentProxy;
type Props={name:string;load:()=>Promise<Blob>};

function Preview(props:Props){
 const [attempt,retry]=useState(0);
 return <OpenFile key={attempt} {...props} retry={()=>retry(attempt+1)}/>;
}

function OpenFile({name,load,retry}:Props&{retry:()=>void}){
 const [source,setSource]=useState<Source>(),[error,setError]=useState('');
 const [page,setPage]=useState(1),[zoom,setZoom]=useState(1);
 const fetchResource=useEffectEvent(load);
 useEffect(()=>{
  let active=true,release=()=>{};
  async function open(){
   const file=await fetchResource();
   if(!active)return;
   const kind=await previewKind(file);
   if(!active)return;
   if(kind==='unsupported'){setError('Для просмотра скачайте оригинал.');return}
   if(kind==='photo'){setSource(file);return}
   const [pdf,data]=await Promise.all([import('pdfjs-dist'),file.arrayBuffer()]);
   if(!active)return;
   pdf.GlobalWorkerOptions.workerSrc=workerUrl;
   const task=pdf.getDocument({data:new Uint8Array(data),isEvalSupported:false,maxImageSize:24000000});
   release=()=>{void task.destroy().catch(()=>{})};
   const doc=await task.promise;
   if(active)setSource(doc);
  }
  open().catch(()=>{if(active)setError('Не удалось открыть файл. Скачайте оригинал.')});
  return ()=>{active=false;release()};
 },[]);
 const pages=source instanceof Blob?1:source?.numPages||0;
 if(error)return <p role="alert">{error} <button style={btn} type="button" onClick={retry}>Повторить</button></p>;
 if(!source)return <p role="status">Загрузка…</p>;
 return <>
 <div key={page} style={{overflow:'auto',maxHeight:'48vh',borderRadius:8,background:'white'}}>
 <Sheet key={source instanceof Blob?1:zoom} source={source} page={page} name={name} zoom={zoom} failed={()=>setError('Страница недоступна. Скачайте оригинал.')}/>
 </div>
 <div style={controls}>
 {pages>1&&<><button type="button" style={btn} aria-label="Предыдущая страница" disabled={page===1} onClick={()=>setPage(page-1)}>←</button>{page} / {pages}<button type="button" style={btn} aria-label="Следующая страница" disabled={page===pages} onClick={()=>setPage(page+1)}>→</button></>}
 <button type="button" style={btn} onClick={()=>setZoom(zoom===1?2:1)}>{zoom===1?'Увеличить ×2':'По ширине'}</button>
 </div></>
}

function Sheet({source,page,name,zoom,failed}:{source:Source;page:number;name:string;zoom:number;failed:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),[ready,setReady]=useState(false);
 const fail=useEffectEvent(failed);
 const detail=source instanceof Blob?1:zoom;
 useEffect(()=>{
  const target=canvas.current!;
  const controller=new AbortController(),signal=controller.signal;
  let cancel=()=>{};
  async function draw(){
   if(source instanceof Blob)await paintPhoto(source,target,2400,signal);
   else{
    const sheet=await source.getPage(page);
    if(signal.aborted)return;
    try{
     const box=sheet.getViewport({scale:1});
     const scale=sheetScale(box.width,box.height,target.parentElement?.clientWidth||800,window.devicePixelRatio,detail);
     const viewport=sheet.getViewport({scale});
     target.width=Math.ceil(viewport.width);target.height=Math.ceil(viewport.height);
     const render=sheet.render({canvas:target,viewport});
     cancel=()=>render.cancel();
     await render.promise;
    }finally{sheet.cleanup()}
   }
   if(!signal.aborted)setReady(true);
  }
  draw().catch(()=>{if(!signal.aborted)fail()});
  return ()=>{controller.abort();cancel();target.width=target.height=0};
 },[source,page,detail]);
 return <>{!ready&&<p role="status">Открываем страницу…</p>}<canvas ref={canvas} aria-label={name} style={{display:ready?'block':'none',width:zoom*100+'%',maxWidth:'none'}}/></>;
}

// Decode only one local receipt photo at a time, including after a reorder.
let thumbnails=Promise.resolve();
export function ReceiptThumbnail({file}:{file:File}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const target=canvas.current!;
  const controller=new AbortController();
  thumbnails=thumbnails.then(async()=>{
   if(controller.signal.aborted||await previewKind(file)!=='photo'||controller.signal.aborted)return;
   await paintPhoto(file,target,144,controller.signal);
   if(!controller.signal.aborted)target.hidden=false;
  }).catch(()=>{ /* The original remains available even if decoding fails. */ });
  return ()=>{controller.abort();target.width=target.height=0};
 },[file]);
 return <canvas hidden aria-hidden="true" ref={canvas} style={{maxWidth:72,maxHeight:72}}/>;
}
