// PKCE (S256) verifiers for the Member MCP sign-in.
//
// A verifier lives ONLY here: in this process's memory, keyed by the sign-in
// nonce, for at most 10 minutes, and it can be taken once. It is never written
// to the store and never sent to the browser.
//
// This file imports nothing but node:crypto, and the map hangs off globalThis,
// so a dev-server module reload between "start" and the callback (another file
// being edited) does not lose a sign-in that is in flight.
import { createHash, randomBytes } from 'node:crypto';

export const VERIFIER_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING = 50;
const GLOBAL_KEY = '__backedBiltMcpPkce';

interface Pending {
  verifier: string;
  /** The exact redirect_uri sent on the authorize request; the token request must repeat it. */
  redirectUri: string;
  expiresAt: number;
}

function pending(): Map<string, Pending> {
  const holder = globalThis as unknown as Record<string, Map<string, Pending> | undefined>;
  let map = holder[GLOBAL_KEY];
  if (!(map instanceof Map)) {
    map = new Map<string, Pending>();
    holder[GLOBAL_KEY] = map;
  }
  return map;
}

/** 32 random bytes as base64url: 43 characters, inside RFC 7636's 43 to 128. */
export function newVerifier(): string {
  return randomBytes(32).toString('base64url');
}

/** RFC 7636 section 4.2: BASE64URL(SHA256(ASCII(verifier))). */
export function challengeFor(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

function sweep(map: Map<string, Pending>, now: number): void {
  for (const [key, entry] of map) if (entry.expiresAt <= now) map.delete(key);
  // Oldest first (a Map keeps insertion order).
  while (map.size >= MAX_PENDING) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

/** Makes and remembers a verifier for this nonce; returns the S256 challenge only. */
export function rememberVerifier(nonce: string, redirectUri: string, now: number = Date.now()): { challenge: string } {
  const map = pending();
  sweep(map, now);
  const verifier = newVerifier();
  map.set(nonce, { verifier, redirectUri, expiresAt: now + VERIFIER_TTL_MS });
  return { challenge: challengeFor(verifier) };
}

/** Single use: the entry is removed whether or not it is still valid. Null when missing or expired. */
export function takeVerifier(nonce: string, now: number = Date.now()): { verifier: string; redirectUri: string } | null {
  const map = pending();
  const entry = map.get(nonce);
  if (!entry) return null;
  map.delete(nonce);
  if (entry.expiresAt <= now) return null;
  return { verifier: entry.verifier, redirectUri: entry.redirectUri };
}

/** Tests only. */
export function resetPkceForTests(): void {
  pending().clear();
}

/** Tests only: how many sign-ins are waiting for their callback. */
export function pendingCountForTests(): number {
  return pending().size;
}
