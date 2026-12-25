import { describe, expect, it } from 'vitest';
import { defaultOrder, resolveCardOrder } from '../today/cardOrder';
import { climbRowValue, descentRowValue, indexCheckValue, influenceRowShown, influenceRowValue, isDefaultStandingLayout, legDaysValue, legsFact, runRowValue, standingLayout, standingListRows, standingOrderFrom, standingSentenceShown, standingWarnings, zone2CardSentence } from './standingPage';
import { trendVerdict } from '../running/aerobicTrend';
import { standingLines } from '../today/yourDay';
import { LOAD_JUMP } from './standing';
import { weightCardOn } from '../body/weightCard';

describe('the saved order of rules and rows', () => {
  it('the default: Benen, Belasting, Ritme on top; Kracht, Lopen, Wat speelde er in the list', () => {
    expect(standingLayout(resolveCardOrder('stand', undefined))).toEqual({ lines: ['benen', 'belasting', 'ritme'], list: ['kracht', 'lopen', 'invloed'] });
  });

  it('a saved order from before the change keeps applying, without migration', () => {
    // As it stands in an older backup: Ritme still as "vier-regels", "Kracht" at the bottom.
    const saved = { stand: ['invloed', 'vier-regels', 'lopen', 'benen', 'belasting', 'kracht'] };
    expect(standingLayout(resolveCardOrder('stand', saved))).toEqual({ lines: ['ritme', 'benen', 'belasting'], list: ['invloed', 'lopen', 'kracht'] });
  });

  it('Terug naar standaard gives back the default rules and rows', () => {
    expect(standingLayout(defaultOrder('stand'))).toEqual(standingLayout(resolveCardOrder('stand', undefined)));
  });

  it('a damaged or half order still gives every rule and row exactly once', () => {
    const { lines, list } = standingLayout(resolveCardOrder('stand', { stand: ['lopen', 'lopen', 42, 'onbekend'] }));
    expect([...lines].sort()).toEqual(['belasting', 'benen', 'ritme']);
    expect([...list].sort()).toEqual(['invloed', 'kracht', 'lopen']);
  });
});

describe('the amber dot: the same limits as Stand and morgen on Vandaag', () => {
  const today = (legsLevel: number, doneRatio?: number) =>
    standingLines({ legsWord: 'x', legsLevel, load: doneRatio === undefined ? undefined : { doneRatio }, loadJump: LOAD_JUMP });

  it('fresh and in line: no dot', () => {
    expect(standingWarnings({ legsWord: 'Fris', legsLevel: 0, load: { doneRatio: 1 } })).toEqual({ benen: false, belasting: false, ritme: false });
  });

  it('tired legs: a dot at Benen, and on Vandaag too', () => {
    expect(standingWarnings({ legsWord: 'Vermoeid', legsLevel: 2 }).benen).toBe(true);
    expect(today(2).find((l) => l.key === 'legs')?.warn).toBe(true);
    // A little tired is no warning yet, in either place.
    expect(standingWarnings({ legsWord: 'Wat vermoeid', legsLevel: 1 }).benen).toBe(false);
    expect(today(1).find((l) => l.key === 'legs')?.warn).toBe(false);
  });

  it('a jump in load: a dot at Belasting just above LOAD_JUMP, just like the line Week on Vandaag', () => {
    for (const ratio of [LOAD_JUMP - 0.01, LOAD_JUMP, LOAD_JUMP + 0.01, 2]) {
      const onToday = today(0, ratio).some((l) => l.key === 'week' && l.warn);
      expect(standingWarnings({ legsWord: 'Fris', legsLevel: 0, load: { doneRatio: ratio } }).belasting).toBe(onToday);
    }
    expect(standingWarnings({ legsWord: 'Fris', legsLevel: 0, load: { doneRatio: LOAD_JUMP + 0.01 } }).belasting).toBe(true);
  });

  it('less than three weeks of data: no ratio, so no dot', () => {
    expect(standingWarnings({ legsWord: 'Fris', legsLevel: 0, load: undefined }).belasting).toBe(false);
  });

  it('Ritme never gets a dot: behind is a fact, not a warning', () => {
    expect(standingWarnings({ legsWord: 'Vermoeid', legsLevel: 2, load: { doneRatio: 3 } }).ritme).toBe(false);
  });
});

describe('the sentence below the title', () => {
  it('only without a single training or in a rest week', () => {
    expect(standingSentenceShown({ empty: false, restWeek: false })).toBe(false);
    expect(standingSentenceShown({ empty: true, restWeek: false })).toBe(true);
    expect(standingSentenceShown({ empty: false, restWeek: true })).toBe(true);
  });
});

