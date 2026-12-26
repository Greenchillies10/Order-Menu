// Keeps the app opening without internet. Online, it always fetches the latest files first.
const CACHE='order-counter-v16';
const FILES=['./','index.html','cloud.js','receipt.js','search.js','ui.js','delivery.js','autoprint.js','toast.js','seats.js','cartbar.js','billui.js','back.js','price.js','upi.js','payui.js','sync.js','oos.js','firebase-config.js','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 const font=u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com';
 if(r.method!=='GET'||(u.origin!==location.origin&&!font))return;
 e.respondWith(fetch(r).then(res=>{
  if(res.ok||res.type==='opaque'){const copy=res.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(r,copy)))}
  return res
 }).catch(async()=>await caches.match(r,{ignoreSearch:true})||Response.error()))
});
