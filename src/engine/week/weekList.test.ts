import { describe, expect, it } from 'vitest';
import type { Advice } from '../today/adviceShared';
import type { LeavePeriod } from '../../models/leave';
import { leaveRowSub, proposalRow, replanSub, REPLAN_SUB, seasonRow, weekBox, weekLoadRow, weekSkyLine, weekSoFarRow } from './weekList';

const advice = (id: string, title: string): Advice => ({ id, trigger: 'plan_update', ruleId: id, title, effect: '', why: '', priority: 1 });
const rest = advice('REST-PULL', 'Rustdag naar donderdag');
const extra = advice('EXTRA-SESSION', 'Een extra rustige loop');

describe('the one box above the days', () => {
  it('nothing to report: no box, the days sit directly under the sky', () => {
    expect(weekBox({ notice: false, rest: [], extra: [] })).toEqual({ box: null, waiting: [] });
  });

  it('Let op takes priority; a waiting proposal becomes a row Voorstel', () => {
    const r = weekBox({ notice: true, rest: [rest], extra: [extra] });
    expect(r.box).toEqual({ kind: 'notice' });
    expect(r.waiting.map((a) => a.id)).toEqual(['REST-PULL', 'EXTRA-SESSION']);
    expect(proposalRow(rest)).toEqual({ title: 'Voorstel', sub: 'Rustdag naar donderdag' });
  });

  it('without Let op the rest day gets the box and the extra session waits as a row; never two cards', () => {
    expect(weekBox({ notice: false, rest: [rest], extra: [extra] })).toEqual({ box: { kind: 'rest', advice: [rest] }, waiting: [extra] });
    expect(weekBox({ notice: false, rest: [], extra: [extra] })).toEqual({ box: { kind: 'extra', advice: [extra] }, waiting: [] });
  });
});

describe('the list below the days', () => {
  it('a rest week, skipped, repeated and a step behind; a normal week has no row', () => {
    expect(weekLoadRow({ rest: true, restSkipped: false, repeated: false, shifted: false })).toEqual({ title: 'Rustweek', sub: 'Minder uren, zo is je plan opgebouwd' });
    expect(weekLoadRow({ rest: true, restSkipped: true, repeated: false, shifted: false })?.title).toBe('Rustweek overgeslagen');
    expect(weekLoadRow({ rest: false, restSkipped: false, repeated: true, shifted: true })?.title).toBe('Deze week nog een keer');
    expect(weekLoadRow({ rest: false, restSkipped: false, repeated: false, shifted: true })?.title).toBe('Een stap achter');
    expect(weekLoadRow({ rest: false, restSkipped: false, repeated: false, shifted: false })).toBeUndefined();
  });

  it('the row to the review is named like the sheet: this week and a past week', () => {
    expect(weekSoFarRow({ current: true, done: 2, total: 5, doneMinutes: 64 })).toEqual({ title: 'Je week tot nu', sub: '2 van 5 gedaan · 1:04 uur' });
    expect(weekSoFarRow({ current: false, done: 0, total: 4, doneMinutes: 0 })).toEqual({ title: 'Je week', sub: '0 van 4 gedaan' });
  });

  it('a week without a programme or sessions says so in the sky', () => {
    expect(weekSkyLine('', 0)).toBe('Niets gepland deze week.');
    expect(weekSkyLine('Basisfase van 4 weken', 0)).toBe('Niets gepland deze week.');
    expect(weekSkyLine('Basisfase van 4 weken', 3)).toBe('Basisfase van 4 weken');
  });

  it('free days: the period that is running or comes first, otherwise Niets gepland', () => {
    const p = (id: string, startDate: string, endDate: string): LeavePeriod => ({ id, kind: 'no_training', startDate, endDate } as LeavePeriod);
    expect(leaveRowSub([], '2026-11-12')).toBe('Niets gepland');
    expect(leaveRowSub([p('oud', '2026-11-01', '2026-11-03')], '2026-11-12')).toBe('Niets gepland');
    expect(leaveRowSub([p('later', '2026-12-20', '2026-12-27'), p('nu', '2026-11-10', '2026-11-14')], '2026-11-12')).toMatch(/^Vakantie zonder training · 10/);
  });

  it('Week opnieuw plannen says why after a missed session', () => {
    expect(replanSub(0)).toBe(REPLAN_SUB);
    expect(replanSub(1)).toBe('Deze week 1 training gemist. Niet dubbel doen; zet de rest terug.');
    expect(replanSub(2)).toBe('Deze week 2 trainingen gemist. Niet dubbel doen; zet de rest terug.');
  });

  it('fixed words in sentence case', () => {
    expect(seasonRow(true)).toEqual({ title: 'Jaaroverzicht', sub: 'Alle weken tot je doel' });
    // Without a goal ahead it promises none.
    expect(seasonRow(false).sub).not.toContain('doel');
    expect(REPLAN_SUB).toBe('Zet de rest van je week terug naar het plan');
  });
});
