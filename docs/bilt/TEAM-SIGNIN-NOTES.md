Source: a teammate's reference app only. NOT in Bilt's published specs. UNVERIFIED until a live sign-in with a real Bilt staging account succeeds.

# Bilt member sign-in in the team reference app (read-only notes, 2026-12-13)

**Read this first: the premise needs correcting.**
- The reference app's PKCE sign-in is **not a staging flow**. It uses `https://www.bilt.com/realms/BILT/...` and `https://mcp.bilt.com/mcp` (server.mjs:6, :15). No staging host appears anywhere in the sign-in path. SPEC-NOTES.md line 15 lists `www.bilt.com` as Bilt's **production** host (for the enterprise-partner realm; this is realm `BILT`). A live test of this flow would therefore use a **real Bilt member account** and grant scope `member:account:manage`.
- "Guest staging" in that app (README:16 "BILT_CLIENT_SECRET for guest staging") means the **client-credentials checkout** in netlify/functions/backed.mjs:19-20. That checkout has no member sign-in. It is the flow SPEC-NOTES.md already covers, and it is not described further here.
- The app reads **no member field**: no name, tier or points (item 5).

## 1. Sign-in sequence (server-built, server.mjs)
1. The browser follows the link `/api/login` (app.js:123 `href="/api/login">Continue to Bilt`). The link is rendered only when `local=location.hostname==='127.0.0.1'` (app.js:4).
2. The server creates state and verifier (server.mjs:7, :46): `nonce=()=>randomBytes(40).toString('base64url')`, `pending={state:nonce(),verifier:nonce(),until:Date.now()+300000}`. Both are 40 random bytes, base64url. They are kept in ONE module-level variable, `let pending` (server.mjs:8), in server memory only, with a 5-minute expiry.
3. It sets a cookie that binds the state (server.mjs:47): `'backedstate='+pending.state+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=300'`.
4. It redirects with a 302 to the authorize URL (server.mjs:48): `auth+'auth?'+new URLSearchParams({...})`, where `auth='https://www.bilt.com/realms/BILT/protocol/openid-connect/'` (server.mjs:6). The authorization endpoint is `https://www.bilt.com/realms/BILT/protocol/openid-connect/auth`, a Keycloak-style path.

| Param | Value / source |
|---|---|
| client_id | `'hackathon-connector'` (server.mjs:6), a public client |
| redirect_uri | `base+'/callback'` = `http://127.0.0.1:45454/callback` (server.mjs:6) |
| scope | `'member:account:manage'` (server.mjs:48). No `openid` and no `offline_access`. |
| response_type | `'code'` |
| state | `pending.state` |
| code_challenge_method | `'S256'` |
| code_challenge | `createHash('sha256').update(pending.verifier).digest('base64url')` |
| resource / audience / nonce / prompt | not sent |

## 2. Callback (server.mjs:50-58)
- The redirect URI is fixed to a loopback address and port: `http://127.0.0.1:45454/callback`. The server listens only on `.listen(45454,'127.0.0.1',...)` (server.mjs:72).
- Every request is rejected unless `req.headers.host==='127.0.0.1:45454'`, and an Origin header, when present, must equal `base` (server.mjs:41). So `localhost:45454` fails too. Cross-site requests are allowed only for `/` and `/callback?` (server.mjs:40).
- State check (server.mjs:51-52): `const a=pending;pending=null` makes the state single-use and consumed even on failure. The callback then requires all of these: `a` exists, `a.until` has not passed, `url.searchParams.get('state')===a.state`, `req.headers.cookie?.includes('backedstate='+a.state)`, and a `code` is present. Any failure returns a plain 400 (server.mjs:71). The callback ignores any `error` parameter.
- On a deployed Netlify origin, `/api/*` is rewritten to the function (netlify.toml:5-8). netlify/functions/backed.mjs has no `login` or `callback` route and returns 400 for them (backed.mjs:56). The deployed UI shows instead "Member login requires the local companion at 127.0.0.1:45454." (app.js:123). **No deployed sign-in exists in the reference app.**

