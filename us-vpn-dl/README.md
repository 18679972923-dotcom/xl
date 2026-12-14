# US VPN download gate

Password-gated landing page (static + API).

- `ADMIN_PASSWORD` — unlock gate (required App Secret; no baked-in fallback)
- APK is streamed from local `assets/us-vpn.apk` after unlock (gitignored — not on the public GitHub tree; keep a copy under the agent media store for publish)

Local preview: place `assets/us-vpn.apk`, then `ADMIN_PASSWORD=… npm start`  
Build: `npm run build`
