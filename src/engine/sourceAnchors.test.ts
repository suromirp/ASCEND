import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AnchorEntry } from '../models/heartAnchor';
import type { RecoveryMetric } from '../models/metrics';
import { backAnchor, typeAnchor } from './heartAnchors';
import { ackNotice, backRest, maxNotice, resolveSourceAnchors, restFromMornings, restLine, restPatch, restState, restToAuto, sourceLine, sourceMaxPatch, typeRest, undoMaxNotice } from './sourceAnchors';
import { addDays } from '../utils/dates';

// Alle getallen zijn nagemaakt (drempel 170, maximum 190, zoals src/engine/fixtures/runLogs.ts).
const TODAY = '2026-12-13';
// De datum in een zin laat het jaar weg als het dit jaar is: de klok staat vast, zodat dat volgend jaar ook klopt.
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 13, 12));
});
afterAll(() => {
  vi.useRealTimers();
});
const src = (maxHr: number | undefined, lthr?: number) => ({ source: 'intervals.icu', maxHr, lthr, readAt: `${TODAY}T08:00:00.000Z` });
const base = { heartRate: { lthr: 170, maxHr: 190 } };

describe('Getallen van je bronnen: de keuze en de regel (I-424 stap 2)', () => {
  it('staat op Automatisch bijstellen tot je iets anders kiest', () => {
    expect(resolveSourceAnchors(undefined)).toBe('auto');
    expect(resolveSourceAnchors({ sourceAnchors: 'show' })).toBe('show');
    expect(resolveSourceAnchors({ sourceAnchors: 'off' })).toBe('off');
    expect(resolveSourceAnchors({ sourceAnchors: 'rommel' })).toBe('auto');
  });

  it('toont wat de bron zegt met het tijdstip, en zegt het als lezen niet lukte', () => {
    expect(sourceLine(src(191, 172), TODAY)).toBe('intervals.icu: drempel 172, maximum 191, gelezen vandaag.');
    expect(sourceLine({ ...src(191), readAt: '2026-12-12T08:00:00.000Z' }, TODAY)).toBe('intervals.icu: maximum 191, gelezen gisteren.');
    expect(sourceLine({ ...src(191), failed: true }, TODAY)).toBe('intervals.icu: maximum 191, gelezen vandaag. De laatste keer lezen lukte niet.');
    expect(sourceLine({ source: 'intervals.icu' }, TODAY)).toBeUndefined();
    expect(sourceLine(undefined, TODAY)).toBeUndefined();
    // Een gekoppelde bron zonder eerdere waarde zegt dat hij nog niet las, ook na een mislukte eerste poging.
    expect(sourceLine(undefined, TODAY, 'intervals.icu')).toBe('intervals.icu: nog niet gelezen.');
    expect(sourceLine({ source: 'intervals.icu', failed: true, triedAt: `${TODAY}T08:00:00.000Z` }, TODAY, 'intervals.icu')).toBe('intervals.icu: nog niet gelezen. De laatste keer lezen lukte niet.');
  });
});

