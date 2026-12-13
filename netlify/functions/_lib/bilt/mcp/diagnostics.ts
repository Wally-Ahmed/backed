// Optional diagnostics for the first real sign-in (env BILT_MCP_DEBUG=1).
// The file holds NAMES, TYPES and fixed codes only: no values, no tokens, no
// ids. It goes into the data directory, which is git-ignored.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { McpEnv } from './constants';
import type { PickFailure, PickRule, ToolInfo, ToolVerdict } from './select';

export const DIAGNOSTICS_FILE = 'mcp-diagnostics.json';

export interface Diagnostics {
  /** The fixed reason the sign-in failed with, or null when it succeeded. */
  failure: string | null;
  /** Fixed code per step: a = MCP tool, b = token claim, c = get_offers. */
  steps: { a: string; b: string; c: string };
  /** Which step produced the shown field: 'mcp_tool' | 'token_claim' | 'offers' | 'none'. */
  source: string;
  protocolVersion: string | null;
  /** `tools/list` + `tools/call` requests sent (budget 4). */
  callsUsed: number;
  toolsListed: number;
  moreToolsNotListed: boolean;
  tools: {
    name: string;
    description: string;
    properties: string[];
    required: string[] | null;
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    /** Why this tool was or was not eligible for the automatic pick. */
    verdict: ToolVerdict | 'unknown';
  }[];
  chosen: { tool: string; rule: PickRule } | null;
  notChosen: PickFailure | null;
  /** Key names and value types of the chosen tool's result, to depth 3. */
  resultShape: unknown;
  /** The same for the result's `structuredContent` on its own ('none' when absent). */
  resultStructuredShape: unknown;
  /** The same for JSON found inside the result's first text item. */
  resultTextJsonShape: unknown;
  offersResultShape: unknown;
  offersStructuredShape: unknown;
  offersTextJsonShape: unknown;
  /** Field NAMES of the token response. */
  tokenResponseFields: string[];
  /** Claim NAMES of each token that is a JWT; null when it is not one. */
  jwtClaims: { idToken: string[] | null; accessToken: string[] | null };
}

export function emptyDiagnostics(): Diagnostics {
  return {
    failure: null,
    steps: { a: 'not_run', b: 'not_run', c: 'not_run' },
    source: 'none',
    protocolVersion: null,
    callsUsed: 0,
    toolsListed: 0,
    moreToolsNotListed: false,
    tools: [],
    chosen: null,
    notChosen: null,
    resultShape: null,
    resultStructuredShape: null,
    resultTextJsonShape: null,
    offersResultShape: null,
    offersStructuredShape: null,
    offersTextJsonShape: null,
    tokenResponseFields: [],
    jwtClaims: { idToken: null, accessToken: null },
  };
}

export function toolRows(tools: ToolInfo[], verdicts: Record<string, ToolVerdict>): Diagnostics['tools'] {
  return tools.map((tool) => ({ ...tool, verdict: verdicts[tool.name] ?? 'unknown' }));
}

export function diagnosticsEnabled(env: McpEnv): boolean {
  return (env.BILT_MCP_DEBUG ?? '').trim() === '1';
}

export function diagnosticsPath(env: McpEnv): string {
  const dir = typeof env.BACKED_DATA_DIR === 'string' && env.BACKED_DATA_DIR.trim().length > 0 ? env.BACKED_DATA_DIR.trim() : path.join(process.cwd(), '.data');
  return path.join(path.resolve(dir), DIAGNOSTICS_FILE);
}

/** Writes the file when BILT_MCP_DEBUG=1 and prints one line saying so. Never throws. */
export async function writeDiagnostics(env: McpEnv, diagnostics: Diagnostics): Promise<string | null> {
  if (!diagnosticsEnabled(env)) return null;
  const file = diagnosticsPath(env);
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `${JSON.stringify({ writtenAt: new Date().toISOString(), ...diagnostics }, null, 2)}\n`, 'utf8');
    console.log(`[backed] Bilt Member MCP diagnostics written to ${file} (names and types only, no values)`);
    return file;
  } catch {
    console.error('[backed] Bilt Member MCP diagnostics could not be written');
    return null;
  }
}
