import { describe, expect, it } from 'vitest';
import type { AnchorEntry } from '../models/heartAnchor';
import { ageText, trimAnchors, anchorHistory, anchorLine, anchorStack, backAnchor, backLabel, currentAnchor, previousAnchor, showAnchorLines, typeAnchor } from './heartAnchors';

// Nagemaakte getallen: drempel 170, maximum 190.
const D1 = '2026-10-01';
const D2 = '2026-11-03';
const TODAY = '2026-12-13';

describe('herkomst en verloop van je hartslaggetallen', () => {
  it('een getal dat je typt wordt een nieuwe regel op Zelf, en dezelfde waarde maakt er geen', () => {
    const first = typeAnchor({}, 'lthr', 170, D1)!;
    expect(first.heartRate).toEqual({ lthr: 170 });
    expect(first.heartRateHistory).toEqual([{ field: 'lthr', value: 170, source: 'zelf', changedOn: D1 }]);
    expect(typeAnchor({ ...first }, 'lthr', 170, D2)).toBeUndefined();
    const second = typeAnchor({ ...first }, 'lthr', 168, D2)!;
    expect(second.heartRateHistory).toHaveLength(2);
    expect(second.heartRate.lthr).toBe(168);
  });

  it('een getal buiten de grenzen komt nergens in', () => {
    expect(typeAnchor({}, 'lthr', 1700, D1)).toBeUndefined();
    expect(typeAnchor({ heartRate: { maxHr: 180 } }, 'lthr', 190, D1)).toBeUndefined();
  });

  it('een getal zonder regel (oude back-up) krijgt eerst een regel zonder bekende herkomst', () => {
    const settings = { heartRate: { lthr: 170 } };
    expect(currentAnchor(settings, 'lthr')).toBeUndefined();
    expect(anchorLine(settings, 'lthr', TODAY)).toBe('Waar dit getal vandaan komt is niet bekend.');
    const patch = typeAnchor(settings, 'lthr', 166, D2)!;
    expect(patch.heartRateHistory.map((e) => [e.value, e.baseline === true])).toEqual([[170, true], [166, false]]);
    const next = { ...settings, ...patch };
    expect(anchorLine(next, 'lthr', TODAY)).toContain('Zelf ingevuld op 3 november');
    // Eén tik terug geeft het getal van toen, met de eerlijke regel.
    const back = backAnchor(next, 'lthr', TODAY)!;
    expect(back.heartRate.lthr).toBe(170);
    expect(anchorLine({ ...next, ...back }, 'lthr', TODAY)).toBe('Zelf ingevuld, de datum is niet bekend.');
  });

  it('één tik terug zet een nieuwe regel, wist niets en kan nog een stap verder', () => {
    let s: { heartRate: { lthr?: number }; heartRateHistory: AnchorEntry[] } = { heartRate: {}, heartRateHistory: [] };
    for (const [v, day] of [[170, '2026-10-01'], [172, '2026-10-20'], [175, '2026-11-03']] as const) {
      s = { ...s, ...typeAnchor(s, 'lthr', v, day)! };
    }
    expect(backLabel(s, 'lthr')).toBe('Terug naar 172');
    s = { ...s, ...backAnchor(s, 'lthr', TODAY)! };
    expect(s.heartRate.lthr).toBe(172);
    expect(s.heartRateHistory).toHaveLength(4);
    expect(s.heartRateHistory.at(-1)).toMatchObject({ value: 172, back: true });
    expect(previousAnchor(s, 'lthr')?.value).toBe(170);
    s = { ...s, ...backAnchor(s, 'lthr', TODAY)! };
    expect(s.heartRate.lthr).toBe(170);
    expect(backLabel(s, 'lthr')).toBeUndefined();
    expect(backAnchor(s, 'lthr', TODAY)).toBeUndefined();
    expect(anchorStack(anchorHistory(s), 'lthr').map((e) => e.value)).toEqual([170]);
  });

  it('de aanvaarde antwoorden op Zones bijwerken zijn de eerste regels, een afgewezen niet', () => {
    const settings = {
      heartRate: { lthr: 172 },
      zoneAnswers: [
        { logId: 't1', answer: 'accepted' as const, date: '2026-10-21', lthrFrom: 165, lthrTo: 172 },
        { logId: 't0', answer: 'declined' as const, date: '2026-09-21', lthrTo: 160 },
      ],
    };
    const history = anchorHistory(settings);
    expect(history).toEqual([{ field: 'lthr', value: 172, source: 'testloop', measuredOn: '2026-10-21', changedOn: '2026-10-21' }]);
    expect(anchorLine(settings, 'lthr', TODAY)).toBe('Uit je testloop van 21 oktober, 7 weken oud.');
    // Typen komt daarachter, ook als de dag eerder is dan het antwoord op een andere dag.
    const patch = typeAnchor(settings, 'lthr', 169, D2)!;
    expect(anchorHistory({ ...settings, ...patch }).map((e) => e.value)).toEqual([172, 169]);
  });

  it('de regel noemt bron en leeftijd per soort, en alleen als er een getal is', () => {
    expect(anchorLine({}, 'maxHr', TODAY)).toBeUndefined();
    const s = { heartRate: { maxHr: 190 }, heartRateHistory: [{ field: 'maxHr' as const, value: 190, source: 'labtest' as const, measuredOn: '2026-12-13', changedOn: '2026-12-13' }] };
    expect(anchorLine(s, 'maxHr', TODAY)).toBe('Uit je labtest van 13 december, van vandaag.');
  });

  it('leeftijd in gewone woorden', () => {
    expect(ageText('2026-12-12', TODAY)).toBe('van gisteren');
    expect(ageText('2026-12-03', TODAY)).toBe('10 dagen oud');
    expect(ageText('2026-11-01', TODAY)).toBe('6 weken oud');
    expect(ageText('2026-06-13', TODAY)).toBe('6 maanden oud');
    expect(ageText('2024-06-13', TODAY)).toBe('2 jaar oud');
  });

  it('de regel is een instelling, het advies is aan', () => {
    expect(showAnchorLines({})).toBe(true);
    expect(showAnchorLines({ anchorLines: false })).toBe(false);
  });

  it('houdt hoogstens honderd regels en de laatste blijft', () => {
    let s: { heartRate: { lthr?: number }; heartRateHistory: AnchorEntry[] } = { heartRate: {}, heartRateHistory: [] };
    for (let i = 0; i < 120; i++) s = { ...s, ...typeAnchor(s, 'lthr', 150 + (i % 2 === 0 ? 0 : 5) + (i % 7), '2026-10-01')! };
    expect(s.heartRateHistory.length).toBe(100);
  });
});

