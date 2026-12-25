import { describe, it, expect } from 'vitest';
import type { RecoveryMetric } from '../../models/metrics';
import type { NightJudgment } from '../../models/checkIn';
import { addDays } from '../../utils/dates';
import { ignoredNightDates, isDoubtfulShortNight, judgmentFor, nightQuestionText, removeJudgment, shortSleepLabel, upsertJudgment, nightAskChoices, nightInfo, quietJudgeable } from './shortNight';
import { baselineValues, todayWellness, watchSummaryLine } from './wellnessCheck';
import { morningCardView, morningPrefill, reviseCheckInSleep } from './morningCard';

const TODAY = '2026-10-22';

function day(offset: number, extra: Partial<RecoveryMetric>): RecoveryMetric {
  const date = addDays(TODAY, offset);
  return { id: `r-${date}`, date, source: 'import', ...extra };
}

// Normal nights of 7 hours 20, with heart rate and HRV.
function ordinary(count = 10): RecoveryMetric[] {
  return Array.from({ length: count }, (_, i) => day(-(i + 1), { sleepMinutes: 440, sleepScore: 78, restingHeartRate: 52, hrv: 60 }));
}

const short = (minutes = 190): RecoveryMetric => day(0, { sleepMinutes: minutes, sleepScore: 35, restingHeartRate: 53, hrv: 30 });

describe('isDoubtfulShortNight', () => {
  it('below 4 hours is always doubtful, even without an own average', () => {
    expect(isDoubtfulShortNight(239, [])).toBe(true);
    expect(isDoubtfulShortNight(240, [])).toBe(false);
  });

  it('below half of your own average is doubtful, from 7 days', () => {
    const base = Array.from({ length: 7 }, () => 600);
    expect(isDoubtfulShortNight(299, base)).toBe(true);
    expect(isDoubtfulShortNight(300, base)).toBe(false);
  });

  it('with fewer than 7 days half of the average does not count', () => {
    const base = Array.from({ length: 6 }, () => 600);
    expect(isDoubtfulShortNight(290, base)).toBe(false);
  });
});

describe('teksten', () => {
  it('writes the duration short', () => {
    expect(shortSleepLabel(190)).toBe('3 u 10');
    expect(shortSleepLabel(180)).toBe('3 u');
    expect(shortSleepLabel(45)).toBe('45 min');
    expect(nightQuestionText(190)).toBe('Je horloge zag maar 3 u 10 slaap. Klopt dat?');
  });
});