describe('je maximum stelt zich bij naar de bron', () => {
  it('gaat alleen omhoog en pas bij 3 slagen', () => {
    expect(sourceMaxPatch(base, src(192), TODAY)).toBeUndefined();
    expect(sourceMaxPatch(base, src(185), TODAY)).toBeUndefined();
    const patch = sourceMaxPatch(base, src(193), TODAY)!;
    expect(patch.heartRate).toEqual({ lthr: 170, maxHr: 193 });
    expect(patch.sourceMaxApplied).toEqual({ 'intervals.icu': 193 });
    // Het getal dat er stond krijgt eerst een regel, zodat één tik terug het teruggeeft.
    expect(patch.heartRateHistory).toEqual([
      { field: 'maxHr', value: 190, source: 'zelf', changedOn: TODAY, baseline: true },
      { field: 'maxHr', value: 193, source: 'intervals.icu', measuredOn: TODAY, changedOn: TODAY, auto: true },
    ]);
  });

  it('raakt de drempel nooit aan, ook niet als de bron een andere heeft', () => {
    const patch = sourceMaxPatch(base, src(195, 150), TODAY)!;
    expect(patch.heartRate.lthr).toBe(170);
    expect(patch.heartRateHistory.every((e) => e.field === 'maxHr')).toBe(true);
  });

  it('doet niets bij Alleen tonen, Uit, een mislukte lezing, een leeg veld of een getal buiten de grenzen', () => {
    expect(sourceMaxPatch({ ...base, sourceAnchors: 'show' }, src(195), TODAY)).toBeUndefined();
    expect(sourceMaxPatch({ ...base, sourceAnchors: 'off' }, src(195), TODAY)).toBeUndefined();
    expect(sourceMaxPatch(base, { ...src(195), failed: true }, TODAY)).toBeUndefined();
    expect(sourceMaxPatch({ heartRate: { lthr: 170 } }, src(195), TODAY)).toBeUndefined();
    expect(sourceMaxPatch(base, src(240), TODAY)).toBeUndefined();
    expect(sourceMaxPatch(base, undefined, TODAY)).toBeUndefined();
  });

  it('gaat nooit over een labwaarde heen', () => {
    const lab = typeAnchor(base, 'maxHr', 188, '2026-12-01', 'labtest', '2026-11-30')!;
    expect(sourceMaxPatch(lab, src(195), TODAY)).toBeUndefined();
  });

  it('voert een teruggezette waarde niet opnieuw door, een hogere wel', () => {
    const applied = sourceMaxPatch(base, src(193), TODAY)!;
    const back = backAnchor(applied, 'maxHr', TODAY)!;
    expect(back.heartRate.maxHr).toBe(190);
    expect(sourceMaxPatch(back, src(193), '2026-12-14')).toBeUndefined();
    expect(sourceMaxPatch(back, src(196), '2026-12-14')!.heartRate.maxHr).toBe(196);
  });

  it('onthoudt de doorgevoerde bronwaarde in een eigen veld, ook als het verloop zijn regel kwijt is', () => {
    const applied = sourceMaxPatch(base, src(193), TODAY)!;
    expect(applied.sourceMaxApplied).toEqual({ 'intervals.icu': 193 });
    const back = backAnchor(applied, 'maxHr', TODAY)!;
    // Het verloop is afgesneden: de auto-regel en de regel terug zijn weg, alleen het vaste veld is er nog.
    const cut = { heartRate: back.heartRate, heartRateHistory: [], sourceMaxApplied: applied.sourceMaxApplied };
    expect(sourceMaxPatch(cut, src(193), '2026-12-20')).toBeUndefined();
    expect(sourceMaxPatch({ ...cut, sourceMaxApplied: undefined }, src(193), '2026-12-20')).toBeDefined();
    expect(sourceMaxPatch(cut, src(196), '2026-12-20')!.sourceMaxApplied).toEqual({ 'intervals.icu': 196 });
  });

  it('komt ook niet terug als je er zelf een lager getal overheen typt', () => {
    const applied = sourceMaxPatch(base, src(193), TODAY)!;
    const typed = typeAnchor(applied, 'maxHr', 188, TODAY)!;
    expect(sourceMaxPatch(typed, src(193), '2026-12-14')).toBeUndefined();
  });

  it('de melding noemt oud en nieuw getal, bron en datum, en gaat weg na Begrepen of Terugzetten', () => {
    expect(maxNotice(base)).toBeUndefined();
    const applied = sourceMaxPatch(base, src(193), TODAY)!;
    const notice = maxNotice(applied)!;
    expect(notice.title).toBe('Maximale hartslag bijgesteld');
    expect(notice.line).toBe('Van 190 naar 193. Bron: intervals.icu, 13 december.');
    expect(notice.why).toContain('Je zones hangen aan je drempel en blijven gelijk.');
    expect(maxNotice({ ...applied, ...ackNotice(notice) })).toBeUndefined();
    const undone = undoMaxNotice(applied, notice, TODAY)!;
    expect(undone.heartRate.maxHr).toBe(190);
    expect(undone.heartRateHistory.at(-1)).toMatchObject({ field: 'maxHr', value: 190, back: true });
    expect(maxNotice(undone)).toBeUndefined();
    // Zonder drempel komen de zones uit het maximum: de zin zegt dat.
    const noLthr = sourceMaxPatch({ heartRate: { maxHr: 190 } }, src(193), TODAY)!;
    expect(maxNotice(noLthr)!.why).toContain('Je zones komen uit je maximum en schuiven mee.');
  });

  it('een getal dat je zelf typt geeft geen melding', () => {
    expect(maxNotice(typeAnchor(base, 'maxHr', 195, TODAY)!)).toBeUndefined();
  });
});

const morning = (daysAgo: number, bpm: number | undefined, id?: string): RecoveryMetric => {
  const date = addDays(TODAY, -daysAgo);
  return { id: id ?? `intervals.icu:${date}`, date, restingHeartRate: bpm, source: 'import' };
};
const mornings = (n: number, bpm: (i: number) => number): RecoveryMetric[] => Array.from({ length: n }, (_, i) => morning(i, bpm(i)));

