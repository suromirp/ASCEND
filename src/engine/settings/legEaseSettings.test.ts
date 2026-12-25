import { describe, expect, it } from 'vitest';
import { resolveLegEase, resolveLegEaseHow } from './legEaseSettings';
import { legSorenessList } from '../body/legSoreness';

describe('the settings of Lichter bij vermoeide benen', () => {
  it('without a key the advice applies', () => {
    expect(resolveLegEase(undefined)).toBe('voorstel');
    expect(resolveLegEase({})).toBe('voorstel');
    expect(resolveLegEaseHow(undefined)).toBe('standaard');
    expect(resolveLegEaseHow({})).toBe('standaard');
  });

  it('knows the three states and the three ways', () => {
    expect(resolveLegEase({ legEase: 'regel' })).toBe('regel');
    expect(resolveLegEase({ legEase: 'uit' })).toBe('uit');
    expect(resolveLegEaseHow({ legEaseHow: 'alleen-gewicht' })).toBe('alleen-gewicht');
    expect(resolveLegEaseHow({ legEaseHow: 'extra' })).toBe('extra');
  });

  it('a damaged value counts as the advice', () => {
    expect(resolveLegEase({ legEase: 'rommel' })).toBe('voorstel');
    expect(resolveLegEase({ legEase: 5 })).toBe('voorstel');
    expect(resolveLegEaseHow({ legEaseHow: null })).toBe('standaard');
  });
});

describe('muscle soreness for the leg index', () => {
  const note = (bodyPart: string, date: string, kind: 'spierpijn' | 'stijf' | 'pijn' = 'spierpijn') => ({ id: bodyPart + date, date, bodyPart, severity: 'licht' as const, kind });

  it('a report on a leg spot gives the same lower limit as Spierpijn in the morning check', () => {
    const list = legSorenessList([{ date: '2026-10-21', legs: 'spierpijn' }, { date: '2026-10-22', legs: 'flink' }, { date: '2026-10-23', legs: 'fris' }], [note('Knie links', '2026-10-24')]);
    expect(list).toEqual([
      { date: '2026-10-21', level: 'spierpijn' },
      { date: '2026-10-22', level: 'flink' },
      { date: '2026-10-24', level: 'spierpijn' },
    ]);
  });

  it('stiff, pain and a spot outside the legs do not count', () => {
    expect(legSorenessList(undefined, [note('Knie links', '2026-10-24', 'stijf'), note('Kuit links', '2026-10-24', 'pijn'), note('Nek midden', '2026-10-24')])).toEqual([]);
  });
});
