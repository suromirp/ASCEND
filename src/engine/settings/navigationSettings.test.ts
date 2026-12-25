import { describe, expect, it } from 'vitest';
import { DEFAULT_RESUME_MINUTES, DEFAULT_TAB_BACK, resolveNavigation, resumeLabel } from './navigationSettings';

describe('resolveNavigation', () => {
  it('without a setting the advice applies', () => {
    expect(resolveNavigation(undefined)).toEqual({ tabBack: DEFAULT_TAB_BACK, resumeMinutes: DEFAULT_RESUME_MINUTES });
    expect(resolveNavigation({})).toEqual({ tabBack: 'today', resumeMinutes: 120 });
  });

  it('a chosen value stays, also 0 (off)', () => {
    expect(resolveNavigation({ tabBack: 'previous', resumeMinutes: 0 })).toEqual({ tabBack: 'previous', resumeMinutes: 0 });
    expect(resolveNavigation({ resumeMinutes: 480 }).resumeMinutes).toBe(480);
  });

  it('junk falls back on the advice', () => {
    expect(resolveNavigation({ tabBack: 'x', resumeMinutes: 7 })).toEqual({ tabBack: 'today', resumeMinutes: 120 });
    expect(resolveNavigation({ resumeMinutes: Number.NaN }).resumeMinutes).toBe(120);
  });
});

describe('resumeLabel', () => {
  it('writes off, minutes and hours', () => {
    expect(resumeLabel(0)).toBe('Uit');
    expect(resumeLabel(30)).toBe('30 minuten');
    expect(resumeLabel(60)).toBe('1 uur');
    expect(resumeLabel(120)).toBe('2 uur');
    expect(resumeLabel(480)).toBe('8 uur');
  });
});
