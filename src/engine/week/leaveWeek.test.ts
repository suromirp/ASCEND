import { describe, expect, it } from 'vitest';
import type { LeavePeriod } from '../../models/leave';
import { groupDaysByBand, leaveWeek, leavePeriodLine, describeBandRange, quietWordOn } from './leaveWeek';
import { weekDates } from '../../utils/dates';
import { noGymLine } from '../forge/exercises/noGymDetails';

// Two weeks from Monday the 2nd.
const WEEK1 = weekDates('2026-11-02');
const WEEK2 = weekDates('2026-11-09');
const noGym = (startDate: string, endDate: string, extra: Partial<LeavePeriod> = {}): LeavePeriod => ({ id: 'ng', kind: 'no_gym', startDate, endDate, noGym: { amount: 'light', strength: 'bodyweight', hills: true }, ...extra });
const holiday = (startDate: string, endDate: string, id = 'hol'): LeavePeriod => ({ id, kind: 'no_training', startDate, endDate });

describe('leaveWeek', () => {
  it('gives one band per period, above the first day, with all days under it', () => {
    const w = leaveWeek(WEEK1, [noGym('2026-11-04', '2026-11-07', { note: 'Bij de familie' })]);
    expect(w.bands).toHaveLength(1);
    expect(w.bands[0]).toMatchObject({ title: 'Zonder sportschool', range: 'Wo 4 t/m za 7', line: 'Lopen, eigen gewicht, rustig heuvels op', note: 'Bij de familie' });
    expect(w.bands[0].extent).toBeUndefined();
    expect([...w.bandAbove.keys()]).toEqual(['2026-11-04']);
    expect([...w.inBand]).toEqual(['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07']);
  });
  it('a day without training belongs to the band (inBand), a day outside the period does not', () => {
    const w = leaveWeek(WEEK1, [holiday('2026-11-05', '2026-11-05')]);
    expect(w.bands[0]).toMatchObject({ title: 'Vakantie', range: 'Do 5', line: 'Geen training' });
    expect(w.inBand.has('2026-11-04')).toBe(false);
    expect(w.inBand.has('2026-11-05')).toBe(true);
  });
  it('a period across the week boundary: in each week one band with the days of that week', () => {
    const p = noGym('2026-11-07', '2026-11-11');
    const a = leaveWeek(WEEK1, [p]);
    const b = leaveWeek(WEEK2, [p]);
    expect(a.bands).toHaveLength(1);
    expect(a.bands[0]).toMatchObject({ range: 'Za 7 t/m zo 8', extent: 'loopt door tot wo 11 nov' });
    expect(b.bands).toHaveLength(1);
    expect(b.bands[0]).toMatchObject({ range: 'Ma 9 t/m wo 11', extent: 'sinds za 7 nov' });
    expect(b.bandAbove.get('2026-11-09')).toBe(b.bands[0]);
  });
  it('a period right through a week has sinds and loopt door', () => {
    const w = leaveWeek(WEEK2, [holiday('2026-11-05', '2026-11-20')]);
    expect(w.bands[0].extent).toBe('sinds do 5 nov · loopt door tot vr 20 nov');
    expect(w.bands[0].dates).toEqual(WEEK2);
  });
  it('a week without a period has nothing, also not for the light days around a trek', () => {
    expect(leaveWeek(WEEK1, undefined).bands).toEqual([]);
    const trek: LeavePeriod = { id: 't', kind: 'trek', startDate: '2026-11-10', endDate: '2026-11-12', trek: { name: 'Weekend Ardennen', terrain: 'mountain', tent: false, importance: 'training' } };
    expect(leaveWeek(WEEK1, [trek]).inBand.size).toBe(0);
    const w = leaveWeek(WEEK2, [trek]);
    expect(w.quietWord.get('2026-11-10')).toBe('tochtdag');
    expect(leaveWeek(WEEK1, [holiday('2026-11-05', '2026-11-05')]).quietWord.get('2026-11-05')).toBe('vakantie');
    expect(leaveWeek(WEEK1, [noGym('2026-11-05', '2026-11-05')]).quietWord.get('2026-11-05')).toBe('vrij');
    expect(w.bands[0]).toMatchObject({ title: 'Weekend Ardennen', line: 'Wandelen met je rugzak', range: 'Di 10 t/m do 12' });
  });
  it('two periods next to each other each get a band; with overlap the strictest counts and the other falls into pieces', () => {
    const two = leaveWeek(WEEK1, [noGym('2026-11-02', '2026-11-03'), holiday('2026-11-05', '2026-11-06')]);
    expect(two.bands.map((b) => b.title)).toEqual(['Zonder sportschool', 'Vakantie']);
    const over = leaveWeek(WEEK1, [noGym('2026-11-02', '2026-11-08'), holiday('2026-11-04', '2026-11-05')]);
    expect(over.bands.map((b) => `${b.title} ${b.range}`)).toEqual(['Zonder sportschool Ma 2 t/m di 3', 'Vakantie Wo 4 t/m do 5', 'Zonder sportschool Vr 6 t/m zo 8']);
    expect(over.bands[2].extent).toBe('sinds ma 2 nov');
  });
  it('the rules per kind', () => {
    expect(leavePeriodLine({ id: 'f', kind: 'free_days', startDate: '2026-11-02', endDate: '2026-11-02' })).toBe('Extra tijd');
    expect(noGymLine({ noGym: { amount: 'normal', strength: 'drop', hills: false } })).toBe('Alleen lopen');
    expect(noGymLine({ noGym: { amount: 'normal', strength: 'drop', hills: true } })).toBe('Lopen, rustig heuvels op');
    expect(noGymLine({ noGym: { amount: 'normal', strength: 'bodyweight', hills: false } })).toBe('Lopen, eigen gewicht');
    expect(describeBandRange(['2026-11-02'])).toBe('Ma 2');
  });
});

