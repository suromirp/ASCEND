import { describe, expect, it } from 'vitest';
import {
  activeSeconds, breakAsPause, leftActiveSeconds, leftSession, leftSessionLines, longBreakMs, minutesPhrase, parkLeft, resolveLeftAfter, setsPhrase,
} from './forgeSession';

// Made-up times. The day in Amsterdam, whatever the time zone of the test machine, so that midnight and summer time
// are right.
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayOf = (ms: number) => fmt.format(ms);
const at = (iso: string) => Date.parse(iso);
const H = 3_600_000;
const MIN = 60_000;

describe('leftSession: when a running training becomes a draft', () => {
  // A Tuesday, 22:30 in Amsterdam.
  const start = at('2026-11-17T21:30:00Z');
  const s = { startedAt: start, pauses: [], lastActionAt: start + 20 * MIN };

  it('just keeps running within the limit and before midnight', () => {
    expect(leftSession(s, start + 60 * MIN, { afterHours: 12, dayOf })).toBeUndefined();
  });

  it('a night with the app open: after midnight with an hour of silence it is a draft', () => {
    const morning = at('2026-11-18T08:05:00Z');
    expect(leftSession(s, morning, { afterHours: 12, dayOf })).toEqual({ reason: 'nacht', lastActionAt: s.lastActionAt });
  });

  it('a late training that runs on past midnight keeps running (less than an hour quiet)', () => {
    // 23:50.
    const late = { startedAt: start, pauses: [], lastActionAt: at('2026-11-17T22:50:00Z') };
    // 00:20, 30 minutes silent.
    expect(leftSession(late, at('2026-11-17T23:20:00Z'), { afterHours: 12, dayOf })).toBeUndefined();
    // 00:51, 61 minutes silent.
    expect(leftSession(late, at('2026-11-17T23:51:00Z'), { afterHours: 12, dayOf })?.reason).toBe('nacht');
  });

  it('the limit in hours also counts on the same day, and 0 is only midnight', () => {
    // 07:30.
    const early = { startedAt: at('2026-11-18T06:00:00Z'), pauses: [], lastActionAt: at('2026-11-18T06:30:00Z') };
    // 20:00, 12.5 hours silent.
    const evening = at('2026-11-18T19:00:00Z');
    expect(leftSession(early, evening, { afterHours: 12, dayOf })?.reason).toBe('grens');
    expect(leftSession(early, evening, { afterHours: 0, dayOf })).toBeUndefined();
    expect(leftSession(early, at('2026-11-18T11:00:00Z'), { afterHours: 4, dayOf })?.reason).toBe('grens');
  });

  it('a paused training that you forgot also becomes a draft', () => {
    const paused = { startedAt: start, pauses: [{ from: start + 20 * MIN }], lastActionAt: start + 20 * MIN };
    expect(leftSession(paused, at('2026-11-18T08:05:00Z'), { afterHours: 12, dayOf })?.reason).toBe('nacht');
  });

  it('skipped in the planning is a draft after ten minutes of silence, even within the limit', () => {
    expect(leftSession(s, start + 30 * MIN, { afterHours: 12, dayOf, skipped: true })?.reason).toBe('overgeslagen');
  });

  it('skipped and then Verder: just running again, and only after ten minutes of silence a draft again', () => {
    const now = start + 30 * MIN;
    const parked = parkLeft(s, now);
    expect(leftSession(parked, now + MIN, { afterHours: 12, dayOf, skipped: true })).toBeUndefined();
    expect(leftSession(parked, now + 9 * MIN, { afterHours: 12, dayOf, skipped: true })).toBeUndefined();
    expect(leftSession(parked, now + 10 * MIN, { afterHours: 12, dayOf, skipped: true })?.reason).toBe('overgeslagen');
  });

  it('without lastActionAt the start counts', () => {
    const bare = { startedAt: start, pauses: [] };
    expect(leftSession(bare, start + 13 * H, { afterHours: 12, dayOf })?.lastActionAt).toBe(start);
  });

  it('winter time (25 October): the limit is real time, not the hands of the clock', () => {
    // The night summer time ends: 01:00 CEST is 23:00Z the day before and 12:30 CET is 11:30Z, so 12.5 real hours.
    const s2 = { startedAt: at('2026-10-24T22:30:00Z'), pauses: [], lastActionAt: at('2026-10-24T23:00:00Z') };
    // On the clock it is 01:00 to 12:30, 11.5 hours; in real time 12.5 hours.
    expect(leftSession(s2, at('2026-10-25T11:30:00Z'), { afterHours: 12, dayOf })?.reason).toBe('grens');
    // 10:59Z is 11:59 CET: almost 11 hours on the clock, 11 hours 59 in real time, so just within the limit.
    expect(leftSession(s2, at('2026-10-25T10:59:00Z'), { afterHours: 12, dayOf })).toBeUndefined();
  });

  it('winter time: midnight falls on the day in Amsterdam, not in UTC', () => {
    // 23:30 CEST on the Saturday is 21:30Z; 00:40 on Sunday is still CEST (22:40Z): 70 minutes silent, on a new day.
    const s3 = { startedAt: at('2026-10-24T21:00:00Z'), pauses: [], lastActionAt: at('2026-10-24T21:30:00Z') };
    expect(dayOf(at('2026-10-24T22:40:00Z'))).toBe('2026-10-25');
    expect(leftSession(s3, at('2026-10-24T22:40:00Z'), { afterHours: 12, dayOf })?.reason).toBe('nacht');
  });

  it('summer time (29 March): an hour less on the hands, the limit stays real time', () => {
    // Summer time starts: 01:30 CET is 00:30Z and 13:00 CEST is 11:00Z, so 10.5 real hours, 11.5 on the clock.
    const s4 = { startedAt: at('2026-03-29T00:00:00Z'), pauses: [], lastActionAt: at('2026-03-29T00:30:00Z') };
    expect(leftSession(s4, at('2026-03-29T11:00:00Z'), { afterHours: 12, dayOf })).toBeUndefined();
    expect(leftSession(s4, at('2026-03-29T12:31:00Z'), { afterHours: 12, dayOf })?.reason).toBe('grens');
  });
});

