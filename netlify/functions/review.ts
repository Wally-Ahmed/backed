// GET  review -> { queue, bilt }   (pending and changes_requested campaigns)
// POST review { campaignId, decision, note?, checklist } -> { campaign, bilt }
import type { BiltInfo, ReviewDecision, ReviewQueueResponse, ReviewResponse } from '../../shared/types';
import { reviewCampaign, reviewQueue } from './_lib/core/index';
import { biltInfo, errorResponse, json, methodNotAllowed, readJsonObject, sessionIdFrom } from './_lib/http';
import { withState } from './_lib/store/index';

export default async function handler(req: Request): Promise<Response> {
  try {
    const sessionId = sessionIdFrom(req);
    const bilt = biltInfo();

    if (req.method === 'GET') {
      const body = await withState<ReviewQueueResponse & { bilt: BiltInfo }>(sessionId, (state) => ({
        state,
        result: { queue: reviewQueue(state), bilt },
      }));
      return json(body);
    }

    if (req.method === 'POST') {
      const input = await readJsonObject(req);
      const body = await withState<ReviewResponse & { bilt: BiltInfo }>(sessionId, (state) => {
        // The core validates every field of the decision.
        const out = reviewCampaign(state, input as unknown as ReviewDecision, new Date());
        return { state: out.state, result: { campaign: out.campaign, bilt } };
      });
      return json(body);
    }

    return methodNotAllowed(['GET', 'POST']);
  } catch (err) {
    return errorResponse(err);
  }
}