describe('periodSpan', () => {
  it('says the days of the whole period in short', async () => {
    const { periodSpan } = await import('./leaveWeek');
    expect(periodSpan('2026-11-14', '2026-11-18')).toBe('14 t/m 18 nov');
    expect(periodSpan('2026-11-28', '2026-12-02')).toBe('28 nov t/m 2 dec');
    expect(periodSpan('2026-11-14', '2026-11-14')).toBe('14 nov');
  });
});

describe('leaveWeek: edge cases of vacation days', () => {
  it('two vacation days that do not follow each other are two rows', () => {
    const w = leaveWeek(WEEK1, [holiday('2026-11-03', '2026-11-03', 'a'), holiday('2026-11-06', '2026-11-07', 'b')]);
    expect(w.bands.map((b) => b.range)).toEqual(['Di 3', 'Vr 6 t/m za 7']);
  });
  it('across a month boundary it is one row, without a note the note stays empty', () => {
    const week = weekDates('2026-11-30');
    const w = leaveWeek(week, [holiday('2026-11-30', '2026-12-02')]);
    expect(w.bands).toHaveLength(1);
    expect(w.bands[0]).toMatchObject({ range: 'Ma 30 t/m wo 2', note: undefined });
  });
  it('a note of only spaces does not count, a long note stays whole (the row truncates)', () => {
    expect(leaveWeek(WEEK1, [{ ...holiday('2026-11-05', '2026-11-05'), note: '   ' }]).bands[0].note).toBeUndefined();
    const long = 'Naar de familie en dan nog een lange wandeling langs de kust met een tussenstop bij de vuurtoren';
    expect(leaveWeek(WEEK1, [{ ...holiday('2026-11-05', '2026-11-05'), note: long }]).bands[0].note).toBe(long);
  });
});

describe('the vacation panel: a day with vacation and training', () => {
  // A holiday from Thursday 5 to Saturday the 7th, with a training or a loose log on Friday the 6th.
  const w = leaveWeek(WEEK1, [holiday('2026-11-05', '2026-11-07')]);
  it('the day stays in the same panel as the rest of the vacation', () => {
    const groups = groupDaysByBand(WEEK1, w.bands);
    expect(groups.map((g) => g.dates.length)).toEqual([1, 1, 1, 3, 1]);
    expect(groups[3]).toMatchObject({ band: w.bands[0], dates: ['2026-11-05', '2026-11-06', '2026-11-07'] });
  });
  it('with a training only the training row is there, without "vakantie"; the days next to it stay quiet', () => {
    expect(quietWordOn(w, '2026-11-06', 1)).toBeUndefined();
    expect(quietWordOn(w, '2026-11-05', 0)).toBe('vakantie');
    expect(quietWordOn(w, '2026-11-07', 0)).toBe('vakantie');
  });
  it('a day outside the period never gets a quiet line', () => {
    expect(quietWordOn(w, '2026-11-04', 0)).toBeUndefined();
  });
});
