import { describe, expect, it } from 'vitest';
import type { NavigateFunction, NavigateOptions } from 'react-router-dom';
import { leaveScreen } from './leaveScreen';

// A history as the browser keeps it: a navigation adds a step, -1 goes back one, replace overwrites the top.
function history(...first: string[]) {
  const stack = [...first];
  const navigate = ((to: string | number, options?: NavigateOptions) => {
    if (typeof to === 'number') stack.splice(stack.length + to);
    else if (options?.replace) stack[stack.length - 1] = to;
    else stack.push(to);
  }) as NavigateFunction;
  return { stack, navigate, state: () => ({ idx: stack.length - 1 }) };
}

describe('leaving the screen Krachtblok', () => {
  it('goes back to where you came from, so back never opens it again', () => {
    for (const from of ['/ascend', '/forge', '/week']) {
      const h = history('/', from, '/forge/krachtblok');
      leaveScreen(h.navigate, h.state());
      expect(h.stack).toEqual(['/', from]);
    }
  });

  it('opened by its address it makes place for Forge', () => {
    for (const state of [{ idx: 0 }, null, {}]) {
      const h = history('/forge/krachtblok');
      leaveScreen(h.navigate, state);
      expect(h.stack).toEqual(['/forge']);
    }
  });
});
