import {responseHeaders} from './api.ts';
import {boundedForm,mimeOf} from './installer-files.ts';
import {Denied} from './model.ts';

import {objectPhotoLimit,objectPhotoBytes,objectPhotoPixels,type ObjectPhoto} from './partner-object-photo-shared.ts';

function validPhoto(bytes:Uint8Array){
 if(mimeOf(bytes)!=='image/jpeg'||bytes.at(-2)!==255||bytes.at(-1)!==217)return false;
 // The uploader normalizes every image to a single baseline JPEG. Reject malformed
 // segment lengths and oversized rasters before storing the binary.
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 for(let offset=2;offset+9<bytes.length;){
  if(bytes[offset++]!==255)return false;
  while(bytes[offset]===255)offset++;
  const marker=bytes[offset++];
  if(offset+2>bytes.length||marker===218||marker===217)return false;
  const length=view.getUint16(offset);
  if(length<2||offset+length>bytes.length)return false;
  if(marker===192){
   if(length<11||bytes[offset+2]!==8)return false;
   const height=view.getUint16(offset+3),width=view.getUint16(offset+5);
   return width>0&&height>0&&width<=objectPhotoPixels&&height<=objectPhotoPixels;
  }
  offset+=length;
 }
 return false;
}

export async function partnerObjectPhotos(req:Request,db:D1Database,orderId:string,photoId:string|undefined,canUpload:boolean){
 await db.prepare(`CREATE TABLE IF NOT EXISTS work_partner_object_photos (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL, content BLOB NOT NULL
 )`).run();
 if(req.method==='GET'){
  if(!photoId){
   const rows=await db.prepare('SELECT id,name,created_at FROM work_partner_object_photos WHERE order_id=? ORDER BY created_at DESC,id').bind(orderId).all<ObjectPhoto>();
   return Response.json(rows.results,{headers:responseHeaders});
  }
  if(!/^[a-f0-9-]{36}$/.test(photoId))throw new Denied(404);
  const photo=await db.prepare('SELECT content FROM work_partner_object_photos WHERE order_id=? AND id=?').bind(orderId,photoId)
   .first<{content:ArrayBuffer|number[]}>();
  if(!photo)throw new Denied(404);
  const bytes=photo.content instanceof ArrayBuffer?new Uint8Array(photo.content):Uint8Array.from(photo.content);
  return new Response(bytes,{headers:{
   ...responseHeaders,'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"sandbox; default-src 'none'",'Cache-Control':'private, no-store',
  }});
 }
 if(req.method!=='POST'||photoId)throw new Denied(404);
 if(!canUpload)throw new Denied(403);
 if(!req.headers.get('content-type')?.startsWith('multipart/form-data;'))throw new Denied(415);
 const form=await boundedForm(req,objectPhotoBytes);
 const file=form.get('file');
 if(!(file instanceof File)||!file.size||file.type!=='image/jpeg'||[...form.keys()].length!==1)
  throw new Denied(415,'Выберите фото JPG, PNG или WebP');
 if(file.size>objectPhotoBytes)throw new Denied(413,'Фото после обработки должно быть не больше 1 МБ');
 const buffer=await file.arrayBuffer();
 if(!validPhoto(new Uint8Array(buffer)))throw new Denied(415,'Не удалось проверить изображение');
 const id=crypto.randomUUID(),created_at=new Date().toISOString();
 const name=file.name.replace(/[\x00-\x1f\x7f/\\]/g,'').trim().slice(0,120)||'Фото объекта.jpg';
 const saved=await db.prepare(`INSERT INTO work_partner_object_photos (id,order_id,name,created_at,content)
  SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM work_partner_object_photos WHERE order_id=?)<?`)
  .bind(id,orderId,name,created_at,buffer,orderId,objectPhotoLimit).run();
 if(saved.meta.changes!==1)throw new Denied(409,'В карточке уже сохранено шесть фотографий');
 return Response.json({id,name,created_at},{status:201,headers:responseHeaders});
}
