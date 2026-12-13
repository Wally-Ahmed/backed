// Member sign-in, separate from the checkout adapter.
//
// `getSignInProvider` returns the live Bilt Member MCP sign-in ONLY when
// BILT_MEMBER_SIGNIN=mcp AND the request is on one of the two redirect origins
// the hackathon guide allows. In every other case it returns the labeled demo
// stub, unchanged.
//
// Least privilege, because this runs against production with a real account
// and the only scope there is can also book, cancel and freeze a card:
// - it reads ONE field and calls at most one member tool (plus `get_offers`
//   as a fallback), never a tool on the hard deny (select.ts);
// - the access token exists only in local variables of `completeSignIn` and is
//   gone when it returns: never stored, never logged, never sent to the browser;
// - there is no refresh flow. Signing in again is the refresh.
import type { Member } from '../../../../../shared/types';
import { stubBeginSignIn, stubCompleteSignIn } from '../stub';
import { parseSignInState } from '../util';
import { McpError, openMcpSession, type McpSession } from './client';
import { liveSignInEnabled, MCP_ISSUER, MCP_REDIRECT_PATH, type McpEnv } from './constants';
import { emptyDiagnostics, toolRows, writeDiagnostics, type Diagnostics } from './diagnostics';
import { describeResult, extractDisplay, givenNameFromJwt, jwtClaimNames, LABELS, offersCount, SIGNED_IN_VALUE, toolResultError } from './extract';
import { buildAuthorizeUrl, exchangeCode, reasonForAuthorizeError, SignInError, signInReasonOf, type TokenSet } from './oauth';
import { rememberVerifier, takeVerifier } from './pkce';
import { chooseTool, OFFERS_TOOL, offersToolUsable, parseTools, type Choice, type ToolInfo } from './select';

export type SignInKind = 'stub' | 'live';

export interface SignInProvider {
  readonly kind: SignInKind;
  beginSignIn(ctx: { origin: string; state: string }): Promise<{ url: string }>;
  completeSignIn(ctx: { origin: string; query: URLSearchParams }): Promise<{ member: Member; serverOnly?: Record<string, unknown> }>;
}

/** The id every live member gets. Bilt publishes no member id ("no tool accepts a member ID"), so none is kept. */
export const LIVE_MEMBER_ID = 'bilt-member';
/** Our key under `state.auth.serverOnly`: fixed codes about the last live sign-in, no values. */
export const SERVER_ONLY_KEY = 'memberSignIn';

const stubProvider: SignInProvider = { kind: 'stub', beginSignIn: stubBeginSignIn, completeSignIn: stubCompleteSignIn };

export function getSignInProvider(env: McpEnv = process.env, origin: string): SignInProvider {
  return liveSignInEnabled(env, origin) ? liveProvider(env) : stubProvider;
}

interface FieldOutcome {
  fieldLabel: string;
  fieldValue: string;
  diagnostics: Diagnostics;
}

function codeOf(err: unknown): string {
  return err instanceof McpError ? `mcp_${err.code}` : 'error';
}

/**
 * Reads one member field, stopping at the first step that works:
 *   a. one member tool over MCP,
 *   b. `given_name` from the token response, with no further call,
 *   c. the number of offers from `get_offers`,
 *   d. nothing: the sign-in still counts.
 * Never throws. `tokens` is only passed on to the MCP client and the claim reader.
 */
