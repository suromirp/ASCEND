import { describe, expect, it } from 'vitest';
import { CHUNK_LINE, CHUNK_TITLE, isChunkLoadError } from './chunkLoadError';

describe('isChunkLoadError', () => {
  it('recognises the messages of browsers for a screen that does not load', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: https://x/assets/Weather.js'))).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
  });

  it('leaves an ordinary error alone', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('the text is Dutch and without dashes', () => {
    for (const t of [CHUNK_TITLE, CHUNK_LINE]) expect(t).not.toMatch(/[–—]/);
    expect(CHUNK_LINE).toMatch(/verbinding/);
  });
});
