import { setPlanLeave } from '../week/leave';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { requiredSpacingDays, respectsHeavySpacing, withTestRestHours } from './scheduler';
import { proposeMove, proposeNoTimeToday, proposeSkip, skipSession, dayHasRoomFor } from './scheduleProposals';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { daysBetween } from '../../utils/dates';
import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import type { DailyTimeBudget } from '../../models/goalEngineConfig';

// These tests hold the present behaviour of the 48-hour cascade and of "geen tijd vandaag".

function template(id: string, type: SessionTemplate['type'] = 'strength'): SessionTemplate {
  return { id, name: id, type, durationVariants: { full: 60 } };
}

function session(id: string, templateId: string, scheduledDate: string, weekStartDate: string, status: PlannedSession['status'] = 'planned'): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate, status, order: 0 };
}

function templateWithProfile(id: string, type: SessionTemplate['type'], lowerBodyLoad: 'none' | 'light' | 'moderate' | 'heavy'): SessionTemplate {
  return { id, name: id, type, durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad, impact: 'moderate', eccentricLoad: 'light', intensity: 'moderate' } };
}

function log(overrides: Partial<SessionLog> & { plannedSessionId: string; completedDate: string }): SessionLog {
  return {
    id: `log-${overrides.plannedSessionId}`,
    templateId: 'tpl_x',
    type: 'strength',
    completedAt: `${overrides.completedDate}T10:00:00.000Z`,
    variant: 'full',
    durationMinutes: 60,
    source: 'manual',
    ...overrides,
  };
}

const templates = [
  template('tpl_lower_a'),
  template('tpl_lower_b'),
  template('tpl_bergconditie', 'hiking'),
  template('tpl_easy_run', 'cardio'),
  { ...templateWithProfile('tpl_hill_intervals', 'cardio', 'heavy'), pairingOverride: [{ withTemplateId: 'tpl_long_run', verdict: 'prefer' as const }] },
  templateWithProfile('tpl_long_run', 'hiking', 'heavy'),
];

const MON = '2026-09-07';
const TUE = '2026-09-08';
const WED = '2026-09-09';
const THU = '2026-09-10';
const FRI = '2026-09-11';
const SAT = '2026-09-12';
const SUN = '2026-09-13';