## 3. Token exchange (server.mjs:53-55)
- `fetch(auth+'token',{method:'POST',redirect:'error',body:new URLSearchParams({client_id,redirect_uri,grant_type:'authorization_code',code:...,code_verifier:a.verifier})})`, sent as a form-urlencoded POST to `https://www.bilt.com/realms/BILT/protocol/openid-connect/token`.
- It is a **public client with no client secret**: no secret field and no Authorization header.
- It reads only `access_token` and `expires_in`: `member={token:t.access_token,expires:Date.now()+1000*(t.expires_in||900),key:nonce()}`. Any `refresh_token` or `id_token` is ignored. The 900 s value is a fallback, not a confirmed lifetime.
- The token is stored only in server memory (`let member`, server.mjs:8). The browser gets an opaque session key: `'backed='+member.key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=900'` (server.mjs:56), then a redirect to `/?connected`. app.js:170 sees `?connected` and reopens the Connections panel.

## 4. Discovery / dynamic registration
None. There is no `.well-known` request and no dynamic client registration. The authorize and token URLs and the client id are hard-coded (server.mjs:6). The MCP server's own OAuth metadata is never fetched.

## 5. What is read after sign-in (server.mjs:9-36, :59-62)
- `/api/nearby` requires `member` and `req.headers.cookie?.includes('backed='+member.key)` (server.mjs:60). nearby() also refuses an expired token and calls less than 5 s apart (server.mjs:10).
- Protocol: MCP Streamable HTTP, JSON-RPC 2.0, `POST https://mcp.bilt.com/mcp` (server.mjs:15). Headers: `Authorization:'Bearer '+member.token`, `Content-Type: application/json`, `Accept:'application/json, text/event-stream'` (server.mjs:13). `Mcp-Session-Id` is echoed back from the response (server.mjs:17), and `MCP-Protocol-Version` is set from the initialize result (server.mjs:24). An SSE body is parsed by taking the first `data: ` line (server.mjs:19).
- Calls in order: `initialize` with `{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'backed',version:'1.0'}}` (:23), then the notification `notifications/initialized` (:25), then `tools/list` (:26), then `tools/call` (:31).
- **The tool name is guessed.** The code accepts the first tool that matches `/^(search_restaurants|search_dining|search_dining_restaurants|restaurant_search|find_restaurants)$/` (:27). If none matches, it logs the search/restaurant tool names and fails (:28). Arguments are built by intersecting the tool's `inputSchema.properties` with fixed values: NYU-area lat/lng, `query:'coffee'`, `city:'New York'`, `limit:8`, plus the `BILT_SEARCH_ARGS` JSON (:29-30). The author evidently did not know the real tool name or schema, so this half may never have run successfully.
- Fields read: it takes `structuredContent`, or else parses the first text content as JSON (:32). It then walks the result for any key matching `/^(restaurant_?name|venue_?name|name)$/i` and returns `{names:[...]}` with at most 8 entries (:34-35). The UI lists these as "Live Bilt results" (app.js:160).
- **No member field is read or shown**: no first name, tier, points or member id. There is no userinfo call, no `openid` scope and no id_token decoding. Our adapter's `completeSignIn` member display field has **no precedent** in the reference app. Where such a field could come from is **unconfirmed**.

## 6. Hard-coded Bilt values
| Value | Purpose | file:line |
|---|---|---|
| `https://www.bilt.com/realms/BILT/protocol/openid-connect/` | authorize (`auth`) + token (`token`) base | server.mjs:6 |
| `hackathon-connector` | public PKCE client id | server.mjs:6 |
| `http://127.0.0.1:45454` / `/callback` | base + redirect URI | server.mjs:6 |
| `member:account:manage` | scope | server.mjs:48 |
| `https://mcp.bilt.com/mcp` | member MCP endpoint | server.mjs:15 |
| `2025-06-18` | MCP protocolVersion requested | server.mjs:23 |
| five dining tool names (see 5) | tools/call target | server.mjs:27 |
| `https://staging.biltrewards.com`, `https://staging.partnerapi.biltrewards.com/partner/checkout/v1/checkout-sessions` | checkout only (not sign-in) | backed.mjs:2 |
| checkout client id (confidential client; not copied) | checkout token only | backed.mjs:19 |
| `/realms/enterprise-partner/protocol/openid-connect/token` | checkout token only | backed.mjs:20 |

