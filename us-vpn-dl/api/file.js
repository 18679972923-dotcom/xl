import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sessionOk } from "../lib/auth.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APK_PATH = path.join(__dirname, "..", "assets", "us-vpn.apk");

// Stable public HTTPS copy of the same committed asset (CDN-friendly for large APK).
// API still requires unlock session before redirecting.
const PUBLIC_ASSET_URL =
  "https://raw.githubusercontent.com/18679972923-dotcom/xl/cursor/us-vpn-host-872b/us-vpn-dl/assets/us-vpn.apk";

export const config = {
  api: {
    responseLimit: false,
  },
};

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

  // On Vercel, large APK responses are unreliable through serverless — redirect to
  // the same committed asset on GitHub after the unlock gate.
  if (process.env.VERCEL && process.env.APK_FORCE_STREAM !== "1") {
    res.statusCode = 302;
    res.setHeader("location", PUBLIC_ASSET_URL);
    res.end();
    return;
  }

  if (!fs.existsSync(APK_PATH)) {
    res.statusCode = 404;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("APK asset missing");
    return;
  }
  const stat = fs.statSync(APK_PATH);
  res.statusCode = 200;
  res.setHeader("content-type", "application/vnd.android.package-archive");
  res.setHeader("content-disposition", 'attachment; filename="us-vpn.apk"');
  res.setHeader("content-length", String(stat.size));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(APK_PATH).pipe(res);
}
