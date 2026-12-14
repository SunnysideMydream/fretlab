
const prefix='fretlab-shell-'+self.registration.scope+'-',name=prefix+'906ed4225b2d5077'
const urls=["assets/Midi-CASQxlLJ.js","assets/demucs-CFqkOyit.js","assets/drag-measure-s1yDr4PB.js","assets/engine-C3E2-1VV.js","assets/index-Bk0KyJ16.js","assets/index-uf-JqjMf.css","assets/layout-fetched-Dk7B6lpO.js","assets/measure-DlKl-MsN.js","assets/ort-wasm-simd-threaded-qh98TCA_.wasm","assets/ort-wasm-simd-threaded.asyncify-AkdHdxrx.wasm","assets/ort.wasm.bundle.min-Hq6MFzkr.js","assets/ort.webgpu.bundle.min-Nmi21U0O.js","assets/rolldown-runtime-Dd404Og2.js","assets/songZip-BYQU9aFX.js","assets/transcribe-CH2qRvPC.js","click.js","icon-180.png","icon-192.png","icon-512.png","icon.svg","index.html","manifest.webmanifest","notices.txt"].map(p=>new URL(p,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(urls))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return
 const url=e.request.url===self.registration.scope?self.registration.scope+'index.html':e.request.url
 if(urls.includes(url))e.respondWith(caches.open(name).then(async c=>(await c.match(url))||fetch(e.request)))
})
