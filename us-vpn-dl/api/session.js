import { sessionOk } from "../lib/auth.mjs";

export default function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  res.setHeader("content-type", "application/json");
  res.statusCode = 200;
  res.end(JSON.stringify({ ok: sessionOk(req) }));
}