describe('todayWellness with a short night', () => {
  const metrics = [...ordinary(), short()];

  it('without the option (as before): let op and a suggested slecht', () => {
    const r = todayWellness(TODAY, metrics)!;
    expect(r.night).toBeUndefined();
    expect(r.lines.find((l) => l.key === 'sleep')!.tone).toBe('attention');
    expect(r.suggestedSleep).toBe('slecht');
  });

  it('without a judgment: a question, no let op and no proposal', () => {
    const r = todayWellness(TODAY, metrics, { ask: true, judgments: [] })!;
    expect(r.night).toMatchObject({ state: 'ask', minutes: 190 });
    expect(r.lines.find((l) => l.key === 'sleep')!.tone).toBe('normal');
    expect(r.suggestedSleep).toBeUndefined();
    expect(morningPrefill({ legIndex: undefined, reading: r }).sleep).toBeUndefined();
  });

  it('an ordinary night gives no question', () => {
    const r = todayWellness(TODAY, [...ordinary(), day(0, { sleepMinutes: 400, sleepScore: 70, restingHeartRate: 52, hrv: 60 })], { ask: true, judgments: [] })!;
    expect(r.night).toBeUndefined();
  });

  it('correct: the night simply counts, with the ordinary rule and the proposal', () => {
    const r = todayWellness(TODAY, metrics, { ask: true, judgments: [{ date: TODAY, verdict: 'klopt' }] })!;
    expect(r.night?.state).toBe('klopt');
    expect(r.lines.find((l) => l.key === 'sleep')!.tone).toBe('attention');
    expect(r.suggestedSleep).toBe('slecht');
  });

  it('badly measured: no let op, no proposal, the HRV not as a concern', () => {
    const r = todayWellness(TODAY, metrics, { ask: true, judgments: [{ date: TODAY, verdict: 'niet_goed' }] })!;
    expect(r.night?.state).toBe('ignored');
    expect(r.lines.find((l) => l.key === 'sleep')!.tone).toBe('normal');
    expect(r.lines.find((l) => l.key === 'hrv')!.tone).toBe('normal');
    expect(r.suggestedSleep).toBeUndefined();
    expect(r.suggestedEnergy).toBeUndefined();
  });

  it('an own estimate becomes the proposal, with source filled in by yourself', () => {
    const r = todayWellness(TODAY, metrics, { ask: true, judgments: [{ date: TODAY, verdict: 'niet_goed', hours: 7 }] })!;
    expect(r.suggestedSleep).toBe('goed');
    expect(r.suggestedSleepFrom).toBe('zelf');
    expect(morningPrefill({ legIndex: undefined, reading: r }).sleep).toEqual({ value: 'goed', from: 'zelf' });
    const five = todayWellness(TODAY, metrics, { ask: true, judgments: [{ date: TODAY, verdict: 'niet_goed', hours: 5 }] })!;
    expect(five.suggestedSleep).toBe('matig');
  });

  it('Weet ik niet: ignored without a proposal', () => {
    const r = todayWellness(TODAY, metrics, { ask: true, judgments: [{ date: TODAY, verdict: 'niet_goed', hoursSkipped: true }] })!;
    expect(r.night).toMatchObject({ state: 'ignored', hoursSkipped: true });
    expect(r.suggestedSleep).toBeUndefined();
  });

  it('off: everything as before, also with a judgment in storage', () => {
    const r = todayWellness(TODAY, metrics, { ask: false, judgments: [{ date: TODAY, verdict: 'niet_goed', hours: 8 }] })!;
    expect(r.night).toBeUndefined();
    expect(r.suggestedSleep).toBe('slecht');
    expect(r.lines.find((l) => l.key === 'sleep')!.tone).toBe('attention');
  });

  it('no sleep in the record: no question', () => {
    const r = todayWellness(TODAY, [...ordinary(), day(0, { restingHeartRate: 52 })], { ask: true, judgments: [] })!;
    expect(r.night).toBeUndefined();
  });

  it('much shorter than your own average is also a question', () => {
    const long = Array.from({ length: 10 }, (_, i) => day(-(i + 1), { sleepMinutes: 600 }));
    const r = todayWellness(TODAY, [...long, day(0, { sleepMinutes: 290 })], { ask: true, judgments: [] })!;
    expect(r.night?.state).toBe('ask');
  });
});

describe('own averages', () => {
  const judgments: NightJudgment[] = [{ date: addDays(TODAY, -2), verdict: 'niet_goed' }, { date: addDays(TODAY, -3), verdict: 'klopt' }];
  const metrics = [day(-2, { sleepMinutes: 100, hrv: 20, restingHeartRate: 70 }), ...ordinary().filter((m) => m.date !== addDays(TODAY, -2))];

  it('sleep duration and HRV of an ignored night do not count, resting heart rate does', () => {
    const skip = ignoredNightDates(judgments);
    expect([...skip]).toEqual([addDays(TODAY, -2)]);
    expect(baselineValues(TODAY, metrics, (m) => m.sleepMinutes)).toContain(100);
    expect(baselineValues(TODAY, metrics, (m) => m.sleepMinutes, skip)).not.toContain(100);
    expect(baselineValues(TODAY, metrics, (m) => m.hrv, skip)).not.toContain(20);
    expect(baselineValues(TODAY, metrics, (m) => m.restingHeartRate)).toContain(70);
  });

  it('an ignored night does not lower the average of the days after it', () => {
    const today = day(0, { sleepMinutes: 420, sleepScore: 75, restingHeartRate: 52, hrv: 60 });
    const withIt = todayWellness(TODAY, [...metrics, today], { ask: true, judgments: [] })!;
    const without = todayWellness(TODAY, [...metrics, today], { ask: true, judgments })!;
    const note = (r: typeof withIt) => r.lines.find((l) => l.key === 'sleep')!.note;
    expect(note(withIt)).not.toBe(note(without));
    expect(note(without)).toContain('7 uur 20');
  });

  it('off, the ignored night simply counts', () => {
    const today = day(0, { sleepMinutes: 420, sleepScore: 75, restingHeartRate: 52, hrv: 60 });
    const off = todayWellness(TODAY, [...metrics, today], { ask: false, judgments })!;
    expect(off.lines.find((l) => l.key === 'sleep')!.note).not.toContain('7 uur 20');
  });
});

