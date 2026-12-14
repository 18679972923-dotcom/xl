import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, "public");
fs.mkdirSync(publicDir, { recursive: true });

// Ensure static entry exists (also committed); build is a no-op validation.
for (const name of ["index.html", "download.html"]) {
  const p = path.join(publicDir, name);
  if (!fs.existsSync(p)) {
    throw new Error(`missing ${name}`);
  }
}
if (!fs.existsSync(path.join(root, "api", "unlock.js"))) {
  throw new Error("missing api/unlock.js");
}
if (!fs.existsSync(path.join(root, "api", "file.js"))) {
  throw new Error("missing api/file.js");
}
console.log("build ok");
