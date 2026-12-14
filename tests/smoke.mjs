import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", console.error);
  p.on("console", (m) => console.log(m.text().slice(0, 150)));
  if (process.env.IDB_ONLY)
    await p.addInitScript(() =>
      Object.defineProperty(navigator.storage, "getDirectory", {
        value: undefined,
      }),
    );
  const url = "http://localhost:4173/fretlab/";
  const bad = [];
  p.on("request", (r) => {
    if (
      (!r.url().startsWith(url) && !r.url().startsWith("blob:")) ||
      r.method() !== "GET"
    )
      bad.push(r.url());
  });
  p.setDefaultTimeout(12000);
  await p.goto(url);
  await p.getByLabel("Solo Guitar").waitFor();
  await p.locator("dialog").waitFor({ state: "hidden" });
  console.log((await p.locator("body").innerText()).slice(0, 600));
  for (const [width, height] of [
    [1440, 900],
    [375, 812],
    [820, 1180],
    [1280, 800],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(300);
    if (width === 375) {
      await p.getByLabel("Guitar settings").click();
      await p.getByRole("button", { name: "Close", exact: true }).click();
      await p
        .getByRole("button", { name: "Practice", exact: true })
        .last()
        .click();
      await p.getByText("Chord shapes").waitFor();
      await p.getByRole("button", { name: "Studio", exact: true }).click();
    }
    await p.screenshot({ path: "/tmp/" + width + ".png" });
  }
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Play");
  await p.waitForTimeout(1300);
  await click("Pause");
  console.log(await p.locator("footer").innerText());
  assert.ok(
    await p
      .locator("footer")
      .innerText()
      .then((s) => s.includes("0:01")),
  );
  await click("Solo Guitar");
  await click("Mute Drums");
  await click("Forward 5 seconds");
  await click("Loop");
  await click("Metronome");
  await click("Play");
  await p.waitForTimeout(400);
  await click("Pause");
  await click("Edit chord");
  await p.getByLabel("Concert chord").selectOption("Dm");
  await click("Export");
  await click("Full bundle");
  const dl = p.waitForEvent("download");
  await click("Download");
  const file = await (await dl).path();
  await click("Close");
  await (
    await import("node:fs/promises")
  ).copyFile(file, "/tmp/test.fretlab.zip");
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles("/tmp/test.fretlab.zip");
  await p.waitForTimeout(1800);
  console.log(
    "Bundle",
    await p.locator(".caption").innerText(),
    await p.locator(".toast").allTextContents(),
  );
  await p.waitForFunction(
    () => document.querySelector(".caption span")?.textContent === "5",
  );
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.context().setOffline(true);
  await p.reload();
  await p.getByLabel("Solo Guitar").waitFor();
  assert.equal(
    await p.getByLabel("Solo Guitar").getAttribute("aria-pressed"),
    "true",
  );
  assert.ok((await p.locator(".sequence b").allTextContents()).includes("Dm"));
  await click("Export");
  await click("notes.mid");
  await p.getByText(/notes.mid ·/).waitFor();
  await click("Close");
  await click("Practice");
  await p.getByText("Chord shapes").waitFor();
  await click("Exit practice");
  await p.locator("footer select").selectOption("0.75");
  await p.waitForFunction(
    () => document.querySelector("footer select").value === "0.75",
  );
  await click("Play");
  await p.waitForTimeout(500);
  await click("Pause");
  assert.deepEqual(bad, []);
  console.log("Smoke passed");
} finally {
  await b.close();
}
