import { afterEach, describe, expect, it, vi } from 'vitest';
import { canShareText, copyText, shareText } from './shareText';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sharing text', () => {
  it('copies with the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyText('brief')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('brief');
  });

  it('reports failed if the clipboard refuses and there is no fallback', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('nee')) } });
    expect(await copyText('brief')).toBe(false);
  });

  it('knows whether sharing is possible', () => {
    vi.stubGlobal('navigator', {});
    expect(canShareText()).toBe(false);
    vi.stubGlobal('navigator', { share: vi.fn() });
    expect(canShareText()).toBe(true);
  });

  it('shares through Web Share with title and text', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share });
    expect(await shareText('Vertrekbrief', 'brief')).toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: 'Vertrekbrief', text: 'brief' });
  });

  it('treats tapping away as cancelled and another error as failed', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')) });
    expect(await shareText('a', 'b')).toBe('cancelled');
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new Error('kapot')) });
    expect(await shareText('a', 'b')).toBe('failed');
  });

  it('says not available without Web Share', async () => {
    vi.stubGlobal('navigator', {});
    expect(await shareText('a', 'b')).toBe('unavailable');
  });
});
