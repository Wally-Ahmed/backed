// POST donate { campaignId, points, idempotencyKey } -> { campaign, donation, match, member, bilt }
// The member is always the session's connected member; the browser never names one.
import type { BiltInfo, DonateResponse } from '../../shared/types';
import { DomainError, donate } from './_lib/core/index';
import { biltInfo, errorResponse, json, methodNotAllowed, readJsonObject, sessionIdFrom, toPublicMember } from './_lib/http';
import { withState } from './_lib/store/index';

export default async function handler(req: Request): Promise<Response> {
  try {
    const sessionId = sessionIdFrom(req);
    if (req.method !== 'POST') return methodNotAllowed(['POST']);
    const input = await readJsonObject(req);
    const bilt = biltInfo();

    const body = await withState<DonateResponse & { bilt: BiltInfo }>(sessionId, (state) => {
      if (!state.member) throw new DomainError('NOT_CONNECTED', 'Connect a member before giving points.', 401);
      const out = donate(
        state,
        {
          campaignId: input.campaignId as string,
          memberId: state.member.id,
          points: input.points as number,
          idempotencyKey: input.idempotencyKey as string,
        },
        new Date(),
      );
      return {
        state: out.state,
        result: {
          campaign: out.campaign,
          donation: out.donation,
          match: out.match,
          member: toPublicMember(out.state.member),
          bilt,
        },
      };
    });
    return json(body);
  } catch (err) {
    return errorResponse(err);
  }
}
