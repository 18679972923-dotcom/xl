import {
  COOKIE,
  CSRF_COOKIE,
  FAIL_COOKIE,
  TOKEN_TTL_MS,
  WINDOW_MS,
  LOCK_MS,
  allowStateChange,
  clearFailCookieHeader,
  clearFailures,
  cookieHeader,
  csrfValid,
  expectedPassword,
  failCookieValue,
  isLocked,
  issueToken,
  registerFailure,
  timingSafeEqualString,
} from "../lib/auth.mjs";

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function redirect(res, location, extraCookies = []) {
  res.statusCode = 303;
  const cookies = extraCookies.filter(Boolean);
  if (cookies.length === 1) res.setHeader("set-cookie", cookies[0]);
  else if (cookies.length > 1) res.setHeader("set-cookie", cookies);
  res.setHeader("location", location);
  res.end();
}

export default async function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end("method not allowed");
    return;
  }
  if (!allowStateChange(req)) {
    res.statusCode = 403;
    res.end("forbidden");
    return;
  }
  if (isLocked(req)) {
    redirect(res, "/?err=" + encodeURIComponent("尝试过多，请稍后再试。"));
    return;
  }
  const expected = expectedPassword();
  if (!expected) {
    res.statusCode = 503;
    res.end("ADMIN_PASSWORD unset");
    return;
  }
  const form = Object.fromEntries(new URLSearchParams(await readBody(req)).entries());
  if (!csrfValid(req, form.csrf || "")) {
    const state = registerFailure(req);
    const rl = failCookieValue(state);
    redirect(res, "/?err=" + encodeURIComponent("会话失效，请刷新后重试。"), [
      rl ? cookieHeader(FAIL_COOKIE, rl, Math.ceil((WINDOW_MS + LOCK_MS) / 1000)) : null,
      cookieHeader(CSRF_COOKIE, "", 0),
    ]);
    return;
  }
  if (!timingSafeEqualString(form.password || "", expected)) {
    const state = registerFailure(req);
    const rl = failCookieValue(state);
    await new Promise((r) => setTimeout(r, 400 + Math.floor(Math.random() * 400)));
    redirect(res, "/?err=" + encodeURIComponent("口令错误"), [
      rl ? cookieHeader(FAIL_COOKIE, rl, Math.ceil((WINDOW_MS + LOCK_MS) / 1000)) : null,
      cookieHeader(CSRF_COOKIE, "", 0),
    ]);
    return;
  }
  clearFailures(req);
  const token = issueToken();
  redirect(res, "/download.html", [
    cookieHeader(COOKIE, token, Math.floor(TOKEN_TTL_MS / 1000)),
    clearFailCookieHeader(),
    cookieHeader(CSRF_COOKIE, "", 0),
  ]);
}