describe('the list', () => {
  const forge = { off: false, line: '1 oefening ging omhoog in 8 weken' };
  const all = { order: ['kracht', 'lopen', 'invloed'] as const, forge, run: 'Klimmen, beter', influence: '3 redenen vastgelegd', weight: '78,4 kg, trend' };

  it('with a goal: Kracht, Lopen, Wat speelde er in the order, Gewicht at the bottom, no Je week', () => {
    expect(standingListRows({ ...all, order: [...all.order] }).map((r) => r.label)).toEqual(['Kracht', 'Lopen', 'Wat speelde er', 'Gewicht']);
  });

  it('without goal Je week is added as first row', () => {
    expect(standingListRows({ ...all, order: [...all.order], week: '40 van 150 minuten' })[0]).toEqual({ id: 'week', label: 'Je week', value: '40 van 150 minuten' });
  });

  it('an own order shifts the rows along', () => {
    expect(standingListRows({ ...all, order: ['invloed', 'kracht', 'lopen'] }).map((r) => r.id)).toEqual(['invloed', 'kracht', 'lopen', 'gewicht']);
  });

  it('Slaap has a fixed place between the list and Gewicht, amber only when short, and no row without value', () => {
    const rows = standingListRows({ ...all, order: [...all.order], sleep: { value: 'gemiddeld 6 u 10 in twee weken', warn: true } });
    expect(rows.map((r) => r.id)).toEqual(['kracht', 'lopen', 'invloed', 'slaap', 'gewicht']);
    expect(rows.find((r) => r.id === 'slaap')).toEqual({ id: 'slaap', label: 'Slaap', value: 'gemiddeld 6 u 10 in twee weken', warn: true });
    expect(standingListRows({ ...all, order: ['invloed', 'kracht', 'lopen'], sleep: { value: 'x', warn: false } }).map((r) => r.id)).toEqual(['invloed', 'kracht', 'lopen', 'slaap', 'gewicht']);
    expect(standingListRows({ ...all, order: [...all.order] }).some((r) => r.id === 'slaap')).toBe(false);
  });

  it('a setting off or nothing behind it: the row is not there', () => {
    const rows = standingListRows({ order: ['kracht', 'lopen', 'invloed'], forge });
    expect(rows.map((r) => r.id)).toEqual(['kracht']);
  });

  it('no training at all: only Kracht, so that Forge stays findable', () => {
    expect(standingListRows({ order: ['kracht', 'lopen', 'invloed'], forge: { off: false, line: 'Nog geen krachttrainingen ingelezen uit MacroFactor.' } })).toHaveLength(1);
  });

  it('Kracht meerekenen off: the row stays, with Aanzetten', () => {
    const [strength] = standingListRows({ order: ['kracht'], forge: { off: true, line: 'Kracht meerekenen staat uit.' } });
    expect(strength).toEqual({ id: 'kracht', label: 'Kracht', value: 'Kracht meerekenen staat uit', off: true });
  });

  it('Kracht in one line: only the first sentence of Forge', () => {
    const [strength] = standingListRows({ order: ['kracht'], forge: { off: false, line: '1 oefening ging omhoog in 8 weken. Voor je volgende training staat een voorstel klaar.' } });
    expect(strength.value).toBe('1 oefening ging omhoog in 8 weken');
  });

  it('Wat speelde er off in Instellingen: no row, also with reasons', () => {
    expect(influenceRowShown(false, 3, true)).toBe(false);
    expect(influenceRowShown(undefined, 3, false)).toBe(true);
    expect(influenceRowShown(true, 0, false)).toBe(false);
    expect(influenceRowShown(true, 0, true)).toBe(true);
  });

  it('Gewicht op Je stand off: no row', () => {
    const entries = [{ date: '2026-11-01', kg: 78.4 }, { date: '2026-11-08', kg: 78.1 }] as never;
    expect(weightCardOn(false, entries)).toBe(false);
  });

  it('the value of Lopen: the striking word, without Efficiëntie', () => {
    const rows = [
      { key: 'efficiency', title: 'Efficiëntie', word: 'Beter' },
      { key: 'longDays', title: 'Lange dagen', word: 'Normaal' },
      { key: 'climbing', title: 'Klimmen', word: 'Beter' },
    ];
    expect(runRowValue(rows, false)).toBe('Klimmen, beter');
    expect(runRowValue(rows.slice(0, 2), false)).toBe('Lange dagen, normaal');
    // Only efficiency has data, and that is on the card "Tempo bij zone 2" already.
    expect(runRowValue(rows.slice(0, 1), false)).toBeUndefined();
    expect(runRowValue([{ key: 'form', title: 'Loopvorm', word: 'Te weinig gegevens' }], true)).toBe('Tempo naast je test');
    expect(runRowValue([{ key: 'form', title: 'Loopvorm', word: 'Te weinig gegevens', points: [1] }], false)).toBe('Nog te weinig lopen voor een trend');
    expect(runRowValue([{ key: 'efficiency', title: 'Efficiëntie', word: 'Te weinig gegevens', points: [1] }], false)).toBeUndefined();
  });

  it('the value of Wat speelde er', () => {
    expect(influenceRowValue(1, 0)).toBe('1 reden vastgelegd');
    expect(influenceRowValue(3, 2)).toBe('3 redenen vastgelegd');
    expect(influenceRowValue(0, 2)).toBe('2 redenen met een uitkomst');
  });
});

