import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APK_PATH = path.join(__dirname, "private", "us-vpn.apk");
const PORT = Number(process.env.PORT || 3456);
const PASSWORD = process.env.ADMIN_PASSWORD || "";
const COOKIE = "usvpn_dl";
const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;

function expectedPassword() {
  return PASSWORD || null;
}

function signingKey() {
  const password = expectedPassword();
  if (!password) return null;
  return crypto.createHmac("sha256", "us-vpn-dl-v1").update(password).digest();
}

function issueToken() {
  const key = signingKey();
  if (!key) return null;
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp }), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function tokenValid(token) {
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

function timingSafeEqualString(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function hasValidSession(req) {
  const cookies = parseCookies(req.headers.cookie);
  return tokenValid(cookies[COOKIE]);
}

function allowStateChange(req) {
  const site = req.headers["sec-fetch-site"];
  if (site === "same-origin" || site === "none") return true;
  if (!site) {
    const origin = req.headers.origin;
    if (!origin || origin === "null") return false;
    try {
      const u = new URL(origin);
      const host = req.headers.host || "";
      return u.host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function htmlPage(body, status = 200, extraHeaders = {}) {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>US VPN</title>
  <style>
    :root { color-scheme: dark; }
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center;
      font-family: "IBM Plex Sans", "Segoe UI", sans-serif;
      background: radial-gradient(1200px 600px at 20% 0%, #0f3d2e 0%, #06261c 45%, #03150f 100%);
      color: #f4fff8;
    }
    main {
      width: min(420px, 92vw); padding: 2rem; border: 1px solid #2f6b55;
      background: rgba(6, 38, 28, 0.72); backdrop-filter: blur(8px);
    }
    h1 { margin: 0 0 .5rem; font-size: 2rem; letter-spacing: .06em; color: #c8f560; }
    p { margin: 0 0 1.25rem; color: #9bc4b0; line-height: 1.5; }
    label { display: block; margin-bottom: .4rem; color: #9bc4b0; font-size: .9rem; }
    input[type=password] {
      width: 100%; box-sizing: border-box; padding: .85rem 1rem; border-radius: 0;
      border: 1px solid #2f6b55; background: #03150f; color: #f4fff8; font-size: 1rem;
    }
    button, .btn {
      display: inline-block; margin-top: 1rem; padding: .9rem 1.2rem; border: 1px solid #c8f560;
      background: #0b3d2e; color: #c8f560; font-size: 1rem; text-decoration: none; cursor: pointer;
    }
    .err { color: #ffb4a8; margin-top: .75rem; }
    .note { font-size: .85rem; color: #6f9888; margin-top: 1.25rem; }
    code { color: #c8f560; }
  </style>
</head>
<body>
  <main>${body}</main>
</body>
</html>`;
  return {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
    body: html,
  };
}

function loginForm(error) {
  return htmlPage(`
    <h1>US VPN</h1>
    <p>一键 Android APK 下载。持有下载链接与口令即等于节点访问权，请勿外传。</p>
    <form method="POST" action="/unlock">
      <label for="password">访问口令</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required />
      <button type="submit">解锁下载</button>
      ${error ? `<div class="err">${error}</div>` : ""}
    </form>
    <p class="note">arm64 · VpnService · sing-box / libbox · VLESS Reality Vision</p>
  `);
}

function downloadPage() {
  return htmlPage(`
    <h1>US VPN</h1>
    <p>已解锁。安装后点主按钮连接；期望出口 IP <code>198.3.125.201</code>。</p>
    <a class="btn" href="/file/us-vpn.apk">下载 us-vpn.apk</a>
    <p class="note">仅 arm64-v8a。首次需授权 VPN。下载页与 APK 均含个人节点配置。</p>
  `);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function parseForm(body) {
  return Object.fromEntries(new URLSearchParams(body).entries());
}

function send(res, response) {
  res.writeHead(response.status, response.headers);
  res.end(response.body);
}

const app = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const method = req.method || "GET";

    if (method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      if (!expectedPassword()) {
        return send(res, htmlPage(`<h1>US VPN</h1><p class="err">服务未配置 ADMIN_PASSWORD。</p>`, 503));
      }
      if (hasValidSession(req)) return send(res, downloadPage());
      return send(res, loginForm());
    }

    if (method === "POST" && url.pathname === "/unlock") {
      if (!allowStateChange(req)) {
        return send(res, htmlPage(`<h1>US VPN</h1><p class="err">拒绝跨站请求。</p>`, 403));
      }
      const expected = expectedPassword();
      if (!expected) {
        return send(res, htmlPage(`<h1>US VPN</h1><p class="err">未配置口令。</p>`, 503));
      }
      const form = parseForm(await readBody(req));
      if (!timingSafeEqualString(form.password || "", expected)) {
        return send(res, loginForm("口令错误"));
      }
      const token = issueToken();
      const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
      res.writeHead(303, {
        location: "/",
        "set-cookie": `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}${secure}`,
        "cache-control": "no-store",
      });
      return res.end();
    }

    if ((method === "GET" || method === "HEAD") && url.pathname === "/file/us-vpn.apk") {
      if (!hasValidSession(req)) {
        res.writeHead(302, { location: "/", "cache-control": "no-store" });
        return res.end();
      }
      if (!fs.existsSync(APK_PATH)) {
        return send(res, htmlPage(`<h1>US VPN</h1><p class="err">APK 缺失。</p>`, 404));
      }
      const stat = fs.statSync(APK_PATH);
      res.writeHead(200, {
        "content-type": "application/vnd.android.package-archive",
        "content-length": String(stat.size),
        "content-disposition": 'attachment; filename="us-vpn.apk"',
        "cache-control": "no-store",
      });
      if (method === "HEAD") return res.end();
      fs.createReadStream(APK_PATH).pipe(res);
      return;
    }

    send(res, htmlPage(`<h1>US VPN</h1><p class="err">未找到。</p>`, 404));
  } catch (err) {
    console.error(err);
    send(res, htmlPage(`<h1>US VPN</h1><p class="err">服务器错误。</p>`, 500));
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`us-vpn-dl listening on http://127.0.0.1:${PORT}`);
});
