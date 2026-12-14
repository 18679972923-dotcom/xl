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
];
for (const rel of need) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) throw new Error(`missing ${rel}`);
}

// Local preview may use private/us-vpn.apk; hosted pack never includes gitignored binaries.
const localApk = path.join(root, "private", "us-vpn.apk");
if (fs.existsSync(localApk)) {
  const size = fs.statSync(localApk).size;
  if (size < 1_000_000) throw new Error("local APK too small");
  console.log(`build ok (local apk ${size} bytes)`);
} else {
  console.log("build ok (no local apk; hosted download uses APK_URL after unlock)");
}
