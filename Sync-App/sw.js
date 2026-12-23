const CACHE="sync-shell-v30";
const ASSETS=["./index.html","./style.css","./app.mjs","./core.mjs","./face-data.mjs","./face-calibration.mjs","./face-profile-sync.mjs","./face-preview.mjs","./face-head.mjs","./face-animation.mjs","./face-engine.mjs","./face-camera.mjs","./face-worker.js","./mic-limiter.mjs","./manifest.webmanifest","./icon.svg"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("sync-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url),scope=new URL(self.registration.scope);
  if(e.request.method!=="GET"||u.origin!==scope.origin||!u.href.startsWith(scope.href)||(!ASSETS.some(x=>new URL(x,scope).pathname===u.pathname)&&!u.href.startsWith(new URL("./vendor/face/",scope).href)&&e.request.mode!=="navigate"))return;
  if(u.href.startsWith(new URL("./vendor/face/",scope).href)){e.respondWith(caches.open(CACHE).then(async c=>{const hit=await c.match(e.request);if(hit)return hit;const r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r;}));return;}
  e.respondWith(fetch(e.request).then(async r=>{if(r.ok){const c=await caches.open(CACHE);await c.put(e.request,r.clone());}return r;}).catch(async()=>await caches.match(e.request)||(e.request.mode==="navigate"?await caches.match(new URL("./index.html",scope).href):null)||Response.error()));
});
