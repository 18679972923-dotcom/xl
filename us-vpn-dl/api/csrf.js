import { expectedPassword, issueCsrf } from "../lib/auth.mjs";

export default function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-frame-options", "DENY");
  res.setHeader("content-security-policy", "frame-ancestors 'none'");
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.end("method not allowed");
    return;
  }
  if (!expectedPassword()) {
    res.statusCode = 503;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: "ADMIN_PASSWORD unset" }));
    return;
  }
  const csrf = issueCsrf();
  res.statusCode = 200;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ csrf }));
}
