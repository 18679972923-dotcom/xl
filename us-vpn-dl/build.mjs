import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const need = [
  "public/index.html",
  "public/download.html",
  "api/unlock.js",
  "api/file.js",
  "api/csrf.js",
  "api/session.js",
  "assets/us-vpn.apk",
];
for (const rel of need) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) throw new Error(`missing ${rel}`);
}
const size = fs.statSync(path.join(root, "assets/us-vpn.apk")).size;
if (size < 1_000_000) throw new Error("APK asset too small");
console.log(`build ok (apk ${size} bytes)`);
