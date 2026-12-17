import {seed,actorOf,overview,execute,documentText,Denied,log} from './model.ts';
import {hydrateDemoParticipants,marketplaceOverview,executeMarketplace,type MarketplaceState} from './marketplace.ts';
export const responseHeaders={'Cache-Control':'no-store, private','Vary':'Cookie','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:responseHeaders});
export function checkWrite(req:Request){if(req.headers.get('origin')!==new URL(req.url).origin)throw new Denied(403,'Источник запроса не подтверждён');if(!req.headers.get('content-type')?.startsWith('application/json'))throw new Denied(415);}
export async function parseBody(req:Request,maxLength=4096):Promise<Record<string,unknown>>{const raw=await req.text();if(raw.length>maxLength)throw new Denied(413);let data;try{data=JSON.parse(raw);}catch{throw new Denied(400);}if(!data||Array.isArray(data)||typeof data!=='object')throw new Denied(400);return data;}
export async function digest(value:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');}
export async function handle(req:Request,path:string[],ownerId:string|null,db:D1Database){
 try{
  if(!ownerId)throw new Denied(401,'Войдите в закрытый прототип');
  if(req.method==='POST')checkWrite(req);
  const route=path.join('/');
  if(req.method==='POST'&&route==='session'){
   const body=await parseBody(req);if(Object.keys(body).some(k=>k!=='actorId'))throw new Denied(400);
   const state=seed();actorOf(state,String(body.actorId));
   await db.prepare('INSERT OR IGNORE INTO sandboxes(owner_id,payload,version) VALUES(?,?,1)').bind(ownerId,JSON.stringify(state)).run();
   const token=crypto.randomUUID()+crypto.randomUUID();const hash=await digest(token);const expires=Date.now()+8*3600000;
   // One reviewer session per owner: rotating the role invalidates the prior cookie immediately.
   await db.batch([db.prepare('DELETE FROM sessions WHERE owner_id=? OR expires<?').bind(ownerId,Date.now()),db.prepare('INSERT INTO sessions(token_hash,owner_id,actor_id,expires) VALUES(?,?,?,?)').bind(hash,ownerId,body.actorId,expires)]);
   const secure=new URL(req.url).protocol==='https:'?'; Secure':'';
   return Response.json({ok:true},{headers:{...responseHeaders,'Set-Cookie':`p1_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800${secure}`}});
  }
  const token=(req.headers.get('cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('p1_session='))?.slice(11);
  if(!token||token.length>200)throw new Denied(401,'Выберите демонстрационную роль');
  const session=await db.prepare('SELECT actor_id FROM sessions WHERE token_hash=? AND owner_id=? AND expires>?').bind(await digest(token),ownerId,Date.now()).first<{actor_id:string}>();if(!session)throw new Denied(401,'Сессия завершена. Выберите роль заново.');
  const row=await db.prepare('SELECT payload,version FROM sandboxes WHERE owner_id=?').bind(ownerId).first<{payload:string;version:number}>();if(!row)throw new Denied(401);
  const state=JSON.parse(row.payload) as MarketplaceState;hydrateDemoParticipants(state);const actor=actorOf(state,session.actor_id);
  const persist=async()=>{const changed=await db.prepare('UPDATE sandboxes SET payload=?,version=version+1 WHERE owner_id=? AND version=?').bind(JSON.stringify(state),ownerId,row.version).run();if(changed.meta.changes!==1)throw new Denied(409,'Данные изменились в другой вкладке. Обновите страницу.');};
  if(req.method==='GET'&&route==='overview')return json(overview(state,actor));
  if(req.method==='GET'&&route==='marketplace')return json(marketplaceOverview(state,actor));
  if(req.method==='GET'&&path[0]==='document'&&path.length===3){
   try{const text=documentText(state,actor,path[1],path[2]);log(state,actor,'document',path[1],'Документ скачан');await persist();return new Response(text,{headers:{...responseHeaders,'Content-Type':'text/plain; charset=utf-8','Content-Disposition':`attachment; filename="P1-${path[1].replace(/[^a-zA-Z0-9-]/g,'')}-${path[2]}.txt"`}});}catch(e){if(e instanceof Denied&&e.status!==409){log(state,actor,'document',null,'Отказ в доступе');await persist();}throw e;}
  }
  if(req.method==='GET'&&route==='export'){
   if(!['director','manager','accountant'].includes(actor.role))throw new Denied();
   const safe=overview(state,actor).orders;log(state,actor,'export',null,'Экспорт разрешённых полей');await persist();return new Response(JSON.stringify(safe,null,2),{headers:{...responseHeaders,'Content-Type':'application/json','Content-Disposition':'attachment; filename="P1-demo-export.json"'}});
  }
  if(req.method==='POST'&&path.length===1){
   const body=await parseBody(req);
   try{const result=route.startsWith('market-')?executeMarketplace(state,actor,route,body):execute(state,actor,route,body);await persist();return json(result);}
   catch(e){if(e instanceof Denied&&e.status!==409){log(state,actor,'denied',null,'Отказ в операции');await persist();}throw e;}
  }
  throw new Denied(404,'Операция не найдена');
 }catch(e){if(e instanceof Denied)return json({error:e.message},e.status);console.error('P1 request failed');return json({error:'Не удалось выполнить операцию. Попробуйте обновить страницу.'},500);}
}