describe('je rusthartslag uit je ochtenden', () => {
  it('is het midden van de dagen in vier weken, niet het gemiddelde', () => {
    const list = mornings(15, (i) => (i === 3 ? 80 : 50 + (i % 3)));
    expect(restFromMornings(list, TODAY)).toEqual({ days: 15, value: 51, lastDay: TODAY });
  });

  it('telt een dag met twee bronnen één keer, de eerste bron gaat voor', () => {
    const list = [...mornings(14, () => 50), ...Array.from({ length: 14 }, (_, i) => morning(i, 70, `health-connect:${addDays(TODAY, -i)}`))];
    expect(restFromMornings(list, TODAY)).toEqual({ days: 14, value: 50, lastDay: TODAY });
    // Andersom aangeleverd: dezelfde uitkomst.
    expect(restFromMornings([...list].reverse(), TODAY).value).toBe(50);
  });

  it('geeft niets onder de ondergrens en buiten het venster', () => {
    expect(restFromMornings(mornings(13, () => 50), TODAY)).toEqual({ days: 13, lastDay: TODAY });
    const old = Array.from({ length: 20 }, (_, i) => morning(28 + i, 50));
    expect(restFromMornings(old, TODAY)).toEqual({ days: 0 });
    expect(restFromMornings([...mornings(14, () => 50), morning(2, undefined, 'health-connect:x')], TODAY).days).toBe(14);
  });

  const rest = { days: 20, value: 52, lastDay: '2026-12-12' };

  it('vult een leeg veld en schrijft de bron en de meetdag in het verloop', () => {
    const patch = restPatch({ heartRate: { lthr: 170 } }, rest, TODAY)!;
    expect(patch.heartRate).toEqual({ lthr: 170, restingHr: 52 });
    expect(patch.heartRateHistory).toEqual([{ field: 'restingHr', value: 52, source: 'ochtenden', measuredOn: '2026-12-12', changedOn: TODAY, auto: true }]);
    expect(restState(patch)).toEqual({ kind: 'auto', value: 52 });
    expect(restLine(patch, rest, TODAY)).toBe('Het midden van je ochtenden in de vier weken tot 12 december, van gisteren.');
  });

  it('vervangt een oud getal zonder herkomst pas bij 2 slagen, met één tik terug', () => {
    expect(restPatch({ heartRate: { restingHr: 51 } }, rest, TODAY)).toBeUndefined();
    const patch = restPatch({ heartRate: { restingHr: 48 } }, rest, TODAY)!;
    expect(patch.heartRateHistory.map((e: AnchorEntry) => [e.value, e.source, !!e.baseline])).toEqual([[48, 'zelf', true], [52, 'ochtenden', false]]);
    const back = backRest(patch, rest, TODAY)!;
    expect(back.heartRate.restingHr).toBe(48);
    // Teruggezet is jouw keuze: de ochtenden van nu komen niet opnieuw.
    expect(restPatch(back, rest, '2026-12-14')).toBeUndefined();
  });

  it('doet niets bij Alleen tonen of Uit, zonder midden, of als het getal niet onder je drempel past', () => {
    expect(restPatch({ sourceAnchors: 'show' }, rest, TODAY)).toBeUndefined();
    expect(restPatch({ sourceAnchors: 'off' }, rest, TODAY)).toBeUndefined();
    expect(restPatch({}, { days: 5 }, TODAY)).toBeUndefined();
    expect(restPatch({ heartRate: { lthr: 100 } }, { days: 20, value: 105, lastDay: TODAY }, TODAY)).toBeUndefined();
  });

  it('een getal dat je typt gaat voor tot je ochtenden 3 slagen verschuiven of je Automatisch kiest', () => {
    const auto = restPatch({}, rest, TODAY)!;
    const typed = typeRest(auto, 47, rest, TODAY)!;
    expect(typed.heartRateHistory.at(-1)).toMatchObject({ value: 47, source: 'zelf', against: 52 });
    expect(restState(typed)).toEqual({ kind: 'manual', value: 47, ref: 52 });
    expect(restPatch(typed, rest, '2026-12-14')).toBeUndefined();
    expect(restPatch(typed, { ...rest, value: 54 }, '2026-12-20')).toBeUndefined();
    expect(restLine(typed, rest, TODAY)).toBe('Zelf ingevuld op 13 december, van vandaag. Je ochtenden wijzen op 52.');
    // De bron geeft een nieuwe regel na een zinnige afwijking.
    expect(restPatch(typed, { ...rest, value: 55 }, '2026-12-27')!.heartRate.restingHr).toBe(55);
    // Of je kiest zelf Automatisch.
    const again = restToAuto(typed, rest, TODAY)!;
    expect(again.heartRate.restingHr).toBe(52);
    expect(restState(again).kind).toBe('auto');
    expect(restToAuto(again, rest, TODAY)).toBeUndefined();
  });

  it('leegmaken zet hem terug op Automatisch, en de regel zegt het als er te weinig ochtenden zijn', () => {
    const cleared = typeRest(restPatch({}, rest, TODAY)!, undefined, rest, TODAY)!;
    expect(cleared.heartRate.restingHr).toBeUndefined();
    expect(restPatch(cleared, rest, TODAY)!.heartRate.restingHr).toBe(52);
    expect(restLine({}, { days: 9 }, TODAY)).toBe('Nog te weinig ochtenden voor een eigen getal: 9 van de 14 in vier weken.');
    expect(restLine({ sourceAnchors: 'show' }, rest, TODAY)).toBe('Je ochtenden wijzen op 52.');
    expect(restLine({ sourceAnchors: 'off' }, rest, TODAY)).toBeUndefined();
  });
});
