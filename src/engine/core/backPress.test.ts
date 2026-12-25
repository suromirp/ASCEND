import { describe, expect, it } from 'vitest';
import { backPressDecision, EXIT_WINDOW_MS } from './backPress';

const base = { layerOpen: false, atHome: false, canGoBack: true, lastPressAt: undefined, now: 10_000 };

describe('the back button of Android', () => {
  it('first closes an open sheet or overlay, also on Vandaag', () => {
    expect(backPressDecision({ ...base, layerOpen: true })).toBe('back');
    expect(backPressDecision({ ...base, layerOpen: true, atHome: true })).toBe('back');
  });
  it('on another page goes back like the browser', () => {
    expect(backPressDecision(base)).toBe('back');
  });
  it('without a step back it goes to Vandaag instead of closing the app', () => {
    expect(backPressDecision({ ...base, canGoBack: false })).toBe('home');
  });
  it('on Vandaag: first a notice, the second press within two seconds closes the app', () => {
    expect(backPressDecision({ ...base, atHome: true })).toBe('warn');
    expect(backPressDecision({ ...base, atHome: true, lastPressAt: 10_000 - 1500 })).toBe('exit');
    expect(backPressDecision({ ...base, atHome: true, lastPressAt: 10_000 - EXIT_WINDOW_MS - 1 })).toBe('warn');
  });
});
