# US VPN download gate

Password-gated landing page (static + API).

Secrets (server-side only):
- `ADMIN_PASSWORD` — unlock gate
- `APK_URL` — https URL of the APK; streamed after unlock

Local: `ADMIN_PASSWORD=... npm start`  
Build: `npm run build`