describe('keeping judgments', () => {
  it('puts a judgment per date and takes it away', () => {
    const a = upsertJudgment([], { date: '2026-10-22', verdict: 'klopt' });
    const b = upsertJudgment(a, { date: '2026-10-22', verdict: 'niet_goed', hours: 6 });
    expect(b).toEqual([{ date: '2026-10-22', verdict: 'niet_goed', hours: 6 }]);
    expect(judgmentFor('2026-10-22', b)?.hours).toBe(6);
    expect(judgmentFor('2026-10-21', b)).toBeUndefined();
    expect(removeJudgment(b, '2026-10-22')).toEqual([]);
  });

  it('keeps the last 120 days', () => {
    let list: NightJudgment[] = [];
    for (let i = 0; i < 130; i++) list = upsertJudgment(list, { date: addDays('2026-01-01', i), verdict: 'klopt' });
    expect(list).toHaveLength(120);
    expect(list[0].date).toBe(addDays('2026-01-01', 10));
  });
});

describe('a judgment applies to the numbers you saw', () => {
  const notGood: NightJudgment = { date: TODAY, verdict: 'niet_goed', minutes: 190 };

  it('when the rest of the night comes in later, the judgment lapses', () => {
    const later = [...ordinary(), day(0, { sleepMinutes: 420, sleepScore: 75, restingHeartRate: 52, hrv: 60 })];
    const r = todayWellness(TODAY, later, { ask: true, judgments: [notGood] })!;
    expect(r.night).toBeUndefined();
    expect(r.suggestedSleep).toBe('goed');
  });

  it('a lapsed judgment counts the night again in the baseline of the days after it', () => {
    const tomorrow = addDays(TODAY, 1);
    const metrics = [...ordinary(), day(0, { sleepMinutes: 420, hrv: 60 })];
    expect(ignoredNightDates([notGood], metrics).has(TODAY)).toBe(false);
    expect(baselineValues(tomorrow, metrics, (m) => m.sleepMinutes, ignoredNightDates([notGood], metrics))).toContain(420);
    const same = [...ordinary(), short()];
    expect(ignoredNightDates([notGood], same).has(TODAY)).toBe(true);
  });

  it('if the night is still doubtful, the question follows again', () => {
    const r = todayWellness(TODAY, [...ordinary(), short(200)], { ask: true, judgments: [notGood] })!;
    expect(r.night?.state).toBe('ask');
  });

  it('a Klopt also applies only to the same minutes', () => {
    expect(nightInfo(190, [], { date: TODAY, verdict: 'klopt', minutes: 190 })?.state).toBe('klopt');
    expect(nightInfo(200, [], { date: TODAY, verdict: 'klopt', minutes: 190 })?.state).toBe('ask');
  });

  it('an old judgment without minutes applies as before', () => {
    const r = todayWellness(TODAY, [...ordinary(), short(200)], { ask: true, judgments: [{ date: TODAY, verdict: 'niet_goed' }] })!;
    expect(r.night?.state).toBe('ignored');
  });
});

