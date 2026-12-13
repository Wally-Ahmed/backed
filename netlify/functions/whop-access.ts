// GET whop-access[?user=<whop username or user_ id>][&demo=member|none]
//   -> WhopAccessResponse. The Backed Partners gate on the Sponsor view.
// One server-side Whop access check with WHOP_API_KEY (never sent to the browser).
// With no key the gate is off (fails open); `demo` then drives the labeled
// "Whop sandbox/demo" path. See docs/WHOP.md.
import { json, methodNotAllowed } from './_lib/http';
import { whopAccess } from './_lib/whop';

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') return methodNotAllowed(['GET']);
  try {
    const q = new URL(req.url).searchParams;
    const { status, body } = await whopAccess(process.env, { user: q.get('user'), demo: q.get('demo') });
    return json(body, status);
  } catch {
    // Fail open: never lock the calculator because of us.
    return json({ gate: 'open', source: 'error', reason: 'whop_error', checkoutUrl: null }, 200);
  }
}