// Today is the Monday of the test week, so no day in it lies in the past.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${MON}T08:00:00`));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('proposeMove', () => {
  it('resolves with a single change when the target day has no leg-heavy conflict', () => {
    const week = [session('s1', 'tpl_easy_run', WED, MON)];
    const proposal = proposeMove(week, templates, 's1', FRI);
    expect(proposal.resolved).toBe(true);
    expect(proposal.changes).toEqual([{ sessionId: 's1', templateId: 'tpl_easy_run', templateName: 'tpl_easy_run', fromDate: WED, toDate: FRI }]);
    expect(proposal.reason).toBe('Geen conflicten gevonden.');
  });

  it('cascades a conflicting leg-heavy session to a later free day in the same week', () => {
    const week = [
      session('a', 'tpl_bergconditie', FRI, MON),
      session('b', 'tpl_lower_a', SUN, MON),
    ];
    // Right next to the Sunday of b.
    const proposal = proposeMove(week, templates, 'a', SAT);
    expect(proposal.resolved).toBe(true);
    expect(proposal.changes).toHaveLength(2);
    expect(proposal.changes[0]).toEqual({ sessionId: 'a', templateId: 'tpl_bergconditie', templateName: 'tpl_bergconditie', fromDate: FRI, toDate: SAT });
    // b must go to a free day at least two days from the new Saturday of a.
    expect(proposal.changes[1].sessionId).toBe('b');
    expect(proposal.changes[1].fromDate).toBe(SUN);
    expect(proposal.reason).toMatch(/schuift op/);
  });

  it('never lets the training that shifts along land on your holiday', () => {
    const week = [session('a', 'tpl_bergconditie', FRI, MON), session('b', 'tpl_lower_a', SUN, MON)];
    const to = proposeMove(week, templates, 'a', SAT).changes[1].toDate;
    setPlanLeave([{ id: 'v', kind: 'no_training', startDate: to, endDate: to }]);
    const during = proposeMove(week, templates, 'a', SAT).changes.slice(1);
    setPlanLeave(undefined);
    expect(during.map((c) => c.toDate)).not.toContain(to);
  });

  it('never pushes a walk of a trek aside', () => {
    const week = [session('a', 'tpl_lower_a', WED, MON), { ...session('b', 'tpl_bergconditie', SAT, MON), leave: { periodId: 't', role: 'placed' as const } }];
    setPlanLeave([{ id: 't', kind: 'trek', startDate: SAT, endDate: SAT }]);
    const on = proposeMove(week, templates, 'a', SAT);
    // The day after the trek asks as a light day, so nothing else is said.
    setPlanLeave([{ id: 't', kind: 'trek', startDate: TUE, endDate: WED }]);
    const near = proposeMove([{ ...week[1], scheduledDate: WED }, { ...week[0], scheduledDate: SUN }], templates, 'a', THU);
    setPlanLeave(undefined);
    expect(on).toMatchObject({ resolved: true, changes: [{ sessionId: 'a' }] });
    expect(on.changes).toHaveLength(1);
    expect(near.changes).toHaveLength(1);
  });

  // The 48 hours are a hard rule. Monday comes free but lies right before Tuesday, and every other day is too close
  // to another leg session, so the move comes back unresolved with a warning and never as a silent compromise.
  it('reports a clash as unresolved when no day keeps 48 hours from every other leg session', () => {
    const week = [
      session('a', 'tpl_lower_a', MON, MON),
      session('b', 'tpl_lower_b', WED, MON),
      session('c', 'tpl_bergconditie', FRI, MON),
      session('d', 'tpl_lower_a', SUN, MON),
    ];
    const proposal = proposeMove(week, templates, 'a', TUE);
    expect(proposal.resolved).toBe(false);
    expect(proposal.reason).toMatch(/Let op:/);
  });

  it('moves every clashing session, not just the first one', () => {
    const week = [
      session('x', 'tpl_lower_a', MON, MON),
      session('b', 'tpl_lower_b', WED, MON),
      session('c', 'tpl_bergconditie', FRI, MON),
    ];
    // Thursday lies between two leg sessions.
    const proposal = proposeMove(week, templates, 'x', THU);
    const moved = new Map(proposal.changes.map((c) => [c.sessionId, c.toDate]));
    expect(proposal.resolved).toBe(true);
    expect(moved.has('b') && moved.has('c')).toBe(true);
  });

  it('never flags the intentional hill-intervals + long-run weekend as a conflict, even though both are leg-heavy', () => {
    const week = [
      session('hills', 'tpl_hill_intervals', SAT, MON),
      session('run', 'tpl_long_run', FRI, MON),
    ];
    // Right next to the hills of Saturday.
    const proposal = proposeMove(week, templates, 'run', SUN);
    expect(proposal.resolved).toBe(true);
    // No cascade, because this pair is exempt.
    expect(proposal.changes).toHaveLength(1);
    expect(proposal.reason).toBe('Geen conflicten gevonden.');
  });

  it('still flags a conflict between an intentionally-paired template and an unrelated leg-heavy session', () => {
    const week = [
      session('hills', 'tpl_hill_intervals', SAT, MON),
      session('lower', 'tpl_lower_a', THU, MON),
    ];
    // Right next to the leg day of Thursday.
    const proposal = proposeMove(week, templates, 'hills', FRI);
    // The exemption does not hold for leg day A.
    expect(proposal.changes.length).toBeGreaterThan(1);
  });

  it('widens the minimum gap to 2 days when the earlier leg-heavy session was itself unusually heavy (logged RPE 9)', () => {
    const recentLogs = [log({ plannedSessionId: 'a', completedDate: MON, rpe: 9 })];

    // Tuesday is too close in any case. The real test is Wednesday: two days later is fine by the plain rule, but
    // not once Monday is known to have been unusually heavy.
    const week = [
      session('a', 'tpl_lower_a', MON, MON),
      session('c', 'tpl_lower_b', THU, MON),
    ];
    const withoutHeavyLog = proposeMove(week, templates, 'c', WED);
    // Two days later is fine by the plain rule.
    expect(withoutHeavyLog.resolved).toBe(true);

    const withHeavyLog = proposeMove(week, templates, 'c', WED, recentLogs);
    // The session of Monday is logged, so it is history: it stays and the move comes with a warning instead of a
    // cascade.
    expect(withHeavyLog.resolved).toBe(false);
    expect(withHeavyLog.changes).toHaveLength(1);
    // Logged today and not in the past, so "al gedaan" and not "al geweest".
    expect(withHeavyLog.reason).toMatch(/Die heb je al gedaan/);
    expect(withHeavyLog.short).toBe(`Dicht op ${templates.find((t) => t.id === 'tpl_lower_a')!.name}, liefst 48 uur ertussen.`);
  });

  it('says "al geweest" only when the day of the other training is past', () => {
    const recentLogs = [log({ plannedSessionId: 'a', completedDate: MON, rpe: 9 })];
    const week = [session('a', 'tpl_lower_a', MON, MON), session('c', 'tpl_lower_b', THU, MON)];
    expect(proposeMove(week, templates, 'c', WED, recentLogs, undefined, undefined, undefined, TUE).reason).toMatch(/Die is al geweest/);
    expect(proposeMove(week, templates, 'c', WED, recentLogs, undefined, undefined, undefined, MON).reason).not.toMatch(/al geweest/);
  });

  // A day that is already taken can become a candidate for the cascade once a time budget makes room for two.
  // Without a budget only Monday is free, right before the leg day of Tuesday, so there is no valid day.
  it('a DailyTimeBudget can open up the only day that keeps 48 hours', () => {
    const week = [
      session('a', 'tpl_lower_a', MON, MON),
      session('b', 'tpl_lower_b', WED, MON),
      // 60 minutes, so taken when there is no budget.
      session('busy', 'tpl_easy_run', THU, MON),
      session('fri_filler', 'tpl_easy_run', FRI, MON),
      session('sat_filler', 'tpl_easy_run', SAT, MON),
      session('sun_filler', 'tpl_easy_run', SUN, MON),
    ];

    const withoutBudget = proposeMove(week, templates, 'a', TUE);
    expect(withoutBudget.resolved).toBe(false);

    // 60 + 60 = 120, within the ceiling of 130.
    const thuBudget: Record<string, DailyTimeBudget> = { thu: { preferredMinutes: 90, softFlexMinutes: 40 } };
    const withBudget = proposeMove(week, templates, 'a', TUE, [], null, thuBudget, 'automatic');
    expect(withBudget.resolved).toBe(true);
    expect(withBudget.changes).toHaveLength(2);
    expect(withBudget.changes[1]).toMatchObject({ sessionId: 'b', fromDate: WED, toDate: THU });
  });
});