describe('an ignored night on the card', () => {
  const metrics = [...ordinary(), short()];
  const ignored = (extra: Partial<NightJudgment> = {}) => todayWellness(TODAY, metrics, { ask: true, judgments: [{ date: TODAY, verdict: 'niet_goed', minutes: 190, ...extra }] })!;

  it('the HRV line says that the night does not count', () => {
    const hrv = ignored().lines.find((l) => l.key === 'hrv')!;
    expect(hrv.tone).toBe('normal');
    expect(hrv.note).toBe('Deze nacht telt niet mee.');
  });

  it('with an own estimate the sleep is self and the subheading is absent when only that is there', () => {
    const v = morningCardView(ignored({ hours: 7 }));
    expect(v.stats.map((s) => s.label)).toEqual(['Slaap, zelf', 'Rusthart', 'HRV']);
    expect(v.heading).toBe('horloge en zelf');
  });

  it('without an estimate the sleep is missing and everything there comes from the watch', () => {
    const v = morningCardView(ignored({ hoursSkipped: true }), {});
    expect(v.stats.map((s) => s.label)).toEqual(['Rusthart', 'HRV']);
    expect(v.heading).toBe('van je horloge');
  });

  it('the line without numbers does not show the measured sleep', () => {
    const only = todayWellness(TODAY, [...ordinary().map((m) => ({ ...m, restingHeartRate: undefined, hrv: undefined })), day(0, { sleepMinutes: 190 })], { ask: true, judgments: [{ date: TODAY, verdict: 'niet_goed', hoursSkipped: true, minutes: 190 }] })!;
    expect(watchSummaryLine(only)).toBe('');
    expect(morningCardView(only, { linked: true }).line).toBe('');
    expect(watchSummaryLine(ignored({ hoursSkipped: true }))).not.toMatch(/3 uur/);
    expect(watchSummaryLine(ignored({ hoursSkipped: true }))).not.toMatch(/Geen slaap/);
  });

  it('an ordinary night stays from the watch', () => {
    const v = morningCardView(todayWellness(TODAY, [...ordinary(), day(0, { sleepMinutes: 420, restingHeartRate: 52, hrv: 60 })], { ask: true, judgments: [] }));
    expect(v.heading).toBe('van je horloge');
    expect(v.stats[0]).toMatchObject({ label: 'Slaap', value: '7:00' });
  });

  it('every number knows which watch number it is, for the word of the morning rule', () => {
    const v = morningCardView(todayWellness(TODAY, [...ordinary(), day(0, { sleepMinutes: 420, restingHeartRate: 52, hrv: 60 })], { ask: true, judgments: [] }));
    expect(v.stats.map((s) => s.key)).toEqual(['sleep', 'restingHeartRate', 'hrv']);
    expect(morningCardView(ignored({ hours: 7 })).stats[0]).toMatchObject({ key: 'sleep', from: 'zelf' });
  });
});

describe('the sleep answer follows your judgment as long as you did not choose it yourself', () => {
  const saved = { date: TODAY, legs: 'fris' as const, sleep: 'slecht' as const, sleepSuggested: true };

  it('Niet goed gemeten with 7 hours sets the answer to goed', () => {
    expect(reviseCheckInSleep(saved, { verdict: 'niet_goed', hours: 7 }).sleep).toBe('goed');
  });

  it('without an estimate or after undoing the proposal disappears', () => {
    expect(reviseCheckInSleep(saved, { verdict: 'niet_goed', hoursSkipped: true } as never).sleep).toBeUndefined();
    const undone = reviseCheckInSleep(saved, null);
    expect(undone.sleep).toBeUndefined();
    expect(undone.sleepSuggested).toBe(true);
  });

  it('what you chose yourself stays, and Klopt changes nothing', () => {
    const own = { date: TODAY, sleep: 'matig' as const };
    expect(reviseCheckInSleep(own, { verdict: 'niet_goed', hours: 8 })).toBe(own);
    expect(reviseCheckInSleep(saved, { verdict: 'klopt' })).toBe(saved);
  });
});

