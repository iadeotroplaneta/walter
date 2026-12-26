// Guarda la app en el móvil. «VERSION» la cambia montar.py cada vez que cambia un archivo.
const V='walter-cf9a7f18e2',A=['./','style.css','puente.js','audio.js','drive.js','app.js','icono.png'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(A.map(u=>new Request(u,{cache:'reload'}))))));
// La versión nueva entra la próxima vez que se abra, nunca a mitad de una grabación.
addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k.startsWith('walter-')&&k!==V).map(k=>caches.delete(k)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(caches.open(V).then(c=>c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
