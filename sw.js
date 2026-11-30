const V='wtw-b22652b2c0c0',PV='wtw-pics-dda5e2b52180',FILES=["./", "index.html", "app.css", "app.js", "data.json", "passage.json", "manifest.webmanifest", "icon-192.png", "icon-512.png", "fonts/lexend.woff2", "fonts/literata.woff2", "fonts/literata-italic.woff2"];
/* The app shell is stored at install. Pictures are stored by the page, in the background, in their own cache (PV),
   so an app update does not download the pictures again. */
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!==PV).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
