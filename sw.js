
const prefix='fretlab-shell-'+self.registration.scope+'-',name=prefix+'f5bec3a8f5c002ce'
const urls=["assets/Midi-CASQxlLJ.js","assets/demucs-CE_L7Ypi.js","assets/drag-measure-CVDPd8ip.js","assets/engine-DxgZkRo5.js","assets/index-B_Cw-dl_.js","assets/index-CM15kH-o.css","assets/layout-fetched-DwgcrJih.js","assets/measure-CS2usSsy.js","assets/ort-wasm-simd-threaded-qh98TCA_.wasm","assets/ort-wasm-simd-threaded.asyncify-AkdHdxrx.wasm","assets/ort.wasm.bundle.min-AGXMBIN5.js","assets/ort.webgpu.bundle.min-DdinbNFs.js","assets/rolldown-runtime-Dd404Og2.js","assets/transcribe-CTOys4fa.js","click.js","icon-180.png","icon-192.png","icon-512.png","icon.svg","index.html","manifest.webmanifest","notices.txt"].map(p=>new URL(p,self.registration.scope).href)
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
