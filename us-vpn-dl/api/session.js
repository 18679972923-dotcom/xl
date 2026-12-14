import { parseCookies, COOKIE, sessionOk } from "../lib/auth.mjs";

export default function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  res.setHeader("content-type", "application/json");
  // Cheap path: no cookie → no scrypt / HMAC work.
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token) {
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: false }));
    return;
  }
  res.statusCode = 200;
  res.end(JSON.stringify({ ok: sessionOk(req) }));
}
