# Team repo deploy notes (reference clone: /Users/wally/Documents/GitHub/backed-team)

Read-only clone of GreenCitrea/backed, main. Only deploy layout recorded here.

## Deploy layout
- Branches: origin/main only. One commit so far (2026-12-12, "Build Backed neighborhood pilot and succession sandbox with provider adapters and tests").
- Top-level files: README.md, .gitignore, Start.cmd, template.html, style.css, engine.js, app.js, server.mjs, test.mjs, build.cjs, netlify.toml, netlify/functions/backed.mjs.
- No package.json, no lockfile, no .nvmrc/engines field, no CI workflows (.github absent). README says Node 22.13+ or 24 LTS, no npm dependencies.
- .gitignore: .env*, node_modules, .netlify, *.log, public/ (build output is not committed).
- Build: `node build.cjs` reads template.html, style.css, engine.js, app.js and writes a single `public/index.html` (inlined CSS and JS).
- netlify.toml, in full:
  - [build] command = "node build.cjs", publish = "public", functions = "netlify/functions"
  - redirect: /api/* -> /.netlify/functions/backed/:splat (status 200)
  - headers for /*: X-Content-Type-Options nosniff, Referrer-Policy no-referrer, X-Frame-Options DENY, Permissions-Policy geolocation/microphone/camera all denied
  - no SPA catch-all redirect, no node_bundler setting (default), no [functions] table
- Functions: one file, netlify/functions/backed.mjs, newer shape (`export default async function handler(req)` returning `Response.json`), ESM, uses node:crypto. No edge-functions folder.
- Env var NAMES referenced (values never read): BILT_CLIENT_SECRET, STRING_API_KEY, WHOP_API_KEY, WHOP_MEMBERSHIP_ID, WHOP_PRODUCT_ID, ADVISER_CODE (server.mjs also reads BILT_SEARCH_ARGS locally).
- Their public demo is hosted on Netlify (README names a backed-village.netlify.app site).

## How our build could land there
Ours: Vite + React + TS, `npm run build` -> `dist`, functions in netlify/functions (TS, esbuild bundler), SPA catch-all redirect `/* -> /index.html`, package.json + package-lock.json, tests/, src/, shared/, dev/.

### (a) New branch, our app replaces the root
- Same-name collisions: `netlify.toml`, `netlify/functions/` (theirs has only backed.mjs; ours has different file names, so no function-file clash, but their `/api/*` redirect would be dropped), `.gitignore`, `README.md`. Also `public/` is theirs vs our `dist/`.
- Their own app files (app.js, engine.js, server.mjs, template.html, style.css, build.cjs, test.mjs, Start.cmd) would be deleted on the branch, not collide by name.
- netlify.toml conflicts: build command (node build.cjs vs npm run build), publish dir (public vs dist), bundler (default vs esbuild), redirects (/api/* proxy vs SPA catch-all), headers (theirs adds security headers; ours has none). We would keep ours and optionally copy their [[headers]] block.
- Netlify would need Node >= 22 setting if not default, and env vars set in site settings.
- Simpler to reason about: clean slate, but it erases their app on that branch and the existing site build settings stay valid only if the deploy is pointed at that branch.

### (b) Subfolder `app/`
- Put our whole project in `app/`. Root collisions: none by file name except that two netlify.toml files would exist; Netlify reads the one at the repo root (or at the configured base directory).
- Needs: Netlify site setting base directory = `app` (or root netlify.toml with `[build] base = "app"`), then `command = "npm run build"`, `publish = "dist"` and `[functions] directory = "netlify/functions"` resolved relative to base. Their root netlify.toml (build command, publish `public`, functions `netlify/functions`, /api redirect) would conflict and must be replaced or removed, since only one config applies to a site; their root-level backed.mjs function would no longer be deployed.
- Running both apps on one site is not workable with a single publish dir and one SPA catch-all; they would need separate Netlify sites or branches.
- Dependencies: a root with no package.json is fine; `app/package.json` installs under base.

### Which looks simpler
(a) is simpler: one config, no base/path relocation. (b) only helps if their app must stay on main untouched; it still needs the root netlify.toml changed or a separate Netlify site pointed at `app/`.
