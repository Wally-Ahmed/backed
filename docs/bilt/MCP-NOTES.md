# Bilt Member MCP: public research notes (2026-12-13)

Sources: only public, unauthenticated pages and two unauthenticated probes. No sign-in, authorize, token, userinfo or tool call was made.
"Guide" means Bilt's hackathon guide (values given to us in the brief). Anything not stated by a source is marked **inferred**.

## 1. Tools (source: https://mcp.bilt.com/docs)

The docs page was read in full. It is static HTML with no scripts. It is **not** a per-tool reference: it gives no input schemas, arguments or response field names. Searches for a public tool list found nothing for this server; results named "Bilt MCP" are a different product (bilt.me, an app builder) and were ignored.

**Tool names that are public (7):**

| Tool | Docs description | Effect |
|---|---|---|
| `make_reservation` | Books a restaurant reservation | WRITE |
| `cancel_dining_reservation` | Cancels a restaurant reservation | WRITE |
| `book_fitness_class` | Books a fitness class with points or a fitness credit (spends points) | WRITE |
| `cancel_fitness_classes_booking` | Cancels a fitness class booking | WRITE |
| `freeze_bilt_card` | Locks a Bilt Card | WRITE |
| `unfreeze_bilt_card` | Unlocks a Bilt Card | WRITE |
| `get_offers` | Cardholder benefits and Rent Day offers and links, "or by section" | read |

Docs: "Six tools take action. Every other tool only reads data." and "These take effect as soon as they are called".
Docs: "Rent payments, autopay changes and point transfers are not available".

**Read areas described, tool names NOT published** (docs "What you can do"):
- Points and Bilt Cash: "Points balance and status tier, earning history, Bilt Cash, travel and rent credits, transfer partners and current transfer bonuses, linked loyalty programs, status matches, referrals."
- Bilt Card: balance, due date, transactions, statements, spend summaries, scheduled payments, sign-up bonus progress, card delivery tracking (plus lock/unlock = write).
- Rent and mortgage (read only); Dining search/availability (booking = write); Fitness classes/credits (booking = write); Travel (read only); Offers and perks ("Individual offer tools remain available").

**NEVER call (hard deny list in our app):** the six WRITE tools above. In addition, treat any tool not explicitly allow-listed as denied. Rule of thumb (**inferred**): deny any name containing make_, book_, cancel_, freeze, unfreeze, or any verb other than get/list/search.

## 2. One display field: how to pick the tool

No public source names the points-balance or tier tool, its arguments or its response path. Do not hard-code a guessed name.

**Recommended (runtime procedure, inferred):**
1. After sign-in, call `tools/list` (protocol metadata, not a tool call; it does not change the account).
2. Select ONE tool whose name/description mentions points balance or status tier and whose `inputSchema.required` is empty (or absent).
3. Allow-list that single name; show `isError`/`success:false` as "unavailable"; read the balance from the result's `structuredContent` if present, otherwise parse `content[0].text` (MCP spec: https://modelcontextprotocol.io/specification/2025-06-18/server/tools).
4. Log the chosen name and the response shape once in dev, then pin the name and path in code.

