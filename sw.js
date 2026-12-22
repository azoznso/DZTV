const files=['./','index.html','app.js','style.css','scene.svg','manifest.webmanifest','192.png','512.png','hls.min.js']
self.oninstall=e=>e.waitUntil(caches.open('dztv-v1').then(c=>c.addAll(files)))
self.onfetch=e=>{
 if(files.some(f=>new URL(f,self.registration.scope).href===e.request.url))
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))
}