async function readMemberField(env: McpEnv, tokens: TokenSet): Promise<FieldOutcome> {
  const d = emptyDiagnostics();
  d.tokenResponseFields = tokens.fieldNames;
  d.jwtClaims = { idToken: jwtClaimNames(tokens.idToken), accessToken: jwtClaimNames(tokens.accessToken) };
  let field: { label: string; value: string } | null = null;
  let session: McpSession | null = null;
  let tools: ToolInfo[] | null = null;
  let calledOffers = false;

  try {
    // ---- a. one member tool
    try {
      session = await openMcpSession(tokens.accessToken);
      d.protocolVersion = session.protocolVersion;
      const configured = env.BILT_MCP_MEMBER_TOOL;
      const first = await session.listTools();
      tools = parseTools(first.tools);
      let choice: Choice = chooseTool(tools, configured);
      let more = first.nextCursor;
      // One more page, once, only when the first page had nothing to call.
      if (!choice.tool && more !== null && choice.failure !== 'configured_denied') {
        const second = await session.listTools(more);
        tools = [...tools, ...parseTools(second.tools)];
        choice = chooseTool(tools, configured);
        more = second.nextCursor;
      }
      d.toolsListed = tools.length;
      d.moreToolsNotListed = more !== null;
      d.tools = toolRows(tools, choice.verdicts);
      d.notChosen = choice.failure;
      if (!choice.tool || !choice.rule) {
        d.steps.a = choice.failure ?? 'no_candidate';
      } else {
        d.chosen = { tool: choice.tool.name, rule: choice.rule };
        calledOffers = choice.tool.name === OFFERS_TOOL;
        const result = await session.callTool(choice.tool.name);
        const shape = describeResult(result);
        d.resultShape = shape.result;
        d.resultStructuredShape = shape.structured;
        d.resultTextJsonShape = shape.textJson;
        const failed = toolResultError(result);
        if (failed) {
          d.steps.a = failed;
        } else {
          const display = extractDisplay(result, choice.tool.name);
          if (display) {
            field = { label: display.label, value: display.value };
            d.steps.a = 'ok';
            d.source = 'mcp_tool';
          } else if (calledOffers) {
            const count = offersCount(result);
            if (count !== null) {
              field = { label: LABELS.offers, value: String(count) };
              d.steps.a = 'ok';
              d.source = 'offers';
            } else {
              d.steps.a = 'no_field_found';
            }
          } else {
            d.steps.a = 'no_field_found';
          }
        }
      }
    } catch (err) {
      d.steps.a = codeOf(err);
      if (tools && d.tools.length === 0) {
        // The list arrived but a later request failed: still record what was listed.
        d.toolsListed = tools.length;
        d.tools = toolRows(tools, chooseTool(tools, env.BILT_MCP_MEMBER_TOOL).verdicts);
      }
    }

    // ---- b. a first name from the token response; no further call
    if (!field) {
      const name = givenNameFromJwt(tokens.idToken) ?? givenNameFromJwt(tokens.accessToken);
      if (name) {
        field = { label: LABELS.firstName, value: name };
        d.steps.b = 'ok';
        d.source = 'token_claim';
      } else {
        d.steps.b = d.jwtClaims.idToken || d.jwtClaims.accessToken ? 'no_given_name' : 'no_jwt';
      }
    } else {
      d.steps.b = 'not_needed';
    }

    // ---- c. how many offers
    if (field) {
      d.steps.c = 'not_needed';
    } else if (!session || !tools) {
      d.steps.c = 'mcp_unavailable';
    } else if (calledOffers) {
      d.steps.c = 'already_called';
    } else {
      const usable = offersToolUsable(tools);
      if (usable !== 'ok') {
        d.steps.c = usable;
      } else {
        try {
          const result = await session.callTool(OFFERS_TOOL);
          const shape = describeResult(result);
          d.offersResultShape = shape.result;
          d.offersStructuredShape = shape.structured;
          d.offersTextJsonShape = shape.textJson;
          const failed = toolResultError(result);
          const count = failed ? null : offersCount(result);
          if (failed) {
            d.steps.c = failed;
          } else if (count === null) {
            d.steps.c = 'no_count';
          } else {
            field = { label: LABELS.offers, value: String(count) };
            d.steps.c = 'ok';
            d.source = 'offers';
          }
        } catch (err) {
          d.steps.c = codeOf(err);
        }
      }
    }
  } finally {
    if (session) {
      d.callsUsed = session.callsUsed();
      await session.close();
    }
  }

  // ---- d. signed in, nothing to show
  return { fieldLabel: field?.label ?? LABELS.none, fieldValue: field?.value ?? SIGNED_IN_VALUE, diagnostics: d };
}

/** The live callback. The tokens live in this function's local variables and nowhere else. */
async function completeLive(env: McpEnv, ctx: { origin: string; query: URLSearchParams }): Promise<{ member: Member; serverOnly: Record<string, unknown> }> {
  const parsed = parseSignInState(ctx.query.get('state'));
  if (!parsed) throw new SignInError('invalid_request');
  // Single use: the verifier is taken before any check, so every outcome burns it.
  const pending = takeVerifier(parsed.nonce);

  const error = ctx.query.get('error');
  if (error !== null) throw new SignInError(reasonForAuthorizeError(error));
  // RFC 9207: when the server names its issuer, it must be the guide's realm.
  const iss = ctx.query.get('iss');
  if (iss !== null && iss !== MCP_ISSUER) throw new SignInError('issuer_mismatch');
  // No verifier (expired, used, server restarted, or a callback that did not
  // start here): stop before any request leaves this machine.
  if (!pending || pending.redirectUri !== `${ctx.origin}${MCP_REDIRECT_PATH}`) throw new SignInError('signin_expired');
  const code = ctx.query.get('code');
  // eslint-disable-next-line no-control-regex
  if (code === null || code.length === 0 || code.length > 4096 || /[\u0000-\u001f\u007f]/.test(code)) {
    throw new SignInError('invalid_request');
  }

  const tokens = await exchangeCode(env, { code, redirectUri: pending.redirectUri, verifier: pending.verifier });
  const outcome = await readMemberField(env, tokens);
  const d = outcome.diagnostics;
  console.log(`[backed] Bilt sign-in (live): field source=${d.source}; steps a=${d.steps.a} b=${d.steps.b} c=${d.steps.c}`);
  await writeDiagnostics(env, d);

  // No `pointsBalance`: this demo's ledger is simulated and must never look
  // like it spends the member's real points.
  const member: Member = { id: LIVE_MEMBER_ID, mode: 'live', fieldLabel: outcome.fieldLabel, fieldValue: outcome.fieldValue };
  return { member, serverOnly: { [SERVER_ONLY_KEY]: { provider: 'mcp', source: d.source, steps: { ...d.steps } } } };
}

function liveProvider(env: McpEnv): SignInProvider {
  return {
    kind: 'live',

    async beginSignIn(ctx) {
      const parsed = parseSignInState(ctx.state);
      if (!parsed || !liveSignInEnabled(env, ctx.origin)) throw new SignInError('invalid_request');
      const redirectUri = `${ctx.origin}${MCP_REDIRECT_PATH}`;
      const { challenge } = rememberVerifier(parsed.nonce, redirectUri);
      // `state` is the nonce alone: the demo session id must never appear in Bilt's authorize URL.
      return { url: buildAuthorizeUrl(env, { redirectUri, state: parsed.nonce, challenge }) };
    },

    async completeSignIn(ctx) {
      try {
        return await completeLive(env, ctx);
      } catch (err) {
        // A failed sign-in is the one the diagnostics are most needed for.
        const reason = signInReasonOf(err) ?? 'error';
        console.error(`[backed] Bilt sign-in (live) failed: reason=${reason}`);
        await writeDiagnostics(env, { ...emptyDiagnostics(), failure: reason });
        throw err;
      }
    },
  };
}
