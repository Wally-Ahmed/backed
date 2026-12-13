import { DEMO_SESSION_HEADER } from '../../shared/types';
import type { WhopAccessResponse } from '../../shared/whop';
import type {
  ApiError,
  BiltMemberResponse,
  BiltStubInput,
  BiltStubResponse,
  CampaignResponse,
  CampaignsResponse,
  CheckoutCreateResponse,
  CheckoutVerifyResponse,
  CreateCampaignInput,
  CreateCampaignResponse,
  DonateInput,
  DonateResponse,
  OAuthStartResponse,
  ResetDemoResponse,
  ReviewDecision,
  ReviewQueueResponse,
  ReviewResponse,
} from '../../shared/types';

const BASE = '/.netlify/functions/';
const STORAGE_KEY = 'backed.demoSession';
const SESSION_RE = /^[A-Za-z0-9-]{8,64}$/;

export class ApiClientError extends Error {
  code: string;
  status: number;
  fields?: Record<string, string>;
  constructor(code: string, message: string, status: number, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

let memorySessionId: string | null = null;

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/** The demo session id: localStorage when available, else an in-memory id for this page load. */
export function getDemoSessionId(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && SESSION_RE.test(stored)) return stored;
    const fresh = newId();
    localStorage.setItem(STORAGE_KEY, fresh);
    return fresh;
  } catch {
    if (!memorySessionId) memorySessionId = newId();
    return memorySessionId;
  }
}

async function request<T>(name: string, opts: { method?: string; query?: Record<string, string>; body?: unknown } = {}): Promise<T> {
  const qs = opts.query ? `?${new URLSearchParams(opts.query).toString()}` : '';
  const headers: Record<string, string> = { [DEMO_SESSION_HEADER]: getDemoSessionId() };
  const init: RequestInit = { method: opts.method ?? 'GET', headers };
  if (opts.body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${name}${qs}`, init);
  } catch (err) {
    throw new ApiClientError('NETWORK_ERROR', err instanceof Error ? err.message : 'Network error', 0);
  }
  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const e = (data as Partial<ApiError> | null)?.error;
    throw new ApiClientError(e?.code ?? 'HTTP_ERROR', e?.message ?? `Request failed (${res.status})`, res.status, e?.fields);
  }
  return data as T;
}

export const getCampaigns = () => request<CampaignsResponse>('campaigns');
export const getCampaign = (id: string) => request<CampaignResponse>('campaigns', { query: { id } });
export const createCampaign = (input: CreateCampaignInput) =>
  request<CreateCampaignResponse>('campaigns', { method: 'POST', body: input });
export const getReviewQueue = () => request<ReviewQueueResponse>('review');
export const postReview = (decision: ReviewDecision) => request<ReviewResponse>('review', { method: 'POST', body: decision });
export const donate = (input: DonateInput) => request<DonateResponse>('donate', { method: 'POST', body: input });
export const resetDemo = () => request<ResetDemoResponse>('reset-demo', { method: 'POST' });
export const biltOAuthStart = (returnTo: string) => request<OAuthStartResponse>('bilt-oauth-start', { query: { returnTo } });
export const getBiltMember = () => request<BiltMemberResponse>('bilt-member');
export const disconnectBilt = () => request<BiltMemberResponse>('bilt-member', { method: 'DELETE' });
export const createCheckout = (campaignId: string) =>
  request<CheckoutCreateResponse>('bilt-checkout-create', { method: 'POST', body: { campaignId } });
export const verifyCheckout = (checkoutId: string) =>
  request<CheckoutVerifyResponse>('bilt-checkout-verify', { method: 'POST', body: { checkoutId } });
export const biltStub = (input: BiltStubInput) => request<BiltStubResponse>('bilt-stub', { method: 'POST', body: input });
export const getWhopAccess = (q: { user?: string; demo?: 'member' | 'none' } = {}) => {
  const query: Record<string, string> = {};
  if (q.user) query.user = q.user;
  if (q.demo) query.demo = q.demo;
  return request<WhopAccessResponse>('whop-access', Object.keys(query).length > 0 ? { query } : {});
};
