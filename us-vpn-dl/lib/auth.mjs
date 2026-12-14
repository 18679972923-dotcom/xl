import crypto from "node:crypto";

export const COOKIE = "usvpn_dl";
export const FAIL_COOKIE = "usvpn_rl";
export const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;
export const CSRF_TTL_MS = 30 * 60 * 1000;
export const MAX_ATTEMPTS = 8;
export const WINDOW_MS = 15 * 60 * 1000;
export const LOCK_MS = 15 * 60 * 1000;

/** @type {Map<string, { fails: number, windowStart: number, lockedUntil: number }>} */
const attempts = new Map();

/** @type {{ password: string, key: Buffer } | null} */
let cachedSigning = null;

/** Unlock password from App Secret only — no baked-in fallback. */
export function expectedPassword() {
  return (process.env.ADMIN_PASSWORD || "").trim();
}

/**
 * Session/CSRF HMAC key derived from ADMIN_PASSWORD via scrypt (cached per isolate).
 * Purpose string separates signing material from the raw unlock compare.
 */
function signingKey() {
  const password = expectedPassword();
  if (!password) {
    cachedSigning = null;
    return null;
  }
  if (cachedSigning && cachedSigning.password === password) return cachedSigning.key;
  const key = crypto.scryptSync(password, "us-vpn-dl-session-v3", 32);
  cachedSigning = { password, key };
  return key;
}

export function issueToken() {
  const key = signingKey();
  if (!key) return null;
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp }), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function tokenValid(token) {
  const key = signingKey();
  if (!key || !token) return false;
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
  if (!key) return null;
  const exp = Date.now() + CSRF_TTL_MS;
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = Buffer.from(JSON.stringify({ exp, nonce }), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(`csrf:${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}

export function csrfValid(token) {
  const key = signingKey();
  if (!key || !token) return false;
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

/**
 * Client bucket for lockout. On Vercel, trust platform-set x-forwarded-for.
 * Off Vercel (local preview), ignore client-supplied IP headers.
 */
export function clientKey(req) {
  if (process.env.VERCEL) {
    const fwd = String(req.headers["x-forwarded-for"] || "")
      .split(",")[0]
      .trim();
    if (fwd) return `v:${fwd}`;
  }
  return `s:${req.socket?.remoteAddress || "unknown"}`;
}

function rateLimitState(key) {
  const now = Date.now();
  let row = attempts.get(key);
  if (!row || now - row.windowStart > WINDOW_MS) {
    row = { fails: 0, windowStart: now, lockedUntil: 0 };
    attempts.set(key, row);
  }
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) {
      if (now - v.windowStart > WINDOW_MS && now > v.lockedUntil) attempts.delete(k);
      if (attempts.size <= 2000) break;
    }
  }
  return row;
}

/** Signed fail/lock cookie so lockout survives cold starts when the client keeps cookies. */
export function readFailState(req) {
  const key = signingKey();
  if (!key) return null;
  const raw = parseCookies(req.headers.cookie)[FAIL_COOKIE];
  if (!raw) return null;
  const parts = String(raw).split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", key).update(`rl:${payload}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.fails !== "number" || typeof data.lockedUntil !== "number") return null;
    if (typeof data.windowStart !== "number") return null;
    const now = Date.now();
    if (now - data.windowStart > WINDOW_MS && now > data.lockedUntil) return null;
    return data;
  } catch {
    return null;
  }
}

export function failCookieValue(state) {
  const key = signingKey();
  if (!key) return null;
  const payload = Buffer.from(
    JSON.stringify({
      fails: state.fails,
      windowStart: state.windowStart,
      lockedUntil: state.lockedUntil,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(`rl:${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}

export function cookieHeader(name, value, maxAgeSec) {
  const secure = process.env.VERCEL || process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${secure}`;
}

export function clearFailCookieHeader() {
  return cookieHeader(FAIL_COOKIE, "", 0);
}

export function isLocked(req) {
  const now = Date.now();
  const mem = rateLimitState(clientKey(req));
  if (now < mem.lockedUntil) return true;
  const cookie = readFailState(req);
  return !!(cookie && now < cookie.lockedUntil);
}

export function registerFailure(req) {
  const mem = rateLimitState(clientKey(req));
  mem.fails += 1;
  if (mem.fails >= MAX_ATTEMPTS) mem.lockedUntil = Date.now() + LOCK_MS;

  const prev = readFailState(req);
  const windowStart = prev && Date.now() - prev.windowStart <= WINDOW_MS ? prev.windowStart : mem.windowStart;
  const fails = Math.max(mem.fails, prev ? prev.fails + 1 : mem.fails);
  const lockedUntil = Math.max(
    mem.lockedUntil,
    fails >= MAX_ATTEMPTS ? Date.now() + LOCK_MS : prev?.lockedUntil || 0
  );
  if (fails >= MAX_ATTEMPTS) mem.lockedUntil = Math.max(mem.lockedUntil, lockedUntil);
  mem.fails = Math.max(mem.fails, fails);

  return { fails: mem.fails, windowStart, lockedUntil: mem.lockedUntil };
}

export function clearFailures(req) {
  attempts.delete(clientKey(req));
}

/** Browser same-origin navigations only — reject missing / cross-site / none. */
export function allowStateChange(req) {
  return req.headers["sec-fetch-site"] === "same-origin";
}

export function sessionOk(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE];
  if (!token) return false;
  return tokenValid(token);
}