describe('proposeNoTimeToday', () => {
  it('moves today\'s sessions to the next free day this week', () => {
    const week = [session('s1', 'tpl_easy_run', WED, MON)];
    const proposals = proposeNoTimeToday(week, templates, WED);
    expect(proposals).toHaveLength(1);
    expect(proposals[0].resolved).toBe(true);
    expect(proposals[0].changes[0]).toMatchObject({ sessionId: 's1', fromDate: WED, toDate: THU });
  });

  it('falls back to a same-date skip marker when the week is fully booked', () => {
    const week = [MON, TUE, WED, THU, FRI, SAT, SUN].map((d, i) => session(`s${i}`, 'tpl_easy_run', d, MON));
    const proposals = proposeNoTimeToday(week, templates, WED);
    expect(proposals).toHaveLength(1);
    expect(proposals[0].resolved).toBe(false);
    expect(proposals[0].changes[0]).toMatchObject({ sessionId: 's2', fromDate: WED, toDate: WED });
    expect(proposals[0].reason).toMatch(/overgeslagen/);
  });

  it('ignores already-skipped sessions', () => {
    const week = [session('s1', 'tpl_easy_run', WED, MON, 'skipped')];
    expect(proposeNoTimeToday(week, templates, WED)).toEqual([]);
  });

  // A full week stays full only as long as no day has room in its budget; otherwise that day takes the session
  // instead of a skip.
  it('a DailyTimeBudget turns an otherwise fully-booked week into a resolved pairing instead of a skip', () => {
    const week = [MON, TUE, WED, THU, FRI, SAT, SUN].map((d, i) => session(`s${i}`, 'tpl_easy_run', d, MON));
    // 60 + 60 = 120, within the ceiling of 130.
    const friBudget: Record<string, DailyTimeBudget> = { fri: { preferredMinutes: 90, softFlexMinutes: 40 } };
    const proposals = proposeNoTimeToday(week, templates, WED, [], null, friBudget, 'automatic');
    expect(proposals).toHaveLength(1);
    expect(proposals[0].resolved).toBe(true);
    expect(proposals[0].changes[0]).toMatchObject({ sessionId: 's2', fromDate: WED, toDate: FRI });
  });
});

