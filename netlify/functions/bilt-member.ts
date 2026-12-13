// GET bilt-member -> { member, bilt }; DELETE bilt-member disconnects -> same shape.
import type { BiltMemberResponse } from '../../shared/types';
import { biltInfo } from './_lib/bilt/adapter';
import { failure, methodNotAllowed } from './_lib/bilt/fn';
import { json, sessionIdFrom, toPublicMember } from './_lib/http';
import { withState } from './_lib/store/index';

export default async function handler(req: Request): Promise<Response> {
  try {
    const sessionId = sessionIdFrom(req);
    if (req.method !== 'GET' && req.method !== 'DELETE') return methodNotAllowed(['GET', 'DELETE']);
    const disconnect = req.method === 'DELETE';
    const member = await withState(sessionId, (state) => {
      // Disconnecting also drops any pending sign-in and the server-only values.
      const next = disconnect ? { ...state, member: null, auth: {} } : state;
      return { state: next, result: toPublicMember(next.member) };
    });
    // The label follows this request's origin: it names the live Member MCP
    // sign-in only where that sign-in would actually be used.
    const body: BiltMemberResponse = { member, bilt: biltInfo(process.env, new URL(req.url).origin) };
    return json(body);
  } catch (err) {
    return failure(err);
  }
}
