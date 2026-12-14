import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sessionOk } from "../lib/auth.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Local-only fallback for preview. Hosted packs omit gitignored binaries — use APK_URL.
const LOCAL_APK = path.join(__dirname, "..", "private", "us-vpn.apk");

export const config = {
  api: {
    responseLimit: false,
  },
};

function sendLocal(req, res, filePath) {
  const stat = fs.statSync(filePath);
  res.statusCode = 200;
  res.setHeader("content-type", "application/vnd.android.package-archive");
  res.setHeader("content-disposition", 'attachment; filename="us-vpn.apk"');
  res.setHeader("content-length", String(stat.size));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

async function sendRemote(req, res, url) {
  const upstream = await fetch(url, { redirect: "follow" });
  if (!upstream.ok || !upstream.body) {
    res.statusCode = 502;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("upstream APK fetch failed");
    return;
  }
  res.statusCode = 200;
  res.setHeader("content-type", "application/vnd.android.package-archive");
  res.setHeader("content-disposition", 'attachment; filename="us-vpn.apk"');
  const len = upstream.headers.get("content-length");
  if (len) res.setHeader("content-length", len);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const { Readable } = await import("node:stream");
  Readable.fromWeb(upstream.body).pipe(res);
}

export default async function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-frame-options", "DENY");
  res.setHeader("content-security-policy", "frame-ancestors 'none'");
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.end("method not allowed");
    return;
  }
  if (!sessionOk(req)) {
    res.statusCode = 302;
    res.setHeader("location", "/");
    res.end();
    return;
  }

  const apkUrl = (process.env.APK_URL || "").trim();
  if (apkUrl) {
    try {
      await sendRemote(req, res, apkUrl);
    } catch (err) {
      console.error(err);
      res.statusCode = 502;
      res.setHeader("content-type", "text/plain; charset=utf-8");
      res.end("upstream APK fetch failed");
    }
    return;
  }

  if (fs.existsSync(LOCAL_APK)) {
    sendLocal(req, res, LOCAL_APK);
    return;
  }

  res.statusCode = 503;
  res.setHeader("content-type", "text/plain; charset=utf-8");
  res.end("APK_URL unset");
}
