import fs from "node:fs";
const lock = JSON.parse(fs.readFileSync("package-lock.json"));
let text = fs.readFileSync("THIRD_PARTY_NOTICES.md", "utf8");
for (const [path, meta] of Object.entries(lock.packages)) {
  if (!path || !fs.existsSync(path)) continue;
  text +=
    "\n\n" +
    path.split("node_modules/").at(-1) +
    " " +
    meta.version +
    " " +
    meta.license +
    "\n";
  for (const n of fs.readdirSync(path))
    if (
      /^(licen[sc]e|notice)(\.txt|\.md)?$/i.test(n) &&
      fs.statSync(path + "/" + n).isFile()
    )
      text += fs.readFileSync(path + "/" + n, "utf8") + "\n";
}
fs.writeFileSync("public/notices.txt", text);