describe('skipSession', () => {
  it('sets status to skipped without touching other fields', () => {
    const s = session('s1', 'tpl_easy_run', WED, MON);
    expect(skipSession(s)).toEqual({ ...s, status: 'skipped' });
  });
});

describe('proposeSkip', () => {
  it('produces a same-date, resolved ScheduleProposal — the shape a skip is represented as', () => {
    const s = session('s1', 'tpl_easy_run', WED, MON);
    const proposal = proposeSkip(s, templates);
    expect(proposal.resolved).toBe(true);
    expect(proposal.changes).toEqual([{ sessionId: 's1', templateId: 'tpl_easy_run', templateName: 'tpl_easy_run', fromDate: WED, toDate: WED }]);
  });
});

describe('dayHasRoomFor', () => {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  function budget(overrides: Partial<DailyTimeBudget> = {}): Record<string, DailyTimeBudget> {
    return { wed: { preferredMinutes: 90, softFlexMinutes: 15, ...overrides } };
  }

  it('falls back to "only when genuinely empty" when no budget is configured for that weekday', () => {
    const week = [session('s1', 'tpl_easy_run', WED, MON)];
    expect(dayHasRoomFor(WED, template('tpl_upper_a'), week, templateById, null, undefined)).toBe(false);
    expect(dayHasRoomFor(WED, template('tpl_upper_a'), [], templateById, null, undefined)).toBe(true);
  });

  it('allows a second session when the combined duration fits the preferred+softFlex ceiling', () => {
    // 60 minutes.
    const week = [session('s1', 'tpl_easy_run', WED, MON)];
    // The candidate takes 60 minutes too, so 120 against a ceiling of 90 + 15 = 105.
    expect(dayHasRoomFor(WED, template('tpl_x'), week, templateById, null, budget())).toBe(false);
    // More flex covers it.
    expect(dayHasRoomFor(WED, template('tpl_x'), week, templateById, null, budget({ softFlexMinutes: 60 }))).toBe(true);
  });

  it('a hard maximum blocks placement even when the soft ceiling would allow it', () => {
    // 60 minutes.
    const week = [session('s1', 'tpl_easy_run', WED, MON)];
    expect(dayHasRoomFor(WED, template('tpl_x'), week, templateById, null, budget({ softFlexMinutes: 60, hardMaximumMinutes: 100 }))).toBe(false);
  });

  it("'never' hard-blocks any second session regardless of budget", () => {
    const week = [session('s1', 'tpl_easy_run', WED, MON)];
    expect(dayHasRoomFor(WED, template('tpl_x'), week, templateById, null, budget({ softFlexMinutes: 60 }), 'never')).toBe(false);
    expect(dayHasRoomFor(WED, template('tpl_x'), [], templateById, null, budget({ softFlexMinutes: 60 }), 'never')).toBe(true);
  });

  it("'only_if_useful' drops the soft-flex margin once a session already exists that day", () => {
    // 60 minutes.
    const week = [session('s1', 'tpl_easy_run', WED, MON)];
    // 60 + 60 = 120, which normally fits within 150.
    const b = budget({ preferredMinutes: 90, softFlexMinutes: 60 });
    expect(dayHasRoomFor(WED, template('tpl_x'), week, templateById, null, b, 'automatic')).toBe(true);
    // Now only the preferred 90 minutes count.
    expect(dayHasRoomFor(WED, template('tpl_x'), week, templateById, null, b, 'only_if_useful')).toBe(false);
  });

  it('an empty day still only needs to fit the candidate alone', () => {
    expect(dayHasRoomFor(WED, template('tpl_x'), [], templateById, null, budget({ preferredMinutes: 60, softFlexMinutes: 0 }))).toBe(true);
  });
});

