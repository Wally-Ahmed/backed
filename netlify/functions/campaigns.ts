// GET  campaigns          -> { campaigns, mine, member, bilt }
// GET  campaigns?id=<id>  -> { campaign, member, bilt }   (public campaigns, plus the member's own unpublished ones)
// POST campaigns          -> 201 { campaign }             (status `pending`; needs a connected member)
import type { CampaignResponse, CampaignsResponse, CreateCampaignResponse } from '../../shared/types';
import { createCampaign, DomainError, findCampaign, isPublicCampaign, memberCampaigns, publicCampaigns } from './_lib/core/index';
import { biltInfo, errorResponse, json, methodNotAllowed, readJson, sessionIdFrom, toPublicMember } from './_lib/http';
import { withState } from './_lib/store/index';

export default async function handler(req: Request): Promise<Response> {
  try {
    const sessionId = sessionIdFrom(req);

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const id = url.searchParams.get('id');
      const bilt = biltInfo();

      if (id !== null) {
        const body = await withState<CampaignResponse>(sessionId, (state) => {
          const campaign = findCampaign(state, id);
          const own = campaign !== undefined && state.member !== null && campaign.createdByMemberId === state.member.id;
          if (!campaign || !(isPublicCampaign(campaign) || own)) {
            throw new DomainError('NOT_FOUND', 'Campaign not found.', 404);
          }
          return { state, result: { campaign, member: toPublicMember(state.member), bilt } };
        });
        return json(body);
      }

      const body = await withState<CampaignsResponse>(sessionId, (state) => ({
        state,
        result: {
          campaigns: publicCampaigns(state),
          mine: state.member ? memberCampaigns(state, state.member.id) : [],
          member: toPublicMember(state.member),
          bilt,
        },
      }));
      return json(body);
    }

    if (req.method === 'POST') {
      const input = await readJson(req);
      const body = await withState<CreateCampaignResponse>(sessionId, (state) => {
        const out = createCampaign(state, input, state.member, new Date());
        return { state: out.state, result: { campaign: out.campaign } };
      });
      return json(body, 201);
    }

    return methodNotAllowed(['GET', 'POST']);
  } catch (err) {
    return errorResponse(err);
  }
}
