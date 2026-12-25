import { describe, expect, it, vi } from 'vitest';
import { rotationCounter } from './deviceShell';

describe('rotation only on the enlarged map', () => {
  it('opening allows rotation; closing puts the app upright again, also when the phone is still landscape', () => {
    const free = vi.fn();
    const portrait = vi.fn();
    const allow = rotationCounter(free, portrait);
    const release = allow();
    expect(free).toHaveBeenCalledTimes(1);
    expect(portrait).not.toHaveBeenCalled();
    release();
    expect(portrait).toHaveBeenCalledTimes(1);
  });

  it('releasing twice (back button and close at the same moment) counts once', () => {
    const portrait = vi.fn();
    const allow = rotationCounter(() => undefined, portrait);
    const release = allow();
    release();
    release();
    expect(portrait).toHaveBeenCalledTimes(1);
  });

  it('only when the last screen closes is the app upright again', () => {
    const free = vi.fn();
    const portrait = vi.fn();
    const allow = rotationCounter(free, portrait);
    const a = allow();
    const b = allow();
    expect(free).toHaveBeenCalledTimes(1);
    a();
    expect(portrait).not.toHaveBeenCalled();
    b();
    expect(portrait).toHaveBeenCalledTimes(1);
    // Opening again after it works.
    allow();
    expect(free).toHaveBeenCalledTimes(2);
  });
});
