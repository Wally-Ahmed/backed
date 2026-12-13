# Backed: build status

Updated Sun 12/13, 12:35 AM.

## Done

- **L0 scaffold** (commit 464de3c): Vite + React + TypeScript shell, routes with placeholder pages, Netlify Functions stubs (501), a dev shim that serves the functions under the Vite dev server, shared types, seed data, typed API client, UI primitives. Checked: `npm run typecheck`, `npm test` (4 tests) and `npm run build` pass.
- **LB Bilt spec notes** (`docs/bilt/SPEC-NOTES.md`): what Bilt's two published specs define, with line citations.

## In progress

L1 server core, L2 Discover and Campaign screens, L3 Bilt adapter, L4 create form, review queue and calculator.

## How to run

```
npm install
npm run dev      # http://localhost:5273
npm test
```

## What is stubbed

Everything behind the API returns 501 until L1 and L3 land. Bilt is a labeled demo stub.

## Known limits from Bilt's specs

- No member sign-in and no member data endpoint exist in the published specs. Sign-in stays a labeled demo stub until Bilt documents one.
- Bilt Checkout (hosted page) can be wired from the spec, but needs staging credentials that only Bilt onboarding issues.