describe('the order setting in two short lists (rules and rows)', () => {
  const STD = defaultOrder('stand');

  it('what you choose in the two lists becomes one saved order that gives back exactly those rules and rows', () => {
    const layout = { lines: ['ritme', 'benen', 'belasting'] as const, list: ['lopen', 'invloed', 'kracht'] as const };
    const order = standingOrderFrom({ lines: [...layout.lines], list: [...layout.list] });
    expect(standingLayout(resolveCardOrder('stand', { stand: order }))).toEqual({ lines: [...layout.lines], list: [...layout.list] });
    expect(isDefaultStandingLayout(order, STD)).toBe(false);
  });

  it('a saved order from before the change: in the two lists the rules and rows are as on Je stand', () => {
    const saved = resolveCardOrder('stand', { stand: ['invloed', 'vier-regels', 'lopen', 'benen', 'belasting', 'kracht'] });
    const layout = standingLayout(saved);
    expect(layout).toEqual({ lines: ['ritme', 'benen', 'belasting'], list: ['invloed', 'lopen', 'kracht'] });
    // Storing it again changes nothing in what you see.
    expect(standingLayout(resolveCardOrder('stand', { stand: standingOrderFrom(layout) }))).toEqual(layout);
  });

  it('an old order that only had Kracht among the rules is simply the default', () => {
    expect(isDefaultStandingLayout(['benen', 'kracht', 'belasting', 'ritme', 'lopen', 'invloed'], STD)).toBe(true);
    expect(isDefaultStandingLayout(standingOrderFrom(standingLayout(STD)), STD)).toBe(true);
  });

});

describe('the rules and rows on the screens', () => {
  it('Benen on top: what still lingers in words, never "index 0"', () => {
    expect(legsFact(0)).toBe('niets werkt nog door');
    expect(legsFact(1)).toBe('1 training werkt nog door');
    expect(legsFact(3)).toBe('3 trainingen werken nog door');
    expect(legsFact(0)).not.toMatch(/index/);
    // No training left, but soreness or pain was reported: the index is above 0.
    expect(legsFact(0, 8.5)).toBe('wat je meldde telt mee');
  });

  it('Beendagen: the heavy days in the calendar', () => {
    expect(legDaysValue([0, 1, 2, 0, 0, 0, 0])).toBe('geen zware dag in één week');
    expect(legDaysValue([...Array(28).fill(0), 3, 0, 4, 0, 0, 0, 0])).toBe('2 zware dagen in 5 weken');
    expect(legDaysValue([3, ...Array(13).fill(0)])).toBe('1 zware dag in 2 weken');
  });

  it('Index and your legs: only with measurements', () => {
    expect(indexCheckValue([])).toBeUndefined();
    expect(indexCheckValue([{ agrees: true }, { agrees: false }, { agrees: true }])).toBe('2 van 3 keer klopte het');
  });

  it('Bergaf: the last four weeks; without descent only when your goal asks downhill (without goal no row)', () => {
    const w = (m: number) => ({ metres: m });
    expect(descentRowValue([w(0), w(0), w(0)], false)).toBeUndefined();
    expect(descentRowValue([w(0), w(0), w(0)], true)).toBe('nog niets gemeten');
    expect(descentRowValue([w(400), w(0), w(0), w(0), w(0)], false)).toBe('niets in vier weken');
    expect(descentRowValue([w(400), w(120), w(0), w(200), w(0)], false)).toBe('320 m in vier weken');
  });

  it('Klimtempo: setting off is no row, otherwise the pace or that it is still coming', () => {
    expect(climbRowValue(undefined)).toBeUndefined();
    expect(climbRowValue({ state: 'notYet' })).toBe('nog te weinig klimmen');
    expect(climbRowValue({ state: 'enough', pace: { upMph: 412.4 } })).toBe('412 m per uur omhoog');
  });
});

describe('Tempo bij zone 2 on Je stand: at most one sentence', () => {
  const one = (t: string | undefined) => (t ?? '').split(/(?<=[.!?])\s+/).filter(Boolean).length;

  it('without judgement no sentence', () => {
    expect(zone2CardSentence(undefined, false)).toBeUndefined();
  });

  it('a first estimate: not the pace the heading already says, but when you see a change', () => {
    const v = trendVerdict({ statement: { kind: 'eerste-schatting', paceSec: 439, runs: 3 }, referenceHr: 150 } as never)!;
    const s = zone2CardSentence(v, true)!;
    expect(s.startsWith('Of het verandert, zie je na')).toBe(true);
    expect(s).not.toContain('7:19');
    expect(one(s)).toBe(1);
  });

  it('a verdict: the first sentence of the judgement', () => {
    expect(zone2CardSentence('Gelijk aan een maand geleden. Vooruitgang gaat in weken, niet per loop.', false)).toBe('Gelijk aan een maand geleden.');
    const s = zone2CardSentence('5 tot 9 s sneller per km dan een maand geleden, bij dezelfde hartslag. Dat past bij fitter worden.', false)!;
    expect(s).toBe('5 tot 9 s sneller per km dan een maand geleden, bij dezelfde hartslag.');
    expect(one(s)).toBe(1);
  });
});
