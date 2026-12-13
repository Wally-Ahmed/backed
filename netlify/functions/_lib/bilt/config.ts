// Which adapter the environment asks for, and what is wrong with the staging
// configuration. Reports variable NAMES and reasons only, never values.
export type BiltEnv = Record<string, string | undefined>;

/** Every one of these must be set (with BILT_MODE=staging) for the staging adapter. */
export const STAGING_REQUIRED_VARS = [
  'BILT_TOKEN_URL',
  'BILT_API_BASE_URL',
  'BILT_CHECKOUT_HOST',
  'BILT_CLIENT_ID',
  'BILT_CLIENT_SECRET',
] as const;

const URL_VARS = ['BILT_TOKEN_URL', 'BILT_API_BASE_URL', 'BILT_CHECKOUT_HOST'] as const;

// The ONLY hosts that turn staging on: the staging hosts the Checkout spec
// prints (checkout-sdk.yml:159 and :344 token endpoint, :122 and :345 partner
// gateway, :346 and :952 checkout page; docs/bilt/SPEC-NOTES.md section A).
// The screen says "no real charge" in staging mode, so that must never be
// shown for any other host: anything else falls back to the demo stub.
const STAGING_HOSTS: Record<(typeof URL_VARS)[number], string> = {
  BILT_TOKEN_URL: 'staging.biltrewards.com',
  BILT_API_BASE_URL: 'staging.partnerapi.biltrewards.com',
  BILT_CHECKOUT_HOST: 'staging.biltrewards.com',
};

// The production hosts the Checkout spec names (checkout-sdk.yml:123 and
// :509-510 partner gateway; :160 and :346 token endpoint and checkout page;
// :930-931 consumer gateway). The allowlist above already refuses them; this
// set only gives them their own reason, 'production_host'.
const PRODUCTION_HOSTS = new Set(['partnerapi.biltrewards.com', 'www.bilt.com', 'api.biltrewards.com']);

export type BiltConfigProblem = { name: string; problem: 'missing' | 'not_https_url' | 'production_host' | 'not_staging_host' };

export function isSet(value: string | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function wantsStaging(env: BiltEnv = process.env): boolean {
  return (env.BILT_MODE ?? '').trim() === 'staging';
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
    if (!isSet(value)) continue;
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
  return out;
}

/**
 * The NAMES of the staging variables that are missing or unusable while
 * BILT_MODE=staging (the stub is used until this is empty). Never values.
 */
export function biltConfigProblems(env: BiltEnv = process.env): string[] {
  return [...new Set(biltConfigDetails(env).map((p) => p.name))];
}