No API keys, tokens or secrets are hard-coded. test.mjs:11 asserts the built HTML does not contain `BILT_CLIENT_SECRET`.

## 7. Env var names
- `BILT_SEARCH_ARGS`: optional JSON merged into the dining-search arguments (server.mjs:29). It is the **only** env var the sign-in path reads.
- `BILT_CLIENT_SECRET`: the checkout client-credentials secret (backed.mjs:19, :44, :47-48). The sign-in does not use it.
- server.mjs:5 loads `.env` when one exists. That file was not opened.

## 8. Stated source of these values
The repo gives **no source** for the client id, realm, scope or MCP URL: no guide, no hackathon document and no Bilt staff are mentioned. The nearest statements are README:15 ("Member discovery is local only. Connections explains the broad Bilt scope before sign-in. Uses a loopback PKCE flow, short-lived in-memory session and a dining search allowlist. Never demonstrate a real member's details without permission.") and app.js:123 ("Bilt asks for broad account-management permission."). README:23 lists "real membership and sign-in" in a review queue, which suggests it was never finished. The repo has one commit.

## 9. Tests
test.mjs has **no sign-in coverage**: it does not import server.mjs, and nothing tests authorize, callback, state, PKCE or MCP. The only related lines are :11 (the secret string is absent from the HTML) and :60, a `/token` fetch stub used for the **checkout** client-credentials test.

## 10. Security observations for a re-implementation
- The access token never reaches the browser or the logs. The browser holds only an opaque HttpOnly SameSite=Strict key. The only log output is the dining tool names on a mismatch (server.mjs:28).
- State is single-use with a 5-minute TTL. However, `pending` and `member` are single globals, so the app handles one user and one in-flight sign-in at a time: a second login overwrites the first.
- The cookie checks use substring `includes()`, not an exact cookie parse (server.mjs:52, :60).
- The redirect URI is fixed in code and the Host header is pinned. Upstream fetches use `redirect:'error'` (no redirect following).
- There is no refresh and no revocation. `/api/logout` only drops the in-memory token (server.mjs:44), and the token stays valid at Bilt until it expires.
- The scope is broad: the app's own UI calls it account-management permission (app.js:123).
- Porting gap: the in-memory `pending`/`member` model does not carry over to stateless Netlify Functions, and our `beginSignIn` returns only a URL. The later leg must decide where the verifier, state and token live.

## 11. Verdict
- As written, the flow runs **only from a loopback callback**, `http://127.0.0.1:45454/callback`, with the server on that exact host and port. It does not run from the deployed Netlify origin, and the reference app never tried that.
- A re-implementation needs, at run time: the client id `hackathon-connector`; the realm base `https://www.bilt.com/realms/BILT/protocol/openid-connect/`; the scope `member:account:manage`; a redirect URI the Bilt client accepts; somewhere to keep the PKCE verifier and state across the round trip; a real Bilt member account; and, for any member data, the real MCP tool names and schemas at `https://mcp.bilt.com/mcp`.
- **Could not be confirmed by reading:**
  - whether the `hackathon-connector` client accepts any redirect URI other than `http://127.0.0.1:45454/callback` (our `http://localhost:5273`, or an https Netlify origin);
  - whether a staging realm or staging member accounts exist for this client (this flow is production `www.bilt.com`);
  - the real token lifetime;
  - the actual MCP tool names and schemas;
  - whether any endpoint returns a member name, tier or points;
  - whether the flow has ever succeeded end to end.
