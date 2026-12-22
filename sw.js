const files=['./','index.html','app.js','style.css','scene.svg','manifest.webmanifest','192.png','512.png','hls.min.js']
self.oninstall=e=>e.waitUntil(caches.open('dztv-v2').then(c=>c.addAll(files)))
self.onfetch=e=>{
 if(files.some(f=>new URL(f,self.registration.scope).href===e.request.url))
 e.respondWith(caches.open('dztv-v2').then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))
}
self.onactivate=e=>e.waitUntil(caches.delete('dztv-v1').then(()=>clients.claim()))
self.skipWaiting()
