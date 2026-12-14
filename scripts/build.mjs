import fs from "node:fs";
import { createHash } from "node:crypto";
import manifest from "../src/models.json" with { type: "json" };
const html = fs.readFileSync("dist/index.html", "utf8");
fs.writeFileSync(
  "dist/index.html",
  html.replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'self' blob:; img-src 'self' data: blob:">`,
  ),
);
const files = fs
  .readdirSync("dist", { recursive: true })
  .filter((p) => fs.statSync("dist/" + p).isFile() && p !== "sw.js");
const digest = createHash("sha256"),
  model = createHash("sha256"),
  shell = [];
let total = 0;
for (const path of files.sort()) {
  const data = fs.readFileSync("dist/" + path);
  total += data.length;
  if (
    data.length >= 100 * 1024 ** 2 ||
    !/^(assets\/[\w.-]+\.(js|wasm|css)|click.js|index.html|icon(-\d+.png|.svg)|manifest.webmanifest|weights\/6s-v1-[01].bin|pitch\/(model.json|group1-shard1of1.bin)|notices.txt)$/.test(
      path,
    )
  )
    throw Error("Unexpected artifact " + path);
  if (path.startsWith("weights/")) {
    model.update(data);
    continue;
  }
  if (path.startsWith("pitch/")) continue;
  if (
    /\.(js|html)$/.test(path) &&
    /BEGIN PRIVATE KEY|ghp_\w{30}|http:\/\/localhost:\d+|\/workspace\//.test(
      data.toString(),
    )
  )
    throw Error("Private or development data " + path);
  digest.update(path).update(data);
  shell.push(path);
}
if (total >= 1e9) throw Error("Site exceeds Pages size limit");
if (
  fs.existsSync("dist/weights") &&
  model.digest("hex") !== manifest.demucs.converted.hash
)
  throw Error("Invalid weights");
const version = digest.digest("hex").slice(0, 16);
fs.writeFileSync(
  "dist/sw.js",
  `
const prefix='fretlab-shell-'+self.registration.scope+'-',name=prefix+'${version}'
const urls=${JSON.stringify(shell)}.map(p=>new URL(p,self.registration.scope).href)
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
`,
);
console.log("Checked", files.length, "assets,", total, "bytes, shell", version);
