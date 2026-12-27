import { expect, it } from 'vitest';
import { CUE_SOUNDS, CUE_TONES, onlySpoken, resolveCueChoice, toneOf } from './cueChoice';

it('without a choice the advice, and an unknown value never gives silence', () => {
  expect(resolveCueChoice(undefined)).toEqual({ kind: 'tone', tone: 'marimba', vibrate: true, moment: 'normal' });
  expect(resolveCueChoice({ kind: 'x', tone: 'y', vibrate: 'z', moment: 3 })).toEqual(resolveCueChoice(undefined));
  expect(resolveCueChoice({ kind: 'silent', vibrate: false }).vibrate).toBe(true);
});

const FILES = Object.keys(import.meta.glob('/public/sounds/cues/**/*.ogg', { query: '?url' }));

it('every tone has a sound for every cue', () => {
  for (const tone of CUE_TONES) for (const key of CUE_SOUNDS.filter((k) => !onlySpoken(k))) expect(FILES).toContain(`/public/sounds/cues/${tone}/${toneOf(key)}.ogg`);
});
