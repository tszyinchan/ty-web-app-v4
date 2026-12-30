---
trigger: glob
description: Production hostnames for Jaxfr and sibling apps on tychan.net, subdomain routing, and reset-password URLs.
globs: "**/src/environments/**, **/src/app/core/guards/**, **/src/app/app.routes.ts, **/src/app/apps/share/**, **/src/app/apps/filelink/**, **/src/app/apps/time/**, **/src/app/apps/cg/**, **/src/app/apps/jaxfr/features/auth/**, **/src/app/pages/login/**, **/src/app/pages/reset-password/**"
---

# Production hosts

Apex is `tychan.net`. Apps are **subdomains of that host**. Jaxfr is **not** `jaxfr.*`.

| App (`SUBDOMAINS`) | Production | Local (default `ng serve`) |
|---|---|---|
| Jaxfr (`jaxfr`, default) | `https://app.tychan.net` | `http://localhost:4200` |
| Filelink (`filelink`) | `https://filelink.tychan.net` | hostname starting with `filelink` |
| Share (`share`) | `https://share.tychan.net` | hostname starting with `share` |
| Time (`time`) | `https://time.tychan.net` | hostname starting with `time` |
| CG (`cg`) | `https://cg.tychan.net` | hostname starting with `cg`, local overlay is `http://cg.localhost:4200/o/<token>` |

`getCurrentSubdomain()` returns Filelink / Share / Time / CG only when `hostname.startsWith` that prefix; **everything else is Jaxfr** (including `app.tychan.net` and `localhost`).

Password reset (`/reset-password`) lives on **Jaxfr only**. Do **not** use `{{ .ConfirmationURL }}` in the Reset Password email: that hits `/auth/v1/verify` and then Auth's **Site URL**. A leftover `http://localhost:3000` Site URL produces exactly that redirect (and scanners prefetching `/verify` burn the one-time token → `otp_expired`).

Email template button href (production):

`https://app.tychan.net/reset-password?token_hash={{ .TokenHash }}&type=recovery`

Authentication → URL Configuration (still set these; Site URL is used elsewhere):

- **Site URL:** `https://app.tychan.net` (not `http://localhost:3000`)
- **Redirect URLs:**
  - `http://localhost:4200/reset-password`
  - `https://app.tychan.net/reset-password`

`send-password-reset` allowlist must match those two (transitional `app.tszyin.com` may remain temporarily during domain migration). Do not allowlist `jaxfr.` as if it were the production host. Share public URLs are `https://share.tychan.net/<accessKey>/<moduleId>`. Filelink PIN device URLs are `https://filelink.tychan.net/d/<deviceKey>`.
