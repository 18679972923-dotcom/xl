import { Readable } from "node:stream";
import { apkUrl, sessionOk } from "../lib/auth.mjs";

export default async function handler(req, res) {
  res.setHeader("cache-control", "no-store");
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
  const remote = apkUrl();
  if (!remote) {
    res.statusCode = 404;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("APK_URL unset");
    return;
  }
  let parsed;
  try {
    parsed = new URL(remote);
  } catch {
    res.statusCode = 500;
    res.end("APK_URL invalid");
    return;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    res.statusCode = 500;
    res.end("APK_URL protocol not allowed");
    return;
  }
  const upstream = await fetch(remote, { redirect: "follow" });
  if (!upstream.ok || !upstream.body) {
    res.statusCode = 502;
    res.end("upstream APK unavailable");
    return;
  }
  const size = upstream.headers.get("content-length");
  res.statusCode = 200;
  res.setHeader("content-type", "application/vnd.android.package-archive");
  res.setHeader("content-disposition", 'attachment; filename="us-vpn.apk"');
  if (size) res.setHeader("content-length", size);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  Readable.fromWeb(upstream.body).pipe(res);
}
