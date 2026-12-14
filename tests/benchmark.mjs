import { chromium } from "playwright-core";
let b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
let p = await b.newPage();
p.on("console", (m) => console.log(m.text().slice(0, 400)));
p.on("pageerror", console.log);
console.log(b.version());
await p.goto("http://localhost:4173/fretlab/tests/benchmark.html");
await p.waitForTimeout(240000);
await b.close();
