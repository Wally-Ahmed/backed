Bilt Hackathon Track Guide
 Dec 11, 2026 · ​Miles Love

Build a working slice of a Bilt product that doesn't exist yet, using the live Bilt Member
MCP and Bilt Checkout.


The track
Pick a current Bilt line (rent, dining, travel, the card) or one we're growing into (mortgage,
condo/HOA, student housing), and show us what Bilt could become. The MCP runs in
production and Checkout runs in staging. Both are early, so expect rough edges.

    Bilt Member MCP lets AI agents and apps work with a member's Bilt account. You
    sign in with your own Bilt login.
    Bilt Checkout lets you build a custom checkout flow: load a cart and check out with
    items. It is pinned to one merchant and runs in guest mode only.

We judge on three things:

 1. How clearly the idea ties to a real Bilt member problem.
 2. How much of it works end to end.
 3. Whether we'd want to build it for real.

Bonus points for telling us what's missing from the MCP or Checkout today that would
unlock your idea.


Bilt MCP setup
Everything runs against production with your real Bilt account. Full tool reference:
mcp.bilt.com/docs.

Claude Code (fastest):

 claude mcp add --transport http --client-id hackathon-connector --callback-
 port 45454 bilt https://mcp.bilt.com/mcp


Then run /mcp in Claude Code, select bilt , and sign in with your Bilt account in the
browser.




                                                                                                 1/3
Other MCP clients or custom apps (Cursor, Claude Desktop, your own app): connect to
the endpoint below. Auth metadata is at https://mcp.bilt.com/.well-known/oauth-
protected-resource .


 Setting                        Value

 MCP endpoint                   https://mcp.bilt.com/mcp

 Client ID                      hackathon-connector (public client, no secret)

 Authorization endpoint         https://www.bilt.com/realms/BILT/protocol/o
                                penid-connect/auth

 Token endpoint                 https://www.bilt.com/realms/BILT/protocol/o
                                penid-connect/token

 Redirect URIs (exact match)    http://localhost:45454/callback or
                                http://127.0.0.1:45454/callback

 PKCE                           Required ( S256 )

 Consent                        Required on sign-in




Bilt Checkout setup
Start with the Checkout SDK quick start guide. Checkout is hardcoded to one merchant
and supports guest checkout only.

Use these staging credentials. Staging does not move money.


 Setting          Value

 Client ID        <REDACTED:client_id>

 Client secret    <REDACTED:client_secret>
                  <REDACTED:token>


Keep the client secret on your server side. Never put it in front-end code, a public repo, or
a screenshot.




                                                                                            2/3
Rules of the road
   You're using your own production Bilt account and real data. Don't share accounts or
   credentials, and don't commit or screenshot tokens.
   MCP access tokens expire after 15 minutes. Refresh tokens last up to 5 days, or re-run
   sign-in.
   MCP calls are rate-limited to 60 tool calls per minute per member, so avoid tight
   polling loops.
   Hackathon MCP client access is revoked the Monday after the event.


Idea starters
These are prompts, not a checklist.

   Agentic shopping: an assistant turns a plain-language request ("stock my new
   apartment's kitchen under $300") into a cart and hands off to Checkout.
   Move-in concierge: a student or new renter says where they're moving, and an agent
   builds and checks out a move-in bundle.
   HOA/condo marketplace: residents order building services or amenities through a
   conversational checkout.
   Dining and experiences: an agent plans a night out around Bilt neighborhood
   partners and completes the purchase.
   Homeownership helper: a first-time buyer asks what they need after closing and gets
   a curated, purchasable starter list.




                                                                                          3/3
