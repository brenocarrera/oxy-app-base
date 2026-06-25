// Service Worker — cache só do shell. NÃO cacheia /api (sempre rede).
const CACHE='cc-shell-__BUILD_TIME__';
const SHELL=['/','/index.html','/app.html','/manifest.json'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(url.pathname.startsWith('/api/'))return; // API sempre na rede
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
