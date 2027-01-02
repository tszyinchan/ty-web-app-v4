# Jaxfr

Internal CMS and admin tool built with Angular 20 and Supabase. One build serves five subdomains under `tychan.net`.

## Subdomains

| Subdomain | Purpose | Access | Search Indexing |
| --- | --- | --- | --- |
| `jaxfr.tychan.net` | Main CMS and admin workspace | Login + feature grants | `noindex, nofollow` |
| `filelink.tychan.net` | File portal and device PIN view | Login or device PIN (`/d/:deviceKey`) | `noindex, nofollow` |
| `share.tychan.net` | Shared read-only modules | Opaque key validated by Supabase RPC | `noindex, nofollow` |
| `cg.tychan.net` | Live broadcast CG overlay | Token URL (`/o/:token`) | `noindex, nofollow` |
| `time.tychan.net` | Digital, analog, and flip world clock | Public | `index, follow` (requires edge `robots.txt` override) |

`getCurrentSubdomain()` in `src/app/core/utils/app-env.util.ts` routes by hostname prefix (`filelink`, `share`, `time`, `cg`); everything else defaults to Jaxfr.

## Tech Stack

- Angular 20 (standalone components, Signals, new control flow)
- Angular Material 20 and Angular CDK 20
- TypeScript 5.8
- Supabase (PostgreSQL, Auth, Realtime, Storage, Edge Functions)
- SCSS
- ESLint (`angular-eslint`) and Playwright
- Additional libraries: `angular-calendar`, `date-fns`, `date-fns-tz`, `ngx-quill`, `quill`, `marked`, `dompurify`, `html2canvas`, `diff`, `emoji-picker-element`

## Modules

Jaxfr launcher modules (`src/app/apps/jaxfr/pages/welcome/launcher.registry.ts`):

- Content and publishing: `Article`, `Blog` (manages posts consumed by `tychan.net/blog`), `Tyweb` (public site notice, popup, and contact settings), `DocSign`
- Operations and personal tools: `Work` (attendance, schedule, employment), `yyHome` (`yyems` bills, groceries, fridge, prices, split), `Ledger`, `Daily Log`, `Workout` (`fit`), `Chat`, `Filelink`, `CG`, `AI`
- Admin and system: `Settings` (theme, launcher layout, Web Push), `Users` (users, groups, invitations), `Development` (app registry, features, functions, logs; `/development/category/*` redirects to `/development/feature/*`)

Other routes and backend components:

- `Archive` (`/archive/yy525`) and `/aero-demo` (standalone style demo)
- Public Web Push service worker (`public/push-sw.js`)
- Supabase Edge Functions (`supabase/functions/`): `ai-chat`, `chat-push`, `filelink-pin-admin`, `filelink-pin-view`, `register-with-invite`, `send-password-reset`, `set-user-password`

## Local Development

### Prerequisites

- Node.js `^20.19.0`, `^22.12.0`, or `>=24.0.0` (matching `@angular/core` 20 `engines.node`)
- npm

### Install

```bash
npm install
```

### Environment Configuration

`angular.json` has no `fileReplacements` entry. Create `src/environments/environment.ts` (gitignored) with:

```ts
export const environment = {
  supabaseUrl: 'YOUR_SUPABASE_URL',
  supabaseKey: 'YOUR_SUPABASE_ANON_KEY',
  washLogGasUrl: 'YOUR_WASH_LOG_GAS_URL',
  washLogToken: 'YOUR_WASH_LOG_TOKEN',
};
```

`VAPID_PUBLIC_KEY` for Web Push is defined in `src/app/app.constants.ts` (the private key stays in Edge Function secrets).

### Commands

```bash
npm start      # Dev server at http://localhost:4200/
npm run build  # Production build to dist/ty-web-app-v4
npm run lint   # ESLint check across src/**/*.ts and src/**/*.html
```

### Local Subdomain Routing

`angular.json` sets `allowedHosts: ["cg.localhost", ".localhost"]`, so Chromium-based browsers can test subdomains directly:

- `http://localhost:4200/` (Jaxfr)
- `http://filelink.localhost:4200/` (Filelink)
- `http://share.localhost:4200/<accessKey>/<moduleId>` (Share)
- `http://time.localhost:4200/` (Time)
- `http://cg.localhost:4200/o/<token>` (CG overlay)

## Deployment and SEO

Build output is written to `dist/ty-web-app-v4`. Configure the host with SPA fallback routing to `index.html` and map all five subdomains to the same build.

Because all subdomains share one static build, `public/robots.txt` defaults to `Disallow: /` and `src/index.html` defaults to `noindex, nofollow` so private subdomains stay hidden. `src/index.html` updates `<meta name="robots">` to `index, follow` on `time.*` hosts and scopes fonts, titles, and the Jaxfr manifest per subdomain.

To make `time.tychan.net` crawlable and tighten crawling protection on the other hosts, configure these rules at the hosting/edge layer (for example Cloudflare Workers, Transform Rules, or Pages Functions):

- Serve `robots.txt` on `time.tychan.net` with `User-agent: *` and `Allow: /` (otherwise the static `Disallow: /` blocks crawlers from reading the `index, follow` meta tag).
- Send `X-Robots-Tag: noindex, nofollow` response headers on `jaxfr.tychan.net`, `filelink.tychan.net`, `share.tychan.net`, and `cg.tychan.net`.
- Optionally rewrite static `<head>` tags per hostname if non-JS link-preview scrapers need subdomain-specific titles and Open Graph metadata.

For Supabase Auth, configure `Site URL` and `Redirect URLs` for `reset-password` (see `.agents/rules/deployment-hosts.md`). For `/ai` Edge Function setup, see `src/app/apps/jaxfr/features/ai/README.md`.

## Conventions

- Repository rules live in `AGENTS.md` and `.agents/rules/`.
- Workflow notes live in `docs/ai-workflow-cheat-sheet.md`.
- App version source of truth is `APP_CONFIG.version` in `src/app/app.constants.ts`.
