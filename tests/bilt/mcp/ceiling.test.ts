// The hard ceiling on HTTP requests of one MCP session (MCP_MAX_REQUESTS). With
// the real constants the tool budget (4) alone keeps a session at 7 requests,
// so the ceiling is a second line of defence that no public call can reach.
// Here the tool budget is raised on purpose (only in this file) so that the
// ceiling itself is what stops the request. No network.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../netlify/functions/_lib/bilt/mcp/constants', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../netlify/functions/_lib/bilt/mcp/constants')>();
  return { ...real, MCP_CALL_BUDGET: 50 };
});

import { McpError, openMcpSession } from '../../../netlify/functions/_lib/bilt/mcp/client';
import { MCP_CALL_BUDGET, MCP_MAX_REQUESTS } from '../../../netlify/functions/_lib/bilt/mcp/constants';
import { fakeTokens, installMcpIsolation, mockBilt, tool } from './helpers';

const POINTS_TOOL = tool('get_points_balance', 'Points balance', { annotations: { readOnlyHint: true } });

installMcpIsolation();

describe('the request ceiling of one MCP session', () => {
  it('uses a raised tool budget in this file, and the real ceiling of 7', () => {
    expect(MCP_CALL_BUDGET).toBe(50);
    expect(MCP_MAX_REQUESTS).toBe(7);
  });

  it('refuses the request after the ceiling with `budget`, and nothing reaches the fetch', async () => {
    const tokens = fakeTokens();
    const mock = mockBilt({ tokens, tools: [POINTS_TOOL] });
    const session = await openMcpSession(tokens.access);
    // initialize and notifications/initialized are two requests; five lists make seven.
    for (let i = 0; i < 5; i += 1) await session.listTools();
    expect(session.requestsSent()).toBe(MCP_MAX_REQUESTS);
    expect(mock.calls).toHaveLength(MCP_MAX_REQUESTS);

    await expect(session.listTools()).rejects.toBeInstanceOf(McpError);
    await expect(session.listTools()).rejects.toMatchObject({ code: 'budget' });
    await expect(session.callTool('get_points_balance')).rejects.toMatchObject({ code: 'budget' });
    expect(session.requestsSent()).toBe(MCP_MAX_REQUESTS);
    expect(mock.calls).toHaveLength(MCP_MAX_REQUESTS);

    // The closing DELETE is a request too: past the ceiling it is not sent, and close() still does not throw.
    await expect(session.close()).resolves.toBeUndefined();
    expect(mock.calls).toHaveLength(MCP_MAX_REQUESTS);
    expect(mock.calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('counts the handshake and the DELETE against the same ceiling', async () => {
    const tokens = fakeTokens();
    const mock = mockBilt({ tokens, tools: [] });
    const session = await openMcpSession(tokens.access);
    expect(session.requestsSent()).toBe(2);
    for (let i = 0; i < 4; i += 1) await session.listTools();
    expect(session.requestsSent()).toBe(6);
    await session.close();
    expect(session.requestsSent()).toBe(7);
    expect(mock.rpcs()).toEqual(['initialize', 'notifications/initialized', 'tools/list', 'tools/list', 'tools/list', 'tools/list', 'DELETE']);
  });
});
