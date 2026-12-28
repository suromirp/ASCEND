import { describe, expect, it } from 'vitest';
import { isWithoutRoute, parseWithoutRoute, setWithoutRoute } from './withoutRoute';

describe('a kind of training without a route', () => {
  it('holds for that kind only, and goes away again', () => {
    const on = setWithoutRoute(undefined, 'tpl_a', true);
    expect(isWithoutRoute(on, 'tpl_a')).toBe(true);
    expect(isWithoutRoute(on, 'tpl_b')).toBe(false);
    expect(isWithoutRoute(setWithoutRoute(on, 'tpl_a', false), 'tpl_a')).toBe(false);
    expect(setWithoutRoute(['tpl_a', 'tpl_b'], 'tpl_a', true)).toEqual(['tpl_b', 'tpl_a']);
  });
  it('nothing stored or something damaged: a route as before', () => {
    for (const raw of [undefined, null, 'tpl_a', 7, { tpl_a: true }, [7, '']]) expect(isWithoutRoute(raw, 'tpl_a')).toBe(false);
    expect(parseWithoutRoute(['tpl_a', 7, 'tpl_a'])).toEqual({ list: ['tpl_a'], skipped: 1 });
  });
});
