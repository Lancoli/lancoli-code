# Operations — security, monitoring, backup

## Security
- Headers for `/LancoliCode/` in the root `docker/nginx.conf`: strict CSP (`'self'` + hash of the JSON-LD),
  HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`.
- If the JSON-LD of `index.html` changes, recompute its hash (sha256, base64) in nginx.conf **and**
  `tests/e2e.mjs`: the test serves the page with the same CSP and fails on any violation.
- Dependencies: none in the browser (no npm, no CDN). HSTS only takes effect behind HTTPS.

## Monitoring (planned, nothing in place yet)
- Plan: an external HTTP probe (self-hosted Uptime Kuma or equivalent) on the public `/LancoliCode/` address,
  every 5 min, email alert to the owner after 2 failures.
- To do once the public address is live (N2 criterion `en-ligne`).

## Analytics
- `js/analytics.js` loads Umami from `/u`. The root `docker/nginx.conf` has no `/u` proxy yet (the Studio's
  own nginx has one): add it, create the site in Umami, then put its id in `js/analytics.js`.

## Backup
- The site holds no data: everything is in the git repository (GitHub, private). Restore = clone and serve.
- Data outside the repository: the Umami database, backed up with the Studio's (`pg_dump` of the `umami-db`
  container). Restore to be tested once, then validated in HAL.

## Secrets — key to regenerate before N2
- The Supabase key of the feedback widget was once tracked in `retours/retours-config.js` (commit 6114f0b). The file
  has not been tracked since: it is ignored (`.gitignore`, `retours-config.js`) and only exists as a local copy.
- Published history is not rewritten. The owner must **regenerate that key in Supabase before N2** (public
  repository), then put the new one only in the ignored local file. The value is written nowhere in this repo.