describe('the draft: the clock stands still at your last action, nothing is lost', () => {
  const start = at('2026-11-17T21:30:00Z');
  const s = { startedAt: start, pauses: [{ from: start + 10 * MIN, to: start + 15 * MIN }], lastActionAt: start + 40 * MIN };
  const morning = at('2026-11-18T08:05:00Z');

  it('leftActiveSeconds counts up to the last action, minus the pauses', () => {
    expect(leftActiveSeconds(s)).toBe(35 * 60);
    expect(activeSeconds(s, morning)).toBeGreaterThan(10 * 3600);
  });

  it('parkLeft (Verder, Afronden) turns the silence into a pause: the duration stays the time you trained', () => {
    const parked = parkLeft(s, morning);
    expect(activeSeconds(parked, morning)).toBe(35 * 60);
    expect(parked.lastActionAt).toBe(morning);
    // After that the clock runs as usual, and the long break asks nothing any more.
    expect(activeSeconds(parked, morning + 5 * MIN)).toBe(40 * 60);
    expect(longBreakMs(parked, morning + MIN, 45)).toBeUndefined();
    expect(parkLeft).toBe(breakAsPause);
  });

  it('after parking the session is no longer a draft', () => {
    expect(leftSession(parkLeft(s, morning), morning + MIN, { afterHours: 12, dayOf })).toBeUndefined();
  });

  it('a screen that stayed open overnight: the long interruption sees the silence without a return too', () => {
    // `useForgeClock` checks every minute with `longBreakMs`; this tests the rule itself.
    expect(longBreakMs(s, start + 40 * MIN + 46 * MIN, 45)).toBe(46 * MIN);
  });
});

describe('the setting and the sentences', () => {
  it('advice 12 hours, only valid values', () => {
    expect(resolveLeftAfter(undefined)).toBe(12);
    expect(resolveLeftAfter({ forgeLeftAfter: 0 })).toBe(0);
    expect(resolveLeftAfter({ forgeLeftAfter: 4 })).toBe(4);
    expect(resolveLeftAfter({ forgeLeftAfter: 7 })).toBe(12);
  });

  it('sets and minutes', () => {
    expect(setsPhrase(0)).toBe('geen sets');
    expect(setsPhrase(1)).toBe('1 set');
    expect(setsPhrase(3)).toBe('3 sets');
    expect(minutesPhrase(42 * 60)).toBe('42 min');
    expect(minutesPhrase(95 * 60)).toBe('1 uur 35 min');
    expect(minutesPhrase(120 * 60)).toBe('2 uur');
  });

  it('the dry fact first, and Verwijderen says what goes away', () => {
    const l = leftSessionLines({ name: 'Bovenlichaam A', doneSets: 3, activeSec: 35 * 60, when: 'gisteren om 23:10', reason: 'nacht' });
    expect(l.fact).toBe('Bovenlichaam A: 3 sets afgevinkt, 35 min getraind. Je laatste handeling was gisteren om 23:10.');
    expect(l.note).toBe('Hij staat als concept klaar. Er gaat niets weg tot je kiest.');
    expect(l.discard).toBe('3 sets en 35 min van gisteren gaan weg. Je logboek en je planning veranderen niet.');
    expect(leftSessionLines({ name: 'X', doneSets: 0, activeSec: 60, when: 'vandaag om 08:00' }).discard).toBe('Deze training van vandaag gaat weg. Je logboek en je planning veranderen niet.');
    expect(leftSessionLines({ name: 'X', doneSets: 2, activeSec: 60, when: 'di 17 nov om 22:30', reason: 'overgeslagen' }).note).toContain('overgeslagen');
  });

  it('no dashes in the sentences', () => {
    const l = leftSessionLines({ name: 'X', doneSets: 2, activeSec: 600, when: 'gisteren om 22:00', reason: 'grens' });
    for (const t of Object.values(l)) expect(t).not.toMatch(/[–—]/);
  });
});

