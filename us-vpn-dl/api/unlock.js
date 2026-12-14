import {
  COOKIE,
  TOKEN_TTL_MS,
  allowStateChange,
  clearFailures,
  clientKey,
  csrfValid,
  expectedPassword,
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
  const key = clientKey(req);
  if (isLocked(key)) {
    res.statusCode = 303;
    res.setHeader("location", "/?err=" + encodeURIComponent("尝试过多，请稍后再试。"));
    res.end();
    return;
  }
  const expected = expectedPassword();
  if (!expected) {
    res.statusCode = 503;
    res.end("ADMIN_PASSWORD unset");
    return;
  }
  const form = Object.fromEntries(new URLSearchParams(await readBody(req)).entries());
  if (!csrfValid(form.csrf || "")) {
    registerFailure(key);
    res.statusCode = 303;
    res.setHeader("location", "/?err=" + encodeURIComponent("会话失效，请刷新后重试。"));
    res.end();
    return;
  }
  if (!timingSafeEqualString(form.password || "", expected)) {
    registerFailure(key);
    await new Promise((r) => setTimeout(r, 400 + Math.floor(Math.random() * 400)));
    res.statusCode = 303;
    res.setHeader("location", "/?err=" + encodeURIComponent("口令错误"));
    res.end();
    return;
  }
  clearFailures(key);
  const token = issueToken();
  const secure = process.env.VERCEL || process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.statusCode = 303;
  res.setHeader(
    "set-cookie",
    `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}${secure}`
  );
  res.setHeader("location", "/download.html");
  res.end();
}
