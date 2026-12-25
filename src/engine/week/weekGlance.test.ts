import { describe, expect, it } from 'vitest';
import { attentionLines, nextWeekLine, sportLines, weekCountLine } from './weekGlance';
import { buildWeekReview, type WeekReview } from './weekReview';
import { weekNameAt } from './weekLabel';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { PlanChangeProposal } from '../../models/planChange';

const { templates } = buildDefaultProgramData();
// The first phase has four weeks, and week 4 is the rest week.
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }, { id: 'phase_2', name: 'OPBOUW', order: 2, weekCount: 4 }] };
const ps = (id: string, templateId: string, date: string, weekStartDate: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate, status: 'planned', order: 0 });
const log = (plannedSessionId: string, templateId: string, date: string, durationMinutes = 64): SessionLog => ({
  id: `l-${plannedSessionId}`, plannedSessionId, templateId, type: templates.find((t) => t.id === templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes, source: 'manual',
});
const weekOf = (monday: string, prefix: string): PlannedSession[] => {
  const d = (n: number) => { const x = new Date(`${monday}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  return [ps(`${prefix}ua`, 'tpl_upper_a', d(1), monday), ps(`${prefix}la`, 'tpl_lower_a', d(2), monday), ps(`${prefix}lr`, 'tpl_long_run', d(6), monday)];
};
const review = (weekStart: string, plannedSessions: PlannedSession[], logs: SessionLog[], asOf: string, extra: Partial<Parameters<typeof buildWeekReview>[0]> = {}): WeekReview =>
  buildWeekReview({ weekStart, plannedSessions, logs, templates, program, planChangeLog: [], asOf, ...extra })!;

describe('the line under the days', () => {
  it('a running week: only done and the time, without "hard" and without what is still there today', () => {
    const W = '2026-10-05';
    const r = review(W, weekOf(W, 'a'), [log('aua', 'tpl_upper_a', '2026-10-06')], '2026-10-07');
    expect(weekCountLine(r)).toBe('1 gedaan · 1:04 uur');
    expect(weekCountLine(r)).not.toMatch(/hard|vandaag/);
  });

  it('a finished week: "x van y gedaan"', () => {
    const W = '2026-10-05';
    const r = review(W, weekOf(W, 'a'), [log('aua', 'tpl_upper_a', '2026-10-06'), log('ala', 'tpl_lower_a', '2026-10-07')], '2026-10-14');
    expect(weekCountLine(r)).toBe('2 van 3 gedaan · 2:08 uur');
  });

  it('an empty finished week keeps the existing sentence', () => {
    const W = '2026-10-05';
    expect(weekCountLine(review(W, weekOf(W, 'a'), [], '2026-10-14'))).toBe('Geen trainingen deze week. Volgende week volgt het plan.');
  });
});

describe('a loose training next to done', () => {
  const W = '2026-10-05';

  it('only a loose training: it says so with its word, with the time', () => {
    const loose: SessionLog = { ...log('x', 'tpl_easy_run', '2026-10-05', 56), plannedSessionId: undefined };
    const r = review(W, weekOf(W, 'a'), [loose], '2026-10-07');
    expect(r.done).toBe(0);
    expect(r.extraLogged).toBe(1);
    expect(weekCountLine(r)).toBe('0 gedaan · 1 losse training · 56 min');
  });

  it('recovery on a rest day counts nowhere: no loose training and no time (as at the top of Week)', () => {
    const rest = ps('arest', 'tpl_herstel', '2026-10-05', W);
    const r = review(W, [rest, ...weekOf(W, 'a')], [log('arest', 'tpl_herstel', '2026-10-05', 30)], '2026-10-07');
    expect(r.minutes).toBe(0);
    expect(weekCountLine(r)).toBe('0 gedaan');
  });

  it('planned done and two loose: both count, the time is of everything', () => {
    const extra = (id: string): SessionLog => ({ ...log(id, 'tpl_easy_run', '2026-10-06', 30), plannedSessionId: undefined });
    const r = review(W, weekOf(W, 'a'), [log('aua', 'tpl_upper_a', '2026-10-06'), extra('x1'), extra('x2')], '2026-10-07');
    expect(weekCountLine(r)).toBe('1 gedaan · 2 losse trainingen · 2:04 uur');
  });

  it('nothing done and nothing loose: no time', () => {
    expect(weekCountLine({ ...review(W, weekOf(W, 'a'), [], '2026-10-06'), minutes: 0 })).toBe('0 gedaan');
  });
});

describe('the day itself does not count as past yet', () => {
  it('a training of today that is still open was not left undone', () => {
    const W = '2026-10-05';
    const r = review(W, weekOf(W, 'a'), [log('aua', 'tpl_upper_a', '2026-10-06')], '2026-10-07');
    expect(r.missed).toEqual([]);
    expect(attentionLines(r).map((a) => a.key)).not.toContain('missed');
  });

  it('a day later it was: then it is there once, without an amber dot', () => {
    const W = '2026-10-05';
    const r = review(W, weekOf(W, 'a'), [log('aua', 'tpl_upper_a', '2026-10-06')], '2026-10-08');
    const missed = attentionLines(r).filter((a) => a.key === 'missed');
    expect(missed).toHaveLength(1);
    expect(missed[0].warn).toBe(false);
  });
});

describe('what you watch out for', () => {
  const base = review('2026-10-05', weekOf('2026-10-05', 'a'), [], '2026-10-06');

  it('a light complaint from the body question is there once, with the place as word and an amber dot', () => {
    const r: WeekReview = { ...base, pain: ['knie'], weeklyCheck: { weekStart: base.weekStart, trouble: 'wel_gewoon', area: 'Knie', severity: 'mild' } };
    const lines = attentionLines(r);
    expect(lines).toEqual([{ key: 'check', label: 'Knie', value: 'Lichte klacht. Zakt hij niet, meld hem volgende week weer.', warn: true }]);
    expect(lines.filter((l) => /knie/i.test(`${l.label} ${l.value}`))).toHaveLength(1);
  });

  it('not able to train: the warning stays complete', () => {
    const r: WeekReview = { ...base, weeklyCheck: { weekStart: base.weekStart, trouble: 'niet_kunnen', area: 'Enkel' } };
    expect(attentionLines(r)[0].value).toContain('laat het bekijken als het niet binnen 2 tot 3 weken beter wordt');
  });

  it('a moderate complaint and able to train less keep the volume the same', () => {
    expect(attentionLines({ ...base, weeklyCheck: { weekStart: base.weekStart, trouble: 'wel_gewoon', severity: 'matig' } })[0]).toMatchObject({ label: 'Lijf', warn: true, value: expect.stringContaining('omvang') });
    expect(attentionLines({ ...base, weeklyCheck: { weekStart: base.weekStart, trouble: 'minder', area: 'Rug' } })[0]).toMatchObject({ label: 'Rug', value: expect.stringContaining('omvang') });
  });

  it('pain from a log at another place is a second line; two lines at most', () => {
    const r: WeekReview = { ...base, pain: ['knie', 'enkel 2 keer'], missed: ['Upper A'], heavier: 2, weeklyCheck: { weekStart: base.weekStart, trouble: 'wel_gewoon', area: 'Knie', severity: 'mild' } };
    const lines = attentionLines(r);
    expect(lines.map((l) => l.key)).toEqual(['check', 'pain']);
    expect(lines[1].value).toMatch(/^Enkel 2 keer\./);
  });

  it('pain that is already at Lichaam says so, and does not ask to report it', () => {
    const lines = attentionLines({ ...base, pain: ['knie'], painKnown: true });
    expect(lines[0].value).toBe('Knie. Het staat bij Lichaam, daar houdt je planning er rekening mee.');
    expect(attentionLines({ ...base, pain: ['knie'] })[0].value).toContain('Meld het bij Lichaam');
  });

  it('nothing to watch out for: no line and no replacement sentence', () => {
    expect(attentionLines({ ...base, missed: [], pain: [], heavier: 0, lighter: 0, advice: ['Iets'] })).toEqual([]);
  });

  it('felt lighter has no dot', () => {
    expect(attentionLines({ ...base, missed: [], lighter: 2 })).toEqual([expect.objectContaining({ key: 'lighter', warn: false })]);
  });
});

describe('next week and the rest week, from the programme', () => {
  it('the week before a rest week: "Rustweek · tijd"', () => {
    const W = '2026-10-12';
    const next = weekOf('2026-10-19', 'n');
    const r = review(W, [...weekOf(W, 'a'), ...next], [], '2026-10-13');
    expect(r.next?.rest).toBe(true);
    expect(nextWeekLine(r.next!).value).toMatch(/^Rustweek · \d/);
    expect(nextWeekLine(r.next!).value).not.toMatch(/week 4|Basisfase/);
    expect(r.advice.some((a) => a.startsWith('Volgende week is een rustweek'))).toBe(true);
  });

  it('the rest week itself is just called "Rustweek"', () => {
    expect(weekNameAt(program, '2026-10-19')).toBe('Rustweek');
    expect(review('2026-10-19', weekOf('2026-10-19', 'n'), [], '2026-10-20').label).toBe('Rustweek');
  });

  it('an ordinary week: phase in front, with the week of the phase', () => {
    const W = '2026-10-05';
    const r = review(W, [...weekOf(W, 'a'), ...weekOf('2026-10-12', 'n')], [], '2026-10-06');
    expect(r.label).toBe('Basisfase, week 2 van 4');
    expect(r.next?.rest).toBe(false);
    expect(nextWeekLine(r.next!).value).toMatch(/^Basisfase, week 3 van 4 · /);
    expect(nextWeekLine(r.next!).sub).toMatch(/^Belangrijkste: lange duurloop, /);
  });

  it('a rest week you train through is not called a rest week', () => {
    const through: Program = { ...program, skippedRestWeeks: ['2026-10-19'] };
    expect(weekNameAt(through, '2026-10-19')).toBe('Basisfase, week 4 van 4');
  });

  it('no planning for next week: no line', () => {
    expect(review('2026-10-05', weekOf('2026-10-05', 'a'), [], '2026-10-06').next).toBeUndefined();
  });

  it('outside the programme only the time', () => {
    expect(nextWeekLine({ title: 'Deze week', minutes: 45, rest: false })).toEqual({ value: '45 min', sub: undefined });
  });
});

describe('a week with vacation or a trek', () => {
  it('what the vacation removed does not count and is not left undone; the week name stays that of the programme', () => {
    const W = '2026-10-05';
    const sessions = weekOf(W, 'a').map((s) => ({ ...s, status: 'skipped' as const }));
    const leave: PlanChangeProposal = {
      id: 'v', trigger: 'leave_added', issue: '', alternatives: [], consequences: '', explanation: '', createdAt: '2026-10-01T10:00:00Z', resolution: 'accepted',
      changes: sessions.map((s) => ({ action: 'remove', plannedSessionId: s.id })) as PlanChangeProposal['changes'],
    };
    const r = review(W, sessions, [], '2026-10-14', { planChangeLog: [leave] });
    expect(r.planned).toBe(0);
    expect(r.missed).toEqual([]);
    expect(attentionLines(r)).toEqual([]);
    expect(r.label).toBe('Basisfase, week 2 van 4');
  });
});

describe('small words', () => {
  it('the split per sport for Je trainingen', () => {
    expect(sportLines({ perSport: ['Hardlopen: 18,4 km, 320 m D+'] } as WeekReview)).toEqual(['Hardlopen 18,4 km · 320 m omhoog']);
  });

  it('no thought dashes in the words', () => {
    const r: WeekReview = { ...review('2026-10-05', weekOf('2026-10-05', 'a'), [], '2026-10-14'), pain: ['knie'], heavier: 2 };
    for (const l of attentionLines(r)) expect(`${l.label}${l.value}`).not.toMatch(/[–—]/);
  });
});
