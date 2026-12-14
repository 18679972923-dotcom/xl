import crypto from "node:crypto";

export const COOKIE = "usvpn_dl";
export const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;
export const CSRF_TTL_MS = 30 * 60 * 1000;
export const MAX_ATTEMPTS = 8;
export const WINDOW_MS = 15 * 60 * 1000;
export const LOCK_MS = 15 * 60 * 1000;

/** User-chosen unlock password (optional ADMIN_PASSWORD override). */
const BUILTIN_PASSWORD = "200208";

/** @type {Map<string, { fails: number, windowStart: number, lockedUntil: number }>} */
const attempts = new Map();

export function expectedPassword() {
  const fromEnv = (process.env.ADMIN_PASSWORD || "").trim();
  return fromEnv || BUILTIN_PASSWORD;
}

function signingKey() {
  const password = expectedPassword();
  // Salted derivation so the raw password is not used directly as HMAC key material.
  return crypto.scryptSync(password, "us-vpn-dl-v2", 32);
}

export function issueToken() {
  const key = signingKey();
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp }), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function tokenValid(token) {
  if (!token) return false;
  const key = signingKey();
  const parts = String(token).split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof data.exp === "number" && Date.now() <= data.exp;
  } catch {
    return false;
  }
}

export function issueCsrf() {
  const key = signingKey();
  const exp = Date.now() + CSRF_TTL_MS;
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = Buffer.from(JSON.stringify({ exp, nonce }), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(`csrf:${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}

export function csrfValid(token) {
  if (!token) return false;
  const key = signingKey();
  const parts = String(token).split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", key).update(`csrf:${payload}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof data.exp === "number" && Date.now() <= data.exp && typeof data.nonce === "string";
  } catch {
    return false;
  }
}

export function timingSafeEqualString(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function clientKey(req) {
  // Prefer platform-provided client IP; do not trust first X-Forwarded-For alone.
  const vercel = String(req.headers["x-vercel-forwarded-for"] || "")
    .split(",")[0]
    .trim();
  if (vercel) return vercel;
  const realIp = String(req.headers["x-real-ip"] || "").trim();
  if (realIp) return realIp;
  return req.socket?.remoteAddress || "unknown";
}

function rateLimitState(key) {
  const now = Date.now();
  let row = attempts.get(key);
  if (!row || now - row.windowStart > WINDOW_MS) {
    row = { fails: 0, windowStart: now, lockedUntil: 0 };
    attempts.set(key, row);
  }
  // Cap map growth
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) {
      if (now - v.windowStart > WINDOW_MS && now > v.lockedUntil) attempts.delete(k);
      if (attempts.size <= 2000) break;
    }
  }
  return row;
}

export function isLocked(key) {
  return Date.now() < rateLimitState(key).lockedUntil;
}

export function registerFailure(key) {
  const row = rateLimitState(key);
  row.fails += 1;
  if (row.fails >= MAX_ATTEMPTS) row.lockedUntil = Date.now() + LOCK_MS;
}

export function clearFailures(key) {
  attempts.delete(key);
}

export function allowStateChange(req) {
  const site = req.headers["sec-fetch-site"];
  return site === "same-origin" || site === "none";
}

export function sessionOk(req) {
  const cookies = parseCookies(req.headers.cookie);
  return tokenValid(cookies[COOKIE]);
}
