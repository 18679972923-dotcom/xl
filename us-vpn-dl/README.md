# US VPN download gate

Password-gated landing page (static + API).

- `ADMIN_PASSWORD` — unlock gate (required App Secret; no baked-in fallback)
- APK is streamed from bundled `assets/us-vpn.apk` after unlock (not from `public/`)

Local preview: `ADMIN_PASSWORD=… npm start`  
Build: `npm run build`
