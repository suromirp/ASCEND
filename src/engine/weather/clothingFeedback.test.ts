import { describe, expect, it } from 'vitest';
import { adjustFor, feedbackSentence, applyClothingFeedback, cleanClothingAdjust, hasClothingAdjust, MAX_ADJUST_C } from './clothingFeedback';

describe('a tap shifts your extra: the first one degree, after that a half', () => {
  it('too warm gives more extra, too cold less, good leaves it as it is', () => {
    expect(applyClothingFeedback(undefined, 'running', 'too_warm')).toEqual({ running: 1 });
    expect(applyClothingFeedback(undefined, 'running', 'too_cold')).toEqual({ running: -1 });
    expect(applyClothingFeedback({ running: 1 }, 'running', 'too_warm')).toEqual({ running: 1.5 });
    expect(applyClothingFeedback({ running: 1 }, 'running', 'good')).toEqual({ running: 1 });
  });

  it('keeps every sport separate', () => {
    const a = applyClothingFeedback({ running: 1 }, 'cycling', 'too_cold');
    expect(a).toEqual({ running: 1, cycling: -1 });
    expect(adjustFor(a, 'hiking')).toBe(0);
    expect(adjustFor(a, undefined)).toBe(0);
  });

  it('stops at plus and minus four degrees', () => {
    let a = {};
    for (let i = 0; i < 20; i++) a = applyClothingFeedback(a, 'hiking', 'too_warm');
    expect(adjustFor(a, 'hiking')).toBe(MAX_ADJUST_C);
    for (let i = 0; i < 40; i++) a = applyClothingFeedback(a, 'hiking', 'too_cold');
    expect(adjustFor(a, 'hiking')).toBe(-MAX_ADJUST_C);
  });

  it('stores no zero and leaves the old object untouched', () => {
    const before = { running: 0.5 };
    const after = applyClothingFeedback(before, 'running', 'too_cold');
    expect(after).toEqual({});
    expect(before).toEqual({ running: 0.5 });
    expect(hasClothingAdjust(after)).toBe(false);
  });
});

describe('junk is refused', () => {
  it('takes over only finite numbers for a known sport', () => {
    const { value, skipped } = cleanClothingAdjust({ running: 'warm', hiking: Number.NaN, cycling: 1, skiing: 2, extra: {} });
    expect(value).toEqual({ cycling: 1 });
    expect(skipped).toBe(4);
  });

  it('refuses values outside plus or minus 4 and rounds the rest to half degrees', () => {
    expect(cleanClothingAdjust({ running: 99, hiking: -99, cycling: 1.3 }).value).toEqual({ cycling: 1.5 });
    expect(cleanClothingAdjust({ running: 4, hiking: -4 }).value).toEqual({ running: 4, hiking: -4 });
  });

  it('gives an empty adjustment without an object', () => {
    for (const raw of ['uit', 5, null, [1, 2], true]) expect(cleanClothingAdjust(raw).value).toEqual({});
    expect(cleanClothingAdjust(undefined)).toEqual({ value: {}, skipped: 0 });
    expect(adjustFor('rommel', 'running')).toBe(0);
  });
});

describe('an old value and the sentence after a tap', () => {
  it('a stored minus one from an old backup stays valid and shifts a half after that', () => {
    expect(cleanClothingAdjust({ running: -1 })).toEqual({ value: { running: -1 }, skipped: 0 });
    expect(applyClothingFeedback({ running: -1 }, 'running', 'too_cold')).toEqual({ running: -1.5 });
    expect(applyClothingFeedback({ running: -1 }, 'running', 'too_warm')).toEqual({ running: -0.5 });
  });

  it('from plus 3,5 the first step also stops at the maximum', () => {
    expect(applyClothingFeedback({ hiking: MAX_ADJUST_C - 0.5 }, 'hiking', 'too_warm')).toEqual({ hiking: MAX_ADJUST_C });
    expect(applyClothingFeedback({ hiking: MAX_ADJUST_C }, 'hiking', 'too_warm')).toEqual({ hiking: MAX_ADJUST_C });
  });

  it('says what will be different next time', () => {
    expect(feedbackSentence(undefined, 'running', 'too_cold')).toContain('Een volgende keer warmer: nu 1 graad warmer.');
    expect(feedbackSentence({ running: -1 }, 'running', 'too_cold')).toContain('nu 1,5 graden warmer');
    // The sentence about the garment only after the first tap.
    expect(feedbackSentence(undefined, 'running', 'too_cold')).toContain('grens zit');
    expect(feedbackSentence({ running: -1 }, 'running', 'too_cold')).not.toContain('grens zit');
    expect(feedbackSentence({ running: 0.5 }, 'running', 'too_cold')).toBe('Genoteerd. Je zit weer op de standaard.');
    expect(feedbackSentence({ running: -3.5 }, 'running', 'too_cold')).toContain('Verder dan 4 graden schuift het niet.');
    expect(feedbackSentence(undefined, 'running', 'good')).toBe('Fijn, dan blijft het zo.');
  });
});

describe('a tap against the direction', () => {
  it('says that it is still lighter than the default, but less so', () => {
    expect(feedbackSentence({ running: 1.5 }, 'running', 'too_cold')).toBe('Genoteerd. Een volgende keer iets warmer: nog 1 graad lichter dan de standaard.');
    expect(feedbackSentence({ running: -1.5 }, 'running', 'too_warm')).toBe('Genoteerd. Een volgende keer iets lichter: nog 1 graad warmer dan de standaard.');
  });
});
