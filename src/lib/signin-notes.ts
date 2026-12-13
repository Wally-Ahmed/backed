// Sign-in and ledger wording shared by the header, the connect prompts and the
// gift confirmation. Kept free of React and API imports so any module (and a
// plain render test) can use it.

export const STUB_CONNECT_NOTE = 'Demo stub sign-in, not connected to Bilt';
export const LIVE_CONNECT_NOTE = 'You will sign in on bilt.com and approve access. Backed reads one field and keeps no token.';
export const LIVE_LEDGER_NOTE = 'Signed in with your real Bilt account. This demo’s ledger is simulated: no points leave your Bilt account.';
export const LIVE_NO_FIELD_NOTE = 'Signed in with Bilt. The Member MCP returned no profile field.';

/**
 * Tag put after a points amount whenever the member is signed in with a real
 * Bilt account. Backed never reads or spends the real balance, so a gift from
 * a live member is not capped by it: it is labelled instead.
 */
export const SIMULATED_TAG = '(simulated)';
