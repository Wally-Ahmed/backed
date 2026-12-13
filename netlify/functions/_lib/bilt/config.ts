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

// The production hosts the Checkout spec names (checkout-sdk.yml:123 and
// :509-510 partner gateway; :160 and :346 token endpoint and checkout page).
// This build is staging only ("no real charge" is printed on screen), so a
// production host is refused rather than called.
// Also refused: the production consumer gateway (:930-931), which our backend
// never calls anyway (:935-936).
const PRODUCTION_HOSTS = new Set(['partnerapi.biltrewards.com', 'www.bilt.com', 'api.biltrewards.com']);

export type BiltConfigProblem = { name: string; problem: 'missing' | 'not_https_url' | 'production_host' };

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
    } else if (PRODUCTION_HOSTS.has(parsed.hostname.toLowerCase())) {
      out.push({ name, problem: 'production_host' });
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
