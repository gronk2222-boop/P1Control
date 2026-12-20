'use client';
import {useEffect,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {ArrowLeft,ArrowUpRight,Camera,MapPin,Minus,Plus,RotateCcw} from 'lucide-react';
import type {PartnerCase} from '../lib/partner-case';
import {objectPhotoBytes,objectPhotoLimit,objectPhotoPixels,type ObjectPhoto} from '../lib/partner-object-photo-shared';

type Request=<T>(path:string,body?:unknown)=>Promise<T>;
type Props={dossier:PartnerCase;request:Request;canUpload:boolean;onBack:()=>void;onOrder?:()=>void};
const location='37.6039,55.7300';
const mapParameters=new URLSearchParams({ll:location,z:'15',pt:location+',pm2rdm'}).toString();
const mapWidget='https://yandex.ru/map-widget/v1/?'+mapParameters;
const mapLink='https://yandex.ru/maps/?'+mapParameters;
const sourcePhotoBytes=8*1024*1024;

async function preparePhoto(file:File){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Выберите фото JPG, PNG или WebP.');
 if(!file.size||file.size>sourcePhotoBytes)throw new Error('Выберите фото размером до 8 МБ.');
 const bitmap=await createImageBitmap(file).catch(()=>{throw new Error('Не удалось прочитать изображение.');});
 try{
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{alpha:false});
  if(!context)throw new Error('Не удалось подготовить превью.');
  const scale=Math.min(1,objectPhotoPixels/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [.86,.73,.60]){
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob&&blob.size<=objectPhotoBytes)return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});
  }
  throw new Error('Фото после обработки должно быть не больше 1 МБ.');
 }finally{bitmap.close();}
}

function LocalMap(){
 const [view,setView]=useState({x:0,y:0,zoom:1});
 const [dragging,setDragging]=useState(false);
 const drag=useRef<{id:number;x:number;y:number;left:number;top:number}|null>(null);
 function pan(x:number,y:number){
  setView(previous=>({...previous,x:Math.max(-180,Math.min(180,x)),y:Math.max(-150,Math.min(150,y))}));
 }
 function zoom(delta:number){setView(previous=>({...previous,zoom:Math.min(2.4,Math.max(1,previous.zoom+delta))}));}
 function start(event:PointerEvent<HTMLDivElement>){
  if(event.button!==0)return;
  drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,left:view.x,top:view.y};
  event.currentTarget.setPointerCapture(event.pointerId);setDragging(true);
 }
 function move(event:PointerEvent<HTMLDivElement>){
  if(drag.current?.id!==event.pointerId)return;
  pan(drag.current.left+event.clientX-drag.current.x,drag.current.top+event.clientY-drag.current.y);
 }
 function stop(event:PointerEvent<HTMLDivElement>){
  if(drag.current?.id===event.pointerId){drag.current=null;setDragging(false);}
 }
 function keyboard(event:KeyboardEvent<HTMLDivElement>){
  const shift:Record<string,[number,number]>={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]};
  if(shift[event.key]){
   event.preventDefault();pan(view.x+shift[event.key][0],view.y+shift[event.key][1]);
  }else if(event.key==='+'||event.key==='-'||event.key==='='){
   event.preventDefault();zoom(event.key==='-'?-.2:.2);
  }
 }
 return <div className="p1-object-atlas">
  <div className="p1-object-atlas-viewport" data-dragging={dragging}
   role="region" aria-label="Интерактивная локальная схема" aria-describedby="p1-map-help" tabIndex={0}
   onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onKeyDown={keyboard}>
   <div className="p1-object-atlas-sheet" style={{transform:`translate(${view.x}px, ${view.y}px) scale(${view.zoom})`}}>
    <div className="p1-object-atlas-river"/><div className="p1-object-atlas-garden"/><div className="p1-object-atlas-road"/>
    <span className="p1-object-atlas-landmark p1-object-atlas-city">Якиманка</span>
    <span className="p1-object-atlas-landmark p1-object-atlas-water">Москва-река</span>
    <span className="p1-object-atlas-landmark p1-object-atlas-park">Парк Горького</span>
    <span className="p1-object-atlas-pin" role="img" aria-label="Учебная метка объекта ДЕМО-001"><MapPin size={22} aria-hidden="true"/></span>
   </div>
  </div>
  <div className="p1-object-atlas-tools">
   <button type="button" className="p1-icon" aria-label="Приблизить карту" onClick={()=>zoom(.2)} disabled={view.zoom>=2.4}><Plus size={19}/></button>
   <button type="button" className="p1-icon" aria-label="Отдалить карту" onClick={()=>zoom(-.2)} disabled={view.zoom<=1}><Minus size={19}/></button>
   <button type="button" className="p1-icon" aria-label="Вернуть карту к метке" onClick={()=>setView({x:0,y:0,zoom:1})}><RotateCcw size={17}/></button>
  </div>
  <small id="p1-map-help">Локальная схема. Перетаскивайте мышью или используйте стрелки и клавиши +/−.</small>
 </div>;
}

