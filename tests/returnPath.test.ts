import { describe, expect, it } from 'vitest';
import { stripReturnParams } from '../src/pages/demo/returnPath';

describe('stripReturnParams', () => {
  it('removes our params and the ones Bilt appends, keeps unrelated params', () => {
    const out = stripReturnParams('?bilt=return&checkout=chk_1&sessionId=sess-secret&orderId=ord-secret&ref=nav');
    expect(out.bilt).toBe('return');
    expect(out.checkout).toBe('chk_1');
    expect(out.search).toBe('?ref=nav');
    expect(JSON.stringify(out)).not.toContain('secret');
  });

  it('strips Bilt params even when ours are absent, and returns "" when nothing is left', () => {
    const out = stripReturnParams('?sessionId=a&orderId=b');
    expect(out.search).toBe('');
    expect(out.bilt).toBeNull();
  });
});