// Heavy work for the same upper body muscles counts as a clash too.
describe('proposeMove — same heavy upper-body muscles', () => {
  const upper = (id: string): SessionTemplate => ({ id, name: id, type: 'strength', durationVariants: { full: 75 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy' } });
  const tpls = [upper('upper_a'), upper('upper_b'), template('tpl_easy_run', 'cardio')];

  it('flags Upper A moved next to Upper B and moves Upper B to a day with 48 hours in between', () => {
    const week = [session('a', 'upper_a', TUE, MON), session('b', 'upper_b', FRI, MON), session('r', 'tpl_easy_run', THU, MON)];
    const proposal = proposeMove(week, tpls, 'a', THU);
    expect(proposal.reason).not.toBe('Geen conflicten gevonden.');
    expect(proposal.reason).toMatch(/bovenlichaam/);
    const cascade = proposal.changes.find((c) => c.sessionId === 'b');
    expect(cascade).toBeDefined();
    expect(Math.abs(daysBetween(THU, cascade!.toDate))).toBeGreaterThanOrEqual(2);
  });

  // Today is Wednesday here, so the days before it are not free for the cascade.
  it('never cascades onto a day that has already passed', () => {
    vi.setSystemTime(new Date(`${WED}T08:00:00`));
    const week = [session('a', 'upper_a', TUE, MON), session('b', 'upper_b', FRI, MON), session('r', 'tpl_easy_run', THU, MON)];
    const proposal = proposeMove(week, tpls, 'a', THU);
    const cascade = proposal.changes.find((c) => c.sessionId === 'b');
    expect(cascade).toBeDefined();
    expect(cascade!.toDate >= WED).toBe(true);
    expect(Math.abs(daysBetween(THU, cascade!.toDate))).toBeGreaterThanOrEqual(2);
  });

  it('still finds no conflict when the upper days stay 48 hours apart', () => {
    const week = [session('a', 'upper_a', TUE, MON), session('b', 'upper_b', FRI, MON)];
    expect(proposeMove(week, tpls, 'a', WED).reason).toBe('Geen conflicten gevonden.');
  });
});

describe('a hard run after heavy leg strength', () => {
  const real = buildDefaultProgramData().templates;
  const byId = new Map(real.map((t) => [t.id, t]));
  const legs = [session('legs', 'tpl_lower_a', WED, MON)];
  const t = (id: string) => byId.get(id)!;

  it('keeps 48 hours after heavy legs for a tempo run or fartlek, 72 for a test; an easy run may follow the next day', () => {
    expect(respectsHeavySpacing(THU, t('tpl_tempo_run'), legs, byId)).toBe(false);
    expect(respectsHeavySpacing(FRI, t('tpl_tempo_run'), legs, byId)).toBe(true);
    expect(respectsHeavySpacing(THU, t('tpl_fartlek'), legs, byId)).toBe(false);
    expect(respectsHeavySpacing(FRI, t('tpl_test_run'), legs, byId)).toBe(false);
    expect(respectsHeavySpacing(SAT, t('tpl_test_run'), legs, byId)).toBe(true);
    expect(respectsHeavySpacing(THU, t('tpl_easy_run'), legs, byId)).toBe(true);
    // First the run and heavy legs the day after is fine.
    expect(respectsHeavySpacing(TUE, t('tpl_tempo_run'), legs, byId)).toBe(true);
  });
});

describe('the 5 km test needs fresh legs', () => {
  const real = buildDefaultProgramData().templates;
  const byId = new Map(real.map((t) => [t.id, t]));
  const t = (id: string) => byId.get(id)!;
  const hills = [session('hills', 'tpl_hill_intervals', SAT, MON)];

  it('not on the day of, or a day next to, hills, a tempo run or the long run; two days apart is fine', () => {
    expect(respectsHeavySpacing(SAT, t('tpl_test_run'), hills, byId)).toBe(false);
    expect(respectsHeavySpacing(FRI, t('tpl_test_run'), hills, byId)).toBe(false);
    expect(respectsHeavySpacing(SUN, t('tpl_test_run'), hills, byId)).toBe(false);
    expect(respectsHeavySpacing(THU, t('tpl_test_run'), hills, byId)).toBe(true);
    // An easy run next to the test is fine.
    expect(respectsHeavySpacing(FRI, t('tpl_test_run'), [session('easy', 'tpl_easy_run', SAT, MON)], byId)).toBe(true);
  });

  it('before the test the leg fatigue index decides, not a fixed number of days', () => {
    // A full leg day the day before is too heavy.
    expect(respectsHeavySpacing(THU, t('tpl_test_run'), [session('legs', 'tpl_lower_a', WED, MON)], byId)).toBe(false);
    // With "Rust voor een test" on 48 hours the index decides from two days before, and a short leg day or hills
    // alone are fresh enough. With the advice of 72 hours they are too close.
    const shortLegs = [{ ...session('legs', 'tpl_lower_a', '2026-09-08', MON), plannedMinutes: 45 }];
    const hillsMon = [session('x', 'tpl_hill_intervals', MON, MON)];
    withTestRestHours(48, () => {
      expect(respectsHeavySpacing(THU, t('tpl_test_run'), shortLegs, byId)).toBe(true);
      expect(respectsHeavySpacing(WED, t('tpl_test_run'), hillsMon, byId)).toBe(true);
    });
    expect(respectsHeavySpacing(THU, t('tpl_test_run'), shortLegs, byId)).toBe(false);
    expect(respectsHeavySpacing(WED, t('tpl_test_run'), hillsMon, byId)).toBe(false);
    // Hills on Saturday and the long run on Sunday: Monday is too heavy and Wednesday is fine.
    const weekend = [session('h', 'tpl_hill_intervals', '2026-09-05', '2026-08-31'), session('l', 'tpl_long_run', '2026-09-06', '2026-08-31')];
    expect(respectsHeavySpacing(MON, t('tpl_test_run'), weekend, byId)).toBe(false);
    expect(respectsHeavySpacing(WED, t('tpl_test_run'), weekend, byId)).toBe(true);
  });

  it('a Lower A placed right before an existing test is a conflict for that test', () => {
    const test = [session('test', 'tpl_test_run', THU, MON)];
    expect(respectsHeavySpacing(WED, t('tpl_lower_a'), test, byId)).toBe(false);
    expect(respectsHeavySpacing(MON, t('tpl_lower_a'), test, byId)).toBe(true);
  });
});

describe('requiredSpacingDays: an extra day only after what the plan did not ask for', () => {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const long: PlannedSession = { ...session('long', 'tpl_long_run', '2026-09-06', '2026-08-31'), plannedMinutes: 100 };
  const run = (id: string, date: string, minutes: number, km: number, extra: Partial<SessionLog> = {}) =>
    log({ plannedSessionId: id, completedDate: date, type: 'cardio', durationMinutes: minutes, cardioData: { distanceKm: km } as SessionLog['cardioData'], ...extra });
  const before = [run('a', '2026-08-30', 85, 12), run('b', '2026-08-23', 80, 11), run('c', '2026-08-16', 75, 10.5)];
  const days = (own: SessionLog, rows = [long]) => requiredSpacingDays('long', [own, ...before], rows, byId);

  it('your longest run, as long as it was planned, asks none', () => {
    expect(days(run('long', '2026-09-06', 100, 15))).toBe(1);
    expect(days(run('long', '2026-09-06', 109, 15))).toBe(1);
  });
  it('nor do more climb than before in the planned time', () => {
    const climb = (l: SessionLog, m: number): SessionLog => ({ ...l, cardioData: { ...l.cardioData!, elevationGainM: m } });
    const logs = [climb(run('long', '2026-09-06', 100, 12), 46), ...before.map((l) => climb(l, 40))];
    expect(requiredSpacingDays('long', logs, [long], byId)).toBe(1);
  });
  it('longer than planned does', () => {
    expect(days(run('long', '2026-09-06', 125, 18))).toBe(2);
  });
  it('as planned but at RPE 9 does', () => {
    expect(days(run('long', '2026-09-06', 100, 15, { rpe: 9 }))).toBe(2);
    expect(days(run('long', '2026-09-06', 100, 15, { rpe: 8 }))).toBe(1);
  });
  it('without the row nobody knows what was planned, so it does', () => {
    expect(days(run('long', '2026-09-06', 100, 15), [])).toBe(2);
  });
});
