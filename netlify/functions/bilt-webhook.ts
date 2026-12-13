// POST bilt-webhook: Bilt's `checkout.session.*` webhook receiver (staging only).
// 404 unless the staging adapter is active AND BILT_WEBHOOK_PUBLIC_KEY is set.
// The signature is the authentication (docs/bilt/specs/checkout-sdk.yml:244-245):
// the delivery is verified over the raw body before anything is parsed or stored.
import { biltWebhookEnabled } from './_lib/bilt/adapter';
import { methodNotAllowed, notFound } from './_lib/bilt/fn';
import {
  parseSessionEvent,
  readRecordedOutcome,
  sessionOutcomeKey,
  shouldReplaceOutcome,
  verifyBiltWebhook,
  WEBHOOK_MAX_BODY_BYTES,
  webhookSeenKey,
} from './_lib/bilt/webhook';
import { json } from './_lib/http';
import { getStore } from './_lib/store/index';

const reject = (code: string, status: number) => json({ error: { code, message: 'Webhook not accepted.' } }, status);

export default async function handler(req: Request): Promise<Response> {
  if (!biltWebhookEnabled()) return notFound();
  if (req.method !== 'POST') return methodNotAllowed(['POST']);
  try {
    // The RAW bytes: never parsed and re-serialised before verification (:256).
    const rawBody = new Uint8Array(await req.arrayBuffer());
    if (rawBody.byteLength > WEBHOOK_MAX_BODY_BYTES) return reject('TOO_LARGE', 413);

    const verified = verifyBiltWebhook({ headers: req.headers, rawBody });
    if (!verified.ok) {
      if (verified.reason === 'key_invalid') return reject('WEBHOOK_KEY_INVALID', 500);
      return reject('WEBHOOK_SIGNATURE_INVALID', 401);
    }

    // "Process each `webhook-id` at most once" (:264). A repeat is acknowledged
    // with 200 so Bilt stops retrying (:302-304), and changes nothing.
    const store = getStore();
    const seenKey = webhookSeenKey(verified.webhookId);
    if ((await store.get(seenKey)) !== null) return json({ ok: true, duplicate: true });

    const receivedAt = new Date();
    const event = parseSessionEvent(rawBody, receivedAt);
    const key = event ? sessionOutcomeKey(event.sessionId) : null;
    if (event && key) {
      const existing = readRecordedOutcome(await store.get(key));
      if (shouldReplaceOutcome(existing, event.outcome)) await store.set(key, JSON.stringify(event.outcome));
    }
    // Marked as seen only after the work is done, so a failure above is retried.
    await store.set(seenKey, JSON.stringify({ receivedAt: receivedAt.toISOString() }));
    return json({ ok: true });
  } catch {
    // Non-2xx: Bilt retries with backoff (:302-304). Nothing about the delivery is logged.
    return reject('WEBHOOK_STORE_ERROR', 500);
  }
}
