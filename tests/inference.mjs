import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { compose } from "../src/samples.ts";
import { wav } from "../src/music.ts";
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-webgpu"],
});
try {
  const p = await b.newPage();
  p.setDefaultTimeout(240000);
  p.on("pageerror", console.error);
  p.on("console", (m) => console.log(m.text().slice(0, 150)));
  const url = "http://localhost:4173/fretlab/";
  const bad = [];
  p.on("request", (r) => {
    if (!r.url().startsWith(url) || r.method() !== "GET") bad.push(r.url());
  });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const done = () => p.locator("dialog").waitFor({ state: "hidden" });
  await p.goto(url);
  await p.getByLabel("Solo Guitar").waitFor();
  await done();
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "Studio fixture.wav",
      mimeType: "audio/wav",
      buffer: Buffer.from(
        await wav(compose(0, 6).tracks[6]).blob.arrayBuffer(),
      ),
    });
  await p
    .getByRole("heading", { name: "Studio fixture", exact: true })
    .waitFor();
  await done();
  console.log("Quick chords", await p.locator(".sequence").innerText());
  assert.deepEqual(await p.locator(".sequence b").allTextContents(), [
    "Am",
    "F",
    "C",
    "G",
    "Am",
    "F",
  ]);
  assert.deepEqual(bad, []);
  await click("Settings");
  for (let i = 0; i < 2; i++) {
    await click("Download and verify");
    await p
      .getByText(/Verified cache/)
      .nth(i)
      .waitFor();
  }
  await click("Close");
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.context().setOffline(true);
  await p.reload();
  await p
    .getByRole("heading", { name: "Studio fixture", exact: true })
    .waitFor();
  await done();
  console.log(
    "Offline reload",
    b.version(),
    await p.evaluate(() => crossOriginIsolated),
  );
  await click("Process audio");
  await p.getByText(/Full Studio · Six/).click();
  const start = Date.now();
  let last = "";
  do {
    await p.waitForTimeout(1000);
    const stage = await p.locator("dialog strong").allTextContents();
    if (last !== stage.join()) {
      last = stage.join();
      console.log(Date.now() - start, last);
    }
  } while (
    (await p.locator("dialog").isVisible()) &&
    Date.now() - start < 240000
  );
  console.log(await p.locator(".toast").allTextContents());
  assert.equal(await p.locator(".wave").count(), 6);
  await click("Song details");
  console.log(await p.locator("dialog").innerText());
  await click("Close");
  await click("Tab");
  console.log(
    "Transcribed notes",
    await p.locator(".noteScroll button").count(),
  );
  assert.ok((await p.locator(".noteScroll button").count()) > 0);
  assert.deepEqual(bad, []);
} finally {
  await b.close();
}
