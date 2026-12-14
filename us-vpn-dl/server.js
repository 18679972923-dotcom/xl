/**
 * Local preview server: static public/ + /api/* handlers.
 * Production on Vercel uses public/ + api/ directly.
 * Never serves private/ as static files.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3456);
const publicDir = path.join(__dirname, "public");

async function loadApi(name) {
  const mod = await import(pathToFileURL(path.join(__dirname, "api", name)).href);
  return mod.default;
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath);
  const type =
    ext === ".html"
      ? "text/html; charset=utf-8"
      : ext === ".js"
        ? "text/javascript; charset=utf-8"
        : "application/octet-stream";
  res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
  fs.createReadStream(filePath).pipe(res);
}

const apiMap = {
  "/api/csrf": "csrf.js",
  "/api/session": "session.js",
  "/api/unlock": "unlock.js",
  "/api/file": "file.js",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    // private/ and assets/ are never static.
    if (
      url.pathname === "/private" ||
      url.pathname.startsWith("/private/") ||
      url.pathname === "/assets" ||
      url.pathname.startsWith("/assets/")
    ) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
      res.end("not found");
      return;
    }
    const apiFile = apiMap[url.pathname];
    if (apiFile) {
      const handler = await loadApi(apiFile);
      return handler(req, res);
    }
    let rel = url.pathname === "/" ? "/index.html" : url.pathname;
    const filePath = path.join(publicDir, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
    if (!filePath.startsWith(publicDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("not found");
      return;
    }
    sendFile(res, filePath);
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    res.end("server error");
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`us-vpn-dl listening on http://127.0.0.1:${PORT}`);
});
