// POST reset-demo -> { campaigns, member: null, bilt }
// Replaces this session's document with a fresh seed (this device only). No body is read.
import type { BiltInfo, ResetDemoResponse } from '../../shared/types';
import { publicCampaigns } from './_lib/core/index';
import { biltInfo, errorResponse, json, methodNotAllowed, sessionIdFrom } from './_lib/http';
import { resetState } from './_lib/store/index';

export default async function handler(req: Request): Promise<Response> {
  try {
    const sessionId = sessionIdFrom(req);
    if (req.method !== 'POST') return methodNotAllowed(['POST']);
    const fresh = await resetState(sessionId);
    const body: ResetDemoResponse & { bilt: BiltInfo } = { campaigns: publicCampaigns(fresh), member: null, bilt: biltInfo() };
    return json(body);
  } catch (err) {
    return errorResponse(err);
  }
}
