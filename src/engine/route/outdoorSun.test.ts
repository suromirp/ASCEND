import { describe, expect, it } from 'vitest';
import { ALTITUDE_FROM_M, UV_FROM, altitudePhrase, outdoorSunParts, outdoorSunSentence, uvPhrase, uvShort } from './outdoorSun';

describe('UV from 3, on whole numbers', () => {
  it('below 3 nothing, 2,4 too; 2,5 rounds to 3', () => {
    expect(UV_FROM).toBe(3);
    expect(uvPhrase(undefined)).toBeUndefined();
    expect(uvPhrase(0)).toBeUndefined();
    expect(uvPhrase(2.4)).toBeUndefined();
    expect(uvPhrase(2.5)).toBe('UV 3, smeer je in');
  });
  it('from 6 also cap and sunglasses, only on the Weer page (full)', () => {
    expect(uvPhrase(5.4, { full: true })).toBe('UV 5, smeer je in');
    expect(uvPhrase(6.2, { full: true })).toBe('UV 6, smeer je in en zet pet en zonnebril op');
    expect(uvPhrase(8)).toBe('UV 8, smeer je in');
  });
  it('if the clothing advice already names the sunburn, then only the number', () => {
    expect(uvPhrase(4, { sunscreenSaid: true })).toBe('UV 4');
    expect(uvPhrase(7, { sunscreenSaid: true, full: true })).toBe('UV 7');
  });
  it('shorter than 45 minutes only the number, as in the clothing advice; from 45 with what you do', () => {
    expect(uvPhrase(4, { minutes: 30 })).toBe('UV 4');
    expect(uvPhrase(4, { minutes: 44 })).toBe('UV 4');
    expect(uvPhrase(4, { minutes: 45 })).toBe('UV 4, smeer je in');
    expect(uvPhrase(7, { minutes: 30, full: true })).toBe('UV 7');
  });
  it('a broken value says nothing', () => {
    expect(uvPhrase(Number.NaN)).toBeUndefined();
  });
});

describe('altitude from 1000 m, to 10 m', () => {
  it('lower or without altitude nothing', () => {
    expect(ALTITUDE_FROM_M).toBe(1000);
    expect(altitudePhrase(undefined)).toBeUndefined();
    expect(altitudePhrase(4)).toBeUndefined();
    expect(altitudePhrase(994)).toBeUndefined();
  });
  it('rounded to 10 m, with a dot for the thousands', () => {
    expect(altitudePhrase(995)).toBe('je plek ligt op 1.000 m');
    expect(altitudePhrase(1243)).toBe('je plek ligt op 1.240 m');
    expect(altitudePhrase(2457)).toBe('je plek ligt op 2.460 m');
  });
});

describe('only outdoors and with the setting on', () => {
  const base = { on: true, outdoor: true, uvIndex: 4, elevationM: 1243 };
  it('outdoors: UV, then altitude', () => {
    expect(outdoorSunParts(base)).toEqual(['UV 4, smeer je in', 'je plek ligt op 1.240 m']);
    expect(outdoorSunSentence(base)).toBe('UV 4, smeer je in. Je plek ligt op 1.240 m.');
  });
  it('indoors nothing', () => {
    expect(outdoorSunParts({ ...base, outdoor: false })).toEqual([]);
    expect(outdoorSunSentence({ ...base, outdoor: false })).toBeUndefined();
  });
  it('setting off: nothing', () => {
    expect(outdoorSunParts({ ...base, on: false })).toEqual([]);
  });
  it('night (UV 0) at a place without altitude: nothing', () => {
    expect(outdoorSunSentence({ ...base, uvIndex: 0, elevationM: undefined })).toBeUndefined();
  });
});

describe('uvShort, for the Weer row in the Briefing', () => {
  it('only the number with a non-breaking space, from 3', () => {
    expect(uvShort(8.2)).toBe('UV\u00A08');
    expect(uvShort(2.4)).toBeUndefined();
    expect(uvShort(0)).toBeUndefined();
    expect(uvShort(undefined)).toBeUndefined();
  });
});
