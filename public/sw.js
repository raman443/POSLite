const CACHE = 'pos-lite-react-v1';

self.addEventListener('install', (e)=>{
  e.waitUntil((async ()=>{
    const c = await caches.open(CACHE);
    await c.addAll(['/', '/index.html', '/manifest.webmanifest']);
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (e)=>{
  e.waitUntil((async ()=>{
    const keys = await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e)=>{
  const url = new URL(e.request.url);
  if (url.origin === location.origin){
    e.respondWith(
      (async ()=>{
        const c = await caches.open(CACHE);
        const cached = await c.match(e.request);
        try{
          const resp = await fetch(e.request);
          c.put(e.request, resp.clone());
          return resp;
        } catch(e){
          return cached || (await c.match('/index.html'));
        }
      })()
    );
  }
});
