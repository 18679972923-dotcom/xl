# US VPN download gate

Password-gated landing page (static + API).

- `ADMIN_PASSWORD` — unlock gate (required App Secret; no baked-in fallback)
- `APK_URL` — HTTPS URL of the APK; server streams it only after unlock (preferred for hosting; large binaries are not packed)
- Local preview may also use `private/us-vpn.apk` when `APK_URL` is unset

Local preview: `ADMIN_PASSWORD=… npm start`  
Build: `npm run build`
