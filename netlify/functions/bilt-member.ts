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
    const body: BiltMemberResponse = { member, bilt: biltInfo() };
    return json(body);
  } catch (err) {
    return failure(err);
  }
}