describe('Afronden of a draft: honestly a short training', () => {
  it('3 sets after a night: the duration is the time you trained, and the verdict is a short training', async () => {
    const { buildDefaultProgramData } = await import('../../../data/defaultProgram');
    const { isShortTraining, SHORT_TRAINING_TEXT } = await import('../../today/shortTraining');
    const upper = buildDefaultProgramData().templates.find((x) => x.id === 'tpl_upper_a')!;
    const start = at('2026-11-17T21:30:00Z');
    const s = { startedAt: start, pauses: [], lastActionAt: start + 35 * MIN };
    const parked = parkLeft(s, at('2026-11-18T08:05:00Z'));
    // `FinishSheet` proposes the active time: 36 minutes, not the night.
    const minutes = Math.round(activeSeconds(parked, at('2026-11-18T08:06:00Z')) / 60);
    expect(minutes).toBe(36);
    const sets = [{ exerciseId: upper.exercises![0].id, exerciseName: 'x', sets: [1, 2, 3].map(() => ({ reps: 8, weightKg: 40 })) }];
    const log = { variant: 'full' as const, durationMinutes: minutes, completedDate: '2026-11-17', strengthData: sets, source: 'manual' as const };
    expect(isShortTraining(log, upper, null)).toBe(true);
    expect(SHORT_TRAINING_TEXT).toBe('Een korte training. Dat telt ook.');
  });
});

describe('repair round', () => {
  it('Verwijderen in two taps: the first asks, only the second removes', async () => {
    const { discardTap } = await import('./forgeSession');
    expect(discardTap('kiezen')).toEqual({ step: 'bevestigen', discard: false });
    expect(discardTap('bevestigen')).toEqual({ step: 'bevestigen', discard: true });
  });

  it('a skipped planned session is not dead: it becomes a draft, your sets stay', async () => {
    const { sessionIsDead } = await import('./forgeSession');
    const world = { plannedIds: new Set(['ps1']), loggedIds: new Set<string>(), templateIds: new Set(['tpl_upper_a']) };
    expect(sessionIsDead({ templateId: 'tpl_upper_a', plannedSessionId: 'ps1' }, world)).toBe(false);
  });

  it('Gedaan op: a training of yesterday gets the day of your last set, also planned; without a set planned keeps its day', async () => {
    const { finishDayDefault } = await import('./forgeSession');
    // A Tuesday, 23:10 in Amsterdam.
    const lastTickAt = at('2026-11-17T22:10:00Z');
    expect(finishDayDefault({ today: '2026-11-18', lastTickAt, dayOf })).toBe('2026-11-17');
    expect(finishDayDefault({ today: '2026-11-18', dayOf })).toBe('2026-11-18');
    expect(finishDayDefault({ today: '2026-11-17', lastTickAt, dayOf })).toBe('2026-11-17');
    // Outside the 60 days of the field: today.
    expect(finishDayDefault({ today: '2027-02-01', lastTickAt, dayOf })).toBe('2027-02-01');
    // Planned on Monday 16, done on Tuesday 17: the day of the last set, not the planned day.
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-16', lastTickAt, dayOf })).toBe('2026-11-17');
    // Planned on Wednesday 18 (today), already done on Tuesday 17: Tuesday.
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-18', lastTickAt, dayOf })).toBe('2026-11-17');
    // Without a ticked set (only marked as done), a day planned in the past stays.
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-16', dayOf })).toBe('2026-11-16');
  });

  it('Lange onderbreking: a closed sheet does not come back on the minute tick, but does on a return or a new silence', async () => {
    const { askBreakNow } = await import('./forgeSession');
    const last = at('2026-11-17T21:30:00Z');
    expect(askBreakNow({ gapMs: undefined, source: 'tik', lastActionAt: last })).toBe(false);
    expect(askBreakNow({ gapMs: 50 * MIN, source: 'tik', lastActionAt: last })).toBe(true);
    expect(askBreakNow({ gapMs: 51 * MIN, source: 'tik', lastActionAt: last, dismissedFor: last })).toBe(false);
    expect(askBreakNow({ gapMs: 90 * MIN, source: 'terug', lastActionAt: last, dismissedFor: last })).toBe(true);
    expect(askBreakNow({ gapMs: 46 * MIN, source: 'tik', lastActionAt: last + 60 * MIN, dismissedFor: last })).toBe(true);
  });

  it('the sentence for a training that is gone elsewhere: no dashes', async () => {
    const { SESSION_GONE_TEXT } = await import('./forgeSession');
    expect(SESSION_GONE_TEXT).toContain('niet meer');
    expect(SESSION_GONE_TEXT).not.toMatch(/[–—]/);
  });
});