**Second choice (unverified):** first name from the ID token / userinfo. The authorization server lists `openid` and `profile` scopes, a userinfo endpoint and the claims `given_name`, `name` (https://www.bilt.com/realms/BILT/.well-known/openid-configuration). But the resource metadata and docs say `member:account:manage` is "the only scope", so whether client `hackathon-connector` may also request `openid profile` is unknown. Asking for extra scopes could make the authorize request fail; try it only as a separate experiment.

## 3. OAuth metadata

Protected resource metadata (same JSON at both URLs):
https://mcp.bilt.com/.well-known/oauth-protected-resource (the guide's URL) and https://mcp.bilt.com/.well-known/oauth-protected-resource/mcp (the URL in the docs and in `WWW-Authenticate`).
- `resource`: `https://mcp.bilt.com/mcp`
- `authorization_servers`: `["https://www.bilt.com/realms/BILT"]`
- `scopes_supported`: `["member:account:manage"]`
- `bearer_methods_supported`: `["header"]`
- `authorization_endpoint`: https://www.bilt.com/realms/BILT/protocol/openid-connect/auth
- `token_endpoint`: https://www.bilt.com/realms/BILT/protocol/openid-connect/token
- `token_endpoint_auth_methods_supported`: `["none"]`; `code_challenge_methods_supported`: `["S256"]`

Authorization server (https://www.bilt.com/realms/BILT/.well-known/openid-configuration and .../.well-known/oauth-authorization-server; Keycloak realm, **inferred** from the URL shape):
- `issuer`: https://www.bilt.com/realms/BILT; same auth and token endpoints as above
- `code_challenge_methods_supported`: `plain`, `S256`
- `grant_types_supported` include `authorization_code`, `refresh_token` (plus many others)
- `response_types_supported` include `code`; `authorization_response_iss_parameter_supported`: true (validate `iss` on the callback)
- `scopes_supported`: openid, roles, service_account, gateway-backend-aud, address, email, acr, basic, profile, microprofile-jwt, phone, organization, web-origins, bilt-member, kc-admin-api, offline_access
- userinfo, revocation (`/protocol/openid-connect/revoke`), introspection, PAR and dynamic registration endpoints exist; PAR is not required.

**Discrepancies to handle:**
- `member:account:manage` is required by the resource but is NOT in either authorization-server metadata document (likely a non-advertised client scope, **inferred**).
- PKCE: the AS allows `plain` and `S256`; the resource and guide require `S256`. Use S256 only.
- Token auth method: the AS lists no `none`; the resource metadata does. Send `client_id` in the token body, no secret (public client, per docs and guide).

**Authorize request:** `response_type=code`, `client_id=hackathon-connector`, `redirect_uri=http://localhost:45454/callback` (exact), `scope=member:account:manage`, `resource=https://mcp.bilt.com/mcp` (RFC 8707; docs list it as "Resource / audience"), `code_challenge=<S256>`, `code_challenge_method=S256`, `state=<random>`. Send the same `resource` on the token request (**inferred** per MCP auth spec, https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization).

## 4. Transport and probes

Docs: "Transport Streamable HTTP (MCP)"; "Authentication OAuth 2.1 authorization code with PKCE". The docs name no MCP protocol version.

Probe 1, `POST https://mcp.bilt.com/mcp` with an `initialize` body, no token:
`HTTP/2 401`, empty body, header verbatim:
`www-authenticate: Bearer resource_metadata="https://mcp.bilt.com/.well-known/oauth-protected-resource/mcp"`
Probe 2, `GET https://mcp.bilt.com/mcp`: `HTTP/2 405`, `allow: POST, DELETE`, body "Method Not Allowed".
**Inferred:** no server-push GET stream; DELETE suggests session termination via `Mcp-Session-Id`.

**Minimal client sequence** (from the MCP spec, https://modelcontextprotocol.io/specification/2025-06-18/basic/transports, not from Bilt):
1. `POST /mcp` headers `Authorization: Bearer <at>`, `Content-Type: application/json`, `Accept: application/json, text/event-stream`; body `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"<app>","version":"1"}}}`. Keep the `Mcp-Session-Id` response header if present, and use the `protocolVersion` the server returns.
2. `POST /mcp` `{"jsonrpc":"2.0","method":"notifications/initialized"}` (no id; expect 202), plus `Mcp-Session-Id` and `MCP-Protocol-Version: <negotiated>` headers on this and every later request.
3. Optional `POST /mcp` `{"jsonrpc":"2.0","id":2,"method":"tools/list"}`.
4. `POST /mcp` `{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"<allow-listed tool>","arguments":{}}}`.
5. Optional `DELETE /mcp` with `Mcp-Session-Id` to end the session.

Parsing: if `Content-Type: application/json`, the body is the JSON-RPC response. If `text/event-stream`, read `data:` lines (join multi-line data per event), JSON-parse each, and take the message whose `id` matches the request; ignore other messages. A 404 with a session id means the session expired: re-initialize. A 401 means refresh or sign in again.

## 5. Limits, errors, consent, data use

- Rate: "Each member can make 60 tool calls per minute. Over the limit, wait the returned retry_after_seconds before retrying." (docs; guide agrees).
- Tokens: the docs say "Access tokens are short-lived"; the guide says 15 min access and refresh up to 5 days. Revoking in Bilt stops new tokens being issued (docs).
- Errors (docs): 401 for an expired or missing token. Tool errors come back as a result with `isError: true` and a code like `[RATE_LIMITED]`. A declined request returns `success: false` plus `error_code`, "so check the result body, not just the error flag". `[ACCESS_NOT_ENABLED]` means "not yet enabled for this account or assistant; reconnecting will not help". The app must show a graceful message for it.
- Access: "Bilt MCP is available only in assistants Bilt has approved as partners. You need a Bilt member account." (docs). Card features need a Bilt Card; rent features need a linked home.
- Consent: the user signs in with a phone number and one-time code (skipped if already signed in), then approves a Bilt consent screen (docs). The docs do not quote the consent text.
- Identity: "no tool accepts a member ID"; identity comes from the access token. "Every tool call is logged with the member, tool, client and outcome." (docs)
- Data-use terms are not stated on the page. It links to https://legal.biltrewards.com/policies, https://www.bilt.com/terms and https://www.bilt.com/terms/bilt-platform-terms-of-use (not reviewed here).

## 6. Gaps (for Bilt's "what is missing" credit)

1. No public per-tool reference: the guide says "Full tool reference: mcp.bilt.com/docs", but that page lists only 7 of the tool names, with no input schemas or output fields. Builders must sign in with a real production account just to see `tools/list`.
2. One all-or-nothing scope, `member:account:manage`. There is no read-only scope (e.g. points:read), so a display-only app must hold a token that can book, cancel and freeze a card.
3. The authorization-server metadata does not advertise the scope the resource requires; no documented `openid`/`profile` support for the connector client.
4. No documented identity/profile tool and no stable member or app-scoped id for the app to key its own data on.
5. No point transfer, donation or gifting between members, and no rent payments or autopay changes (docs: "not available").
6. No sandbox or test member: the server runs only against production accounts (guide).
7. No documented MCP protocol version, and no structured output schemas (`outputSchema`) are published.
8. No webhooks or change notifications (e.g. points posted); the GET stream is refused (405), so apps can only poll (**inferred**).
