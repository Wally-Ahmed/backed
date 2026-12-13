import { describe, expect, it } from 'vitest';
import { safeReturnPath } from '../../src/pages/demo/returnPath';

describe('safeReturnPath (stub checkout return)', () => {
  it('keeps same-app paths', () => {
    expect(safeReturnPath('/campaign/christopher-street-pantry?checkout=abc')).toBe('/campaign/christopher-street-pantry?checkout=abc');
    expect(safeReturnPath('/')).toBe('/');
  });
  it('rejects everything else', () => {
    for (const bad of [null, undefined, '', 'campaign/x', '//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '/a\nb', ' //x']) {
      expect(safeReturnPath(bad)).toBe('/');
    }
  });
});
