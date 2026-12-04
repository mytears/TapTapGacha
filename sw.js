const CACHE='taptap-gacha-v43-compact-collection';
const CORE=['./','index.html','styles.css','portrait.css','js/catalog.js','js/card-order.js','js/game.js','assets/emblem.svg','assets/card-back.svg','assets/icon-192.png','assets/icon-512.png','assets/forest.webp','manifest.webmanifest'];
CORE.push(...['MaruBuri-Regular.woff2','MaruBuri-SemiBold.woff2','MaruBuri-Bold.woff2','PretendardVariable.woff2'].map(name=>`assets/fonts/${name}`));
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('taptap-gacha-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok){const clone=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,clone)).catch(()=>{}));}
    return response;
  }).catch(()=>caches.match(event.request).then(cached=>cached||new Response('오프라인에서 아직 저장되지 않은 파일입니다.',{status:503}))));
});