describe('quiet way to "Niet goed gemeten"', () => {
  // 4:05 of sleep: just above the limit of 4 hours, so the app asks nothing.
  const almost = (): RecoveryMetric => day(0, { sleepMinutes: 245, sleepScore: 60, restingHeartRate: 47, hrv: 75 });

  it('the app does not ask about a night without doubt, but it can be judged', () => {
    const reading = todayWellness(TODAY, [...ordinary(), almost()], { ask: true, judgments: [] });
    expect(reading?.night).toBeUndefined();
    expect(reading?.judgeable).toEqual({ state: 'ask', minutes: 245 });
    expect(quietJudgeable(reading)).toEqual({ state: 'ask', minutes: 245 });
  });

  it('with the setting off there is no quiet way', () => {
    expect(todayWellness(TODAY, [...ordinary(), almost()], { ask: false })?.judgeable).toBeUndefined();
  });

  it('without sleep there is nothing to judge', () => {
    const reading = todayWellness(TODAY, [...ordinary(), day(0, { restingHeartRate: 50, hrv: 60 })], { ask: true, judgments: [] });
    expect(reading?.judgeable).toBeUndefined();
  });

  it('the question below 4 hours stays as it was and the quiet way then does nothing extra', () => {
    const reading = todayWellness(TODAY, [...ordinary(), short(190)], { ask: true, judgments: [] });
    expect(reading?.night?.state).toBe('ask');
    expect(quietJudgeable(reading)).toBeUndefined();
  });

  it('a judgment on a night that is not doubtful is kept and read', () => {
    const judgments = upsertJudgment([], { date: TODAY, verdict: 'niet_goed', minutes: 245, hours: 7 });
    expect(judgmentFor(TODAY, judgments)?.hours).toBe(7);
    const reading = todayWellness(TODAY, [...ordinary(), almost()], { ask: true, judgments });
    expect(reading?.night).toMatchObject({ state: 'ignored', minutes: 245, hours: 7 });
    expect(quietJudgeable(reading)).toBeUndefined();
    expect(reading?.lines.find((l) => l.key === 'sleep')?.value).toBe('4 uur 5');
  });

  it('that night then does not count in the averages of the days after it', () => {
    const judgments = upsertJudgment([], { date: TODAY, verdict: 'niet_goed', minutes: 245 });
    const metrics = [...ordinary(), almost()];
    expect(ignoredNightDates(judgments, metrics).has(TODAY)).toBe(true);
    const tomorrow = addDays(TODAY, 1);
    expect(baselineValues(tomorrow, metrics, (m) => m.sleepMinutes, ignoredNightDates(judgments, metrics))).not.toContain(245);
    expect(baselineValues(tomorrow, metrics, (m) => m.sleepMinutes)).toContain(245);
  });

  it('Klopt for an ordinary night lets it count and can be reverted', () => {
    const judgments = upsertJudgment([], { date: TODAY, verdict: 'klopt', minutes: 245 });
    expect(todayWellness(TODAY, [...ordinary(), almost()], { ask: true, judgments })?.night?.state).toBe('klopt');
    expect(ignoredNightDates(judgments).size).toBe(0);
    const undone = removeJudgment(judgments, TODAY);
    expect(todayWellness(TODAY, [...ordinary(), almost()], { ask: true, judgments: undone })?.night).toBeUndefined();
  });

  it('the question for a quiet night does not say "maar"', () => {
    expect(nightQuestionText(245, true)).toBe('Je horloge zag 4 u 5 slaap. Was het meer?');
    expect(nightQuestionText(190)).toBe('Je horloge zag maar 3 u 10 slaap. Klopt dat?');
  });

  it('a quiet question does not store a klopt', () => {
    expect(nightAskChoices(true)).toEqual(['niet_goed']);
    expect(nightAskChoices(false)).toEqual(['klopt', 'niet_goed']);
  });

  it('a judgment lapses when the watch later shows other minutes', () => {
    const judgments = upsertJudgment([], { date: TODAY, verdict: 'niet_goed', minutes: 245 });
    const later = day(0, { sleepMinutes: 400, restingHeartRate: 47, hrv: 75 });
    expect(todayWellness(TODAY, [...ordinary(), later], { ask: true, judgments })?.night).toBeUndefined();
  });
});
