// Which adapter the environment asks for, and what is wrong with the staging
// configuration. Reports variable NAMES and reasons only, never values.
//
// No imports here on purpose: scripts/check-env.mjs loads this file from plain Node.
export type BiltEnv = Record<string, string | undefined>;

/**
 * Every one of these must be set (with BILT_MODE=staging) for the staging
 * adapter. The three URLs are not in this list: unset, they default to the
 * public staging URLs the Checkout spec prints (STAGING_URL_DEFAULTS).
 */
export const STAGING_REQUIRED_VARS = ['BILT_CLIENT_ID', 'BILT_CLIENT_SECRET'] as const;

const URL_VARS = ['BILT_TOKEN_URL', 'BILT_API_BASE_URL', 'BILT_CHECKOUT_HOST'] as const;
export type BiltUrlVar = (typeof URL_VARS)[number];

/**
 * The three public staging URLs, exactly as the Checkout spec prints them
 * (checkout-sdk.yml:159 token endpoint, :122 and :345 partner gateway, :346
 * hosted checkout page; docs/bilt/SPEC-NOTES.md section A). Used when the
 * matching variable is unset or blank. They are not secrets.
 */
export const STAGING_URL_DEFAULTS: Record<BiltUrlVar, string> = {
  BILT_TOKEN_URL: 'https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token',
  BILT_API_BASE_URL: 'https://staging.partnerapi.biltrewards.com',
  BILT_CHECKOUT_HOST: 'https://staging.biltrewards.com',
};

/**
 * Optional. A customer id Bilt already knows, sent as `integratorCustomerId`
 * instead of our own per-session guest id (for the case where Bilt answers
 * `404 CUSTOMER_NOT_FOUND` to an unknown one). 1-64 characters of
 * [A-Za-z0-9_.:~-] (checkout-sdk.yml:2716-2720).
 */
export const CUSTOMER_ID_VAR = 'BILT_INTEGRATOR_CUSTOMER_ID';
const CUSTOMER_ID_RE = /^[A-Za-z0-9_.:~-]{1,64}$/;

/** True for a value usable as Bilt's `integratorCustomerId` (checkout-sdk.yml:2716-2720). */
export function isCustomerId(value: unknown): value is string {
  return typeof value === 'string' && CUSTOMER_ID_RE.test(value);
}

// The ONLY hosts that turn staging on: the staging hosts the Checkout spec
// prints (checkout-sdk.yml:159 and :344 token endpoint, :122 and :345 partner
// gateway, :346 and :952 checkout page; docs/bilt/SPEC-NOTES.md section A).
// The screen says "no real charge" in staging mode, so that must never be
// shown for any other host: anything else falls back to the demo stub.
const STAGING_HOSTS: Record<BiltUrlVar, string> = {
  BILT_TOKEN_URL: 'staging.biltrewards.com',
  BILT_API_BASE_URL: 'staging.partnerapi.biltrewards.com',
  BILT_CHECKOUT_HOST: 'staging.biltrewards.com',
};

// The production hosts the Checkout spec names (checkout-sdk.yml:123 and
// :509-510 partner gateway; :160 and :346 token endpoint and checkout page;
// :930-931 consumer gateway). The allowlist above already refuses them; this
// set only gives them their own reason, 'production_host'.
const PRODUCTION_HOSTS = new Set(['partnerapi.biltrewards.com', 'www.bilt.com', 'api.biltrewards.com']);

export type BiltConfigProblem = {
  name: string;
  problem: 'missing' | 'not_https_url' | 'production_host' | 'not_staging_host' | 'invalid_customer_id';
};

export function isSet(value: string | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function wantsStaging(env: BiltEnv = process.env): boolean {
  return (env.BILT_MODE ?? '').trim() === 'staging';
}

/** The URL to use for `name`: the variable when set, otherwise the spec's public staging URL. */
export function stagingUrl(env: BiltEnv, name: BiltUrlVar): string {
  const value = env[name];
  return isSet(value) ? value.trim() : STAGING_URL_DEFAULTS[name];
}

/** The configured known-customer override, trimmed, or null when unset or blank. */
export function configuredCustomerId(env: BiltEnv): string | null {
  const value = env[CUSTOMER_ID_VAR];
  return isSet(value) ? value.trim() : null;
}

/** Names and reasons, never values. Empty when BILT_MODE is not 'staging'. */
export function biltConfigDetails(env: BiltEnv = process.env): BiltConfigProblem[] {
  if (!wantsStaging(env)) return [];
  const out: BiltConfigProblem[] = [];
  for (const name of STAGING_REQUIRED_VARS) {
    if (!isSet(env[name])) out.push({ name, problem: 'missing' });
  }
  for (const name of URL_VARS) {
    const value = env[name];
    if (!isSet(value)) continue; // unset: the spec's staging URL is used (STAGING_URL_DEFAULTS)
    let parsed: URL | null = null;
    try {
      parsed = new URL(value.trim());
    } catch {
      parsed = null;
    }
    if (!parsed || parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
      out.push({ name, problem: 'not_https_url' });
      continue;
    }
    // Exact match on the lowercased host. A trailing dot, another port, a
    // look-alike or the other variable's host is not the host the spec prints.
    const host = parsed.hostname.toLowerCase();
    if (PRODUCTION_HOSTS.has(host)) {
      out.push({ name, problem: 'production_host' });
    } else if (host.endsWith('.') || parsed.port !== '' || host !== STAGING_HOSTS[name]) {
      out.push({ name, problem: 'not_staging_host' });
    }
  }
  // Set but unusable is a configuration problem, never a silent fall back to a guest id.
  const customerId = configuredCustomerId(env);
  if (customerId !== null && !isCustomerId(customerId)) out.push({ name: CUSTOMER_ID_VAR, problem: 'invalid_customer_id' });
  return out;
}

/**
 * The NAMES of the staging variables that are missing or unusable while
 * BILT_MODE=staging (the stub is used until this is empty). Never values.
 */
export function biltConfigProblems(env: BiltEnv = process.env): string[] {
  return [...new Set(biltConfigDetails(env).map((p) => p.name))];
}