function ObjectMap(){
 const [local,setLocal]=useState(false);
 return <section className="p1-panel p1-object-map" aria-label="Местоположение">
  <header><h2>Местоположение</h2>
   <button type="button" className="p1-link" onClick={()=>setLocal(!local)}>{local?'Показать Яндекс Карту':'Локальная схема'}</button>
  </header>
  {local?<LocalMap/>:<iframe title="Яндекс Карта · учебная точка у Парка Горького" src={mapWidget}
   referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups" onError={()=>setLocal(true)}/>}
  <footer>
   <span><MapPin size={16}/>Публичный ориентир · Парк Горького, Москва</span>
   <a className="p1-link" href={mapLink} target="_blank" rel="noopener noreferrer">Открыть в Яндекс Картах<ArrowUpRight size={16}/></a>
  </footer>
 </section>;
}

type Preview={file:File;url:string};
type SavedPhoto=ObjectPhoto&{url:string|null};
function ObjectGallery({id,request,canUpload}:{id:string;request:Request;canUpload:boolean}){
 const path='demo-object-photos/'+encodeURIComponent(id);
 const requestRef=useRef(request);
 useEffect(()=>{requestRef.current=request},[request]);
 const [photos,setPhotos]=useState<SavedPhoto[]|null>(null),[draft,setDraft]=useState<Preview|null>(null);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  let active=true;
  const urls:string[]=[];
  async function load(){
   try{
    const rows=await requestRef.current<ObjectPhoto[]>(path);
    const files=await Promise.all(rows.map(async photo=>{
     try{
      const blob=await requestRef.current<Blob>(path+'/'+photo.id);
      if(!active)return {...photo,url:null};
      const url=URL.createObjectURL(blob);urls.push(url);
      return {...photo,url};
     }catch{return {...photo,url:null};}
    }));
    if(active)setPhotos(files);
   }catch(e){if(active)setError((e as Error).message);}
  }
  void load();
  return ()=>{active=false;for(const url of urls)URL.revokeObjectURL(url);};
 },[path,revision]);
 useEffect(()=>()=>{if(draft)URL.revokeObjectURL(draft.url);},[draft]);
 async function choose(file:File){
  setBusy(true);setError('');setNotice('');setDraft(null);
  try{
   const prepared=await preparePhoto(file);
   setDraft({file:prepared,url:URL.createObjectURL(prepared)});
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function upload(){
  if(!draft||busy)return;
  setBusy(true);setError('');setNotice('');
  try{
   const data=new FormData();data.append('file',draft.file);
   await request(path,data);
   setDraft(null);setRevision(value=>value+1);setNotice('Фото сохранено в карточке объекта.');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <section className="p1-object-gallery" aria-label="Фотографии объекта">
  <h3>Фотографии объекта</h3>
  {error&&<p className="p1-error" role="alert">{error}</p>}
  {notice&&<p className="p1-success" role="status">{notice}</p>}
  {photos?.length?<ul>{photos.map(photo=><li key={photo.id}>{photo.url?<img src={photo.url} alt={photo.name} loading="lazy"/>:<small>Превью недоступно</small>}<span>{photo.name}</span></li>)}</ul>:
   photos?<p>Фотографий пока нет.</p>:!error&&<p>Загружаем фотографии…</p>}
  {canUpload&&photos&&photos.length<objectPhotoLimit&&<>
   <label className="p1-object-photo-file"><Camera size={17}/>Выбрать фото объекта
    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{
     const file=event.target.files?.[0];event.target.value='';if(file)void choose(file);
    }}/>
   </label>
   <small>JPG, PNG или WebP до 8 МБ. До {objectPhotoLimit} фото на объект. Хранятся локально.</small>
  </>}
  {draft&&<div className="p1-object-photo-preview">
   <img src={draft.url} alt="Предпросмотр нового фото"/>
   <span>{draft.file.name}</span>
   <div className="p1-action-row">
    <button type="button" className="p1-primary" onClick={()=>void upload()} disabled={busy}>Загрузить фото</button>
    <button type="button" className="p1-secondary" onClick={()=>setDraft(null)} disabled={busy}>Отмена</button>
   </div>
  </div>}
 </section>;
}

export default function WorkPartnerObject({dossier,request,canUpload,onBack,onOrder}:Props){
 return <section className="p1-partner-object" aria-label={'Карточка объекта '+dossier.id}>
  <header className="p1-section-head">
   <button type="button" className="p1-link" data-p1-local-back onClick={onBack}><ArrowLeft size={17}/>К объектам</button>
   {onOrder&&<button type="button" className="p1-link" onClick={onOrder}>Заказ и документы<ArrowUpRight size={16}/></button>}
  </header>
  <div className="p1-object-map-grid">
   <ObjectMap/>
   <section className="p1-panel p1-object-details">
    <span className="p1-case-badge">ДЕМО</span>
    <h2>{dossier.object}</h2><p>{dossier.quantity} алюминиевых оконных блоков для панорамного остекления учебного шоурума.</p>
    <dl><div><dt>Номер объекта</dt><dd>{dossier.id}</dd></div>
     <div><dt>Условный адрес</dt><dd>{dossier.address}</dd></div>
     <div><dt>Статус</dt><dd>{dossier.status}</dd></div></dl>
    <ObjectGallery key={dossier.id} id={dossier.id} request={request} canUpload={canUpload}/>
   </section>
  </div>
 </section>;
}
