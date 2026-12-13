# Porting and deploying

Nothing in this file has been verified yet. The app has not been deployed.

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
6. Read the "Known gap" section in that README first, if it is still listed: the Connect button may not finish in staging mode.

## If this ever moves into the team repo

Nothing is pushed there. The team's code was used only as a layout reference. Details are in `docs/team-repo-notes.md`.

- (a) New branch where our app replaces the repo root. One config, no path changes. It removes their app on that branch.
- (b) Our app in an `app/` subfolder, with the Netlify base directory set to `app`. Their root `netlify.toml` must be replaced or removed, and their app cannot run on the same site.

Option (a) is simpler.
