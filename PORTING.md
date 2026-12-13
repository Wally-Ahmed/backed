# Porting and deploying

Nothing in the deploy steps below has been verified yet. The app has not been deployed. (The local staging checkout calls are verified; see `README.md`.)

## Deploy on Netlify (first time)

In the Netlify UI:

1. Add new site, import from GitHub, pick `Wally-Ahmed/backed`, branch `main`.
2. Leave build settings as they come from `netlify.toml`:
   - build command: `npm run build`
   - publish directory: `dist`
   - functions directory: `netlify/functions`
3. Environment variables: none are required for the stub demo.
   - `BACKED_STORE=blobs` is the override if the store is not picked automatically.
   - Set the `BILT_*` variables only when Bilt issues staging credentials.
4. Deploy.

Check after the first deploy:

- Open the site on a phone.
- The six campaigns load on Discover.
- Connect Bilt (stub) works.
- Give 100 points to the Christopher Street Pantry campaign.
- Buy the grocery bag through the stub checkout.
- Create a campaign, then approve it in the Reviewer view.
- Reset demo works.
- Reload the page and confirm the numbers persist. This proves the Blobs store.
- Open the function logs in Netlify and look for errors.

Assumed until this list passes: Netlify Blobs as the store from Functions, function bundling, and the public origin in redirects.

## Switching Bilt Checkout to staging

Full steps: `netlify/functions/_lib/bilt/README.md`. In short:

1. Get a staging client id and secret from Bilt onboarding, with the checkout scope and `hosted` capability bound to the client.
2. Set `BILT_MODE=staging` and the other required `BILT_*` variables (names in `.env.example`) in the Netlify site settings.
3. Register the webhook URL `<site>/.netlify/functions/bilt-webhook` with Bilt and set `BILT_WEBHOOK_PUBLIC_KEY` (optional).
4. Return redirects must be `https` (or `http://localhost`), so the deployed origin works; set `BILT_REDIRECT_BASE_URL` if needed.
5. Only Bilt onboarding can grant the credentials, the webhook key and the `self-contained` setup.
6. Sign-in in staging mode is the demo stub, and it works: the stub sign-in action runs in both modes. The old gap (Connect not finishing in staging) is fixed. Guest checkout needs no sign-in: each demo session makes its own random guest customer id.
7. The hosted staging checkout page is behind a "Protected Page" password wall that Bilt's docs do not mention. The shared event password came from an organizer's post in the hackathon Discord, not from the guide. Someone on the team must type it first. Once it is typed, paying is verified locally (Sun 12/13, about 2:55 AM, `localhost:45454`, guest checkout, test card, +$2 credited once). Netlify, webhooks, a points-funded purchase and a member checkout are not verified. See "Blocked" in `netlify/functions/_lib/bilt/README.md`.

## Member MCP sign-in cannot be deployed

The live "Sign in with Bilt" uses Bilt's hackathon client. Bilt's track guide allows exactly two redirect URIs for it: `http://localhost:45454/callback` and `http://127.0.0.1:45454/callback`. The match is exact. So live sign-in cannot work on a deployed site with this client. On any other origin the app uses the labeled demo stub. A deployed sign-in would need a client with our own redirect URI, which only Bilt can issue.

Checkout redirects are different: Bilt accepts `https` or `http://localhost` (any port, not `127.0.0.1`), so a deployed origin works there. Set `BILT_REDIRECT_BASE_URL` if needed.

## If this ever moves into the team repo

Nothing is pushed there. The team's code was used only as a layout reference. Details are in `docs/team-repo-notes.md`.

- (a) New branch where our app replaces the repo root. One config, no path changes. It removes their app on that branch.
- (b) Our app in an `app/` subfolder, with the Netlify base directory set to `app`. Their root `netlify.toml` must be replaced or removed, and their app cannot run on the same site.

Option (a) is simpler.
