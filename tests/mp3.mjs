import { zipSync } from "fflate";
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const mp3 = execFileSync("ffmpeg", [
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440:duration=3",
  "-f",
  "mp3",
  "pipe:1",
]);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const url = process.env.FRETLAB_URL || "http://localhost:4173/fretlab/";
  await page.goto(url);
  await page.getByLabel("Solo Guitar").waitFor();
  const tap = (name) =>
    page.getByRole("button", { name, exact: true }).first().tap();
  await tap("Library");
  await tap("Import audio");
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    tap("Quick Chords"),
  ]);
  assert.equal(await picker.element().getAttribute("accept"), null);
  await picker.setFiles({
    name: "Local MP3 test.mp3",
    mimeType: "audio/mpeg",
    buffer: mp3,
  });
  await page
    .getByRole("heading", { name: "Local MP3 test", exact: true })
    .waitFor();
  assert.equal(await page.locator(".wave").count(), 1);
  await tap("Play");
  await page.waitForFunction(
    () =>
      document.querySelector("footer input[aria-label=Seek]").valueAsNumber >
      0.2,
  );
  await tap("Pause");
  console.log("Unrestricted picker, MP3 import and playback passed", url);
  await tap("Library");
  await tap("Import audio");
  const [zipPicker] = await Promise.all([
    page.waitForEvent("filechooser"),
    tap("Import song ZIP"),
  ]);
  const zippedSong = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=220:duration=4",
    "-f",
    "mp3",
    "pipe:1",
  ]);
  await zipPicker.setFiles({
    name: "Zipped track.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "Zipped track.mp3": zippedSong,
        "__MACOSX/._Zipped track.mp3": new Uint8Array(16),
      }),
    ),
  });
  await page
    .getByRole("heading", { name: "Zipped track", exact: true })
    .waitFor();
  await tap("Play");
  await page.waitForFunction(
    () =>
      document.querySelector("footer input[aria-label=Seek]").valueAsNumber >
      0.2,
  );
  await tap("Pause");
  console.log("ZIP import and playback passed", url);
} finally {
  await browser.close();
}
