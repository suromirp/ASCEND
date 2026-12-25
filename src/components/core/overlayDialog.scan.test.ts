// The backdrop gets the dialog role only when the sheet inside has none; otherwise one sheet is two dialogs in the
// DOM.
import { describe, expect, it } from 'vitest';
import src from './useOverlayA11y.ts?raw';

describe('one dialog per sheet', () => {
  it('the background gets role="dialog" only without its own dialog inside', () => {
    const guard = src.indexOf(`if (!el.querySelector('[role="dialog"]'))`);
    const set = src.indexOf(`el.setAttribute('role', 'dialog')`);
    expect(guard).toBeGreaterThan(-1);
    expect(set).toBeGreaterThan(guard);
    expect(src.match(/setAttribute\('role', 'dialog'\)/g)).toHaveLength(1);
  });
});
