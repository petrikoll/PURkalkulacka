const CACHE = 'pur-pwa-kompaktni-3';
const ROOT = new URL('./', self.location.href).href;
const ASSETS = ['./','./index.html','./manifest.webmanifest','./apple-touch-icon.png','./icon-192.png','./icon-512.png','./icon-maskable.png'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k=>k.startsWith('pur-pwa-') && k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch', event => {
 const req=event.request;
 if(req.method!=='GET'||!req.url.startsWith(ROOT))return;
 if(req.mode==='navigate') {
  event.respondWith(fetch(req).then(response => {if(!response.ok) return caches.open(CACHE).then(c=>c.match('./index.html')).then(cached=>cached||response); return response;}).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));
 } else if(ASSETS.some(p=>new URL(p,ROOT).href===req.url)){
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(req)).then(cached=>cached||fetch(req)));
 }
});
