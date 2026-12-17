// Only the public offline notice and app icons belong to this cache.
const prefix='p1-public-shell-';
const current=prefix+'v2';
const notice='/p1-offline.html';
const assets=[notice,'/p1-icon-192.png','/p1-icon-512.png'];

self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(current);
  await cache.addAll(assets.map(path=>new Request(new URL(path,self.location.origin),{
   cache:'reload',credentials:'omit',redirect:'error'
  })));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==current).map(k=>caches.delete(k)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||request.mode!=='navigate'||!['/work','/work/'].includes(url.pathname))return;
 event.respondWith(fetch(request,{cache:'no-store'}).catch(async()=>{
  const cache=await caches.open(current);
  return await cache.match(notice)??new Response('Нет подключения к сети',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
 }));
});