describe('de grens van honderd regels', () => {
  it('een regel met back wijst nooit naar een weggevallen regel', () => {
    const hist: AnchorEntry[] = [{ field: 'lthr', value: 150, source: 'testloop', measuredOn: '2026-01-01', changedOn: '2026-01-02' }];
    for (let i = 0; i < 60; i++) {
      hist.push({ field: 'lthr', value: 160, source: 'zelf', changedOn: '2026-02-01' });
      hist.push({ field: 'lthr', value: 150, source: 'testloop', measuredOn: '2026-01-01', changedOn: '2026-02-02', back: true });
    }
    const trimmed = trimAnchors(hist);
    expect(trimmed.length).toBe(100);
    // Geen back zonder iets om van de stapel te halen, en de stapel eindigt op het getal van nu.
    const stack = anchorStack(trimmed, 'lthr');
    expect(stack.at(-1)?.value).toBe(150);
    expect(stack.length).toBeGreaterThan(0);
    expect(typeof trimmed[0].back).toBe('undefined');
  });

  it('typen blijft werken na honderd regels en geeft nog steeds een eerlijke regel', () => {
    let s: { heartRate: { lthr?: number }; heartRateHistory: AnchorEntry[] } = { heartRate: {}, heartRateHistory: [] };
    for (let i = 0; i < 130; i++) s = { ...s, ...(i % 3 === 2 ? backAnchor(s, 'lthr', TODAY) : typeAnchor(s, 'lthr', 150 + (i % 11), TODAY))! };
    expect(s.heartRateHistory.length).toBeLessThanOrEqual(100);
    expect(currentAnchor(s, 'lthr')?.value).toBe(s.heartRate.lthr);
  });
});
