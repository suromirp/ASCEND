// ASCEND: tests voor Opbouw starten en Vastzetten in een lopend Krachtblok (I-430 stap 2, besluit
// 2026-12-14-opbouw-voorstellen.md). Testdata is het standaardprogramma en nagemaakte weken.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionLog } from '../models/training';
import { addDays } from '../utils/dates';
import { mergeForgePlan } from '../storage/krachtblokAccept';
import {
  RAMP_ASK_GAP_DAYS, rampProposal, rampProposalAccepted, rampProposalDeclined, rampProposalFor, rampProposalText, rampRowUndone, rampStatus,
} from './rampProposal';
import { strengthDoneWeeks } from './strengthDoneWeeks';
import { draftStrengthModel } from './krachtblokDraft';
import { moveForgePlanEntry } from './strengthBlockMerge';
import { activeRampRow, rampOn } from './strengthRamp';
import { cleanForgePlan, type RampEntry, type StrengthSettings } from './strengthSettings';
import { leftOutOfCount } from './weekLogs';

const { templates } = buildDefaultProgramData();
const IDS = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'];
const strategy = { id: 'blk', startDate: '2026-11-02', sessionTemplateIds: IDS, sessionsPerWeek: 3 };
// Woensdag 16 december 2026; de weken ervoor zijn nagemaakt.
const TODAY = '2026-12-16';
const NOW = '2026-12-16T08:00:00.000Z';

const plannedWeek = (monday: string): PlannedSession[] => IDS.map((templateId, i) => ({
  id: `p-${monday}-${i}`, templateId, scheduledDate: addDays(monday, i * 2), weekStartDate: monday, status: 'planned', order: i,
} as PlannedSession));

const logFor = (p: PlannedSession, sets: number): SessionLog => ({
  id: `log-${p.id}`, plannedSessionId: p.id, templateId: p.templateId, type: 'strength', completedDate: p.scheduledDate, completedAt: `${p.scheduledDate}T18:00:00.000Z`, variant: 'full', durationMinutes: 50,
  strengthData: [{ exerciseId: 'bench_press', exerciseName: 'Bankdrukken', sets: Array.from({ length: sets }, () => ({ reps: 8, weightKg: 60 })) }],
} as unknown as SessionLog);

const MONDAYS = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'];
const planned = MONDAYS.flatMap(plannedWeek);
const of = (monday: string) => planned.filter((p) => p.weekStartDate === monday);

// Per week: hoeveel trainingen gedaan en met hoeveel werksets.
function logsWith(perWeek: Record<string, number[]>): SessionLog[] {
  return Object.entries(perWeek).flatMap(([monday, sets]) => sets.map((n, i) => logFor(of(monday)[i], n)));
}

const leftOutFor = (logs: SessionLog[], changes: PlanChangeProposal[] = []) =>
  leftOutOfCount(planned, changes, undefined, TODAY, '2026-11-02', { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) });

const propose = (model: StrengthSettings | undefined, logs: SessionLog[], extra: { changes?: PlanChangeProposal[]; today?: string; restWeek?: (m: string) => boolean } = {}) =>
  rampProposalFor({ model, strategy, planned, logs, templates, leftOut: leftOutFor(logs, extra.changes), today: extra.today ?? TODAY, now: NOW, ...(extra.restWeek ? { restWeek: extra.restWeek } : {}) });

// Drie weken met krachtlogs, elke week één training van 8 sets van de drie.
const LOW = logsWith({ '2026-11-23': [8], '2026-11-30': [8], '2026-12-07': [8] });

describe('Opbouw starten in een blok zonder opbouw', () => {
  it('stelt voor na drie weken met krachtlogs onder 70 procent van de geplande sets', () => {
    const p = propose({}, LOW)!;
    expect(p.kind).toBe('start');
    expect(p.blockId).toBe('blk');
    expect(p.weekStart).toBe('2026-12-14');
    expect(p.doneSets).toBe(8);
    expect(p.askSets).toBeGreaterThan(15);
    expect(p.ramp?.perTraining?.start).toBe(8);
    const text = rampProposalText(p);
    expect(text.title).toBe('Opbouw starten');
    expect(text.lines.join(' ')).toContain('Opbouwen vanaf 8? Elke week komt er iets bij. Je doel blijft je doel.');
  });

  it('niet met twee weken onder het plan; een week zonder krachtlog telt niet mee', () => {
    const full = (monday: string) => of(monday).map(() => 23);
    // De week van 30 november zonder krachtlog (vakantie): de drie weken zijn 16, 23 november en 7 december.
    const logs = logsWith({ '2026-11-16': full('2026-11-16'), '2026-11-23': [8], '2026-12-07': [8] });
    expect(propose({}, logs)).toBeUndefined();
  });

  it('wat het plan zelf weghaalde telt niet als uitval (leftOutOfCount)', () => {
    // Elke week deed je één training van 18 sets; de andere twee haalde het plan weg (een bodemweek).
    const logs = logsWith({ '2026-11-23': [18], '2026-11-30': [18], '2026-12-07': [18] });
    expect(propose({}, logs)?.kind).toBe('start');
    const removedIds = new Set(['2026-11-23', '2026-11-30', '2026-12-07'].flatMap((m) => of(m).slice(1).map((p) => p.id)));
    const after = planned.map((p) => (removedIds.has(p.id) ? { ...p, status: 'skipped' as const } : p));
    const run = (trigger: string) => {
      const change = { id: 'c1', trigger, resolution: 'accepted', changes: [...removedIds].map((id) => ({ action: 'remove', plannedSessionId: id })) } as unknown as PlanChangeProposal;
      const leftOut = leftOutOfCount(after, [change], undefined, TODAY, '2026-11-02', { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) });
      return rampProposalFor({ model: {}, strategy, planned: after, logs, templates, leftOut, today: TODAY, now: NOW });
    };
    expect(run('week_floor')).toBeUndefined();
    // Zelf overgeslagen telt wel: gepland en niet gedaan.
    expect(run('session_skipped')?.kind).toBe('start');
  });

  it('een lichte week of een rustweek van het loopprogramma telt niet mee', () => {
    expect(propose({}, LOW, { restWeek: (m) => m === '2026-11-30' })).toBeUndefined();
    const light: StrengthSettings = { forgePlan: { blk: { lightWeeks: [{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde', at: '2026-12-06T10:00:00.000Z' }] } } };
    expect(propose(light, LOW)).toBeUndefined();
  });

  it('niet met de instelling Rustig opbouwen uit', () => {
    expect(propose({ rampOn: false }, LOW)).toBeUndefined();
  });

  it('Liever niet: vier weken niets, daarna weer', () => {
    const declined = rampProposalDeclined({}, 'blk', addDays(TODAY, -(RAMP_ASK_GAP_DAYS - 1)));
    expect(propose(declined, LOW)).toBeUndefined();
    const older = rampProposalDeclined({}, 'blk', addDays(TODAY, -RAMP_ASK_GAP_DAYS));
    expect(propose(older, LOW)?.kind).toBe('start');
  });

  it('Akkoord zet een opbouw die Forge en Week per spier lezen; Opbouw stoppen zet hem terug, de rij blijft', () => {
    const p = propose({}, LOW)!;
    const accepted = rampProposalAccepted({}, p, NOW);
    expect(accepted.forgePlan?.blk.rampRows).toHaveLength(1);
    // Een tweede tik zet geen tweede rij.
    expect(rampProposalAccepted(accepted, p, NOW).forgePlan?.blk.rampRows).toHaveLength(1);
    const week = rampOn({ model: accepted, strategyId: 'blk', logs: LOW, date: TODAY, templateId: 'tpl_upper_a' })!;
    expect(week.week).toBe(1);
    // De grens per training: 8 plus de stap.
    expect(week.cap).toBe(10);
    expect(rampStatus(accepted, 'blk', LOW, TODAY)?.button).toBe('Opbouw stoppen');
    // Geen nieuw voorstel zo vlak na Akkoord.
    expect(propose(accepted, LOW)).toBeUndefined();
    const stopped = rampRowUndone(accepted, 'blk', 'start', '2026-12-17T08:00:00.000Z');
    expect(rampOn({ model: stopped, strategyId: 'blk', logs: LOW, date: TODAY })).toBeUndefined();
    expect(stopped.forgePlan?.blk.rampRows?.[0].undoneAt).toBe('2026-12-17T08:00:00.000Z');
    expect(rampStatus(stopped, 'blk', LOW, TODAY)).toBeUndefined();
  });
});

describe('Vastzetten in een blok met opbouw', () => {
  const ramp: RampEntry = { from: '2026-11-23', start: { chest: 2, quadriceps: 2, lats: 2 }, full: { chest: 12, quadriceps: 12, lats: 12 }, at: '2026-11-23T08:00:00.000Z', perTraining: { start: 6 } };
  const model: StrengthSettings = { forgePlan: { blk: { ramp } } };
  // Elke training gedaan, maar met minder sets dan de opbouw vroeg. Alleen trainingen overslaan is geen reden om vast
  // te zetten: dan deed je per training al wat er stond.
  const SHORT = logsWith({ '2026-11-23': [4, 4, 4], '2026-11-30': [4, 4, 4], '2026-12-07': [4, 4, 4] });

  it('niet als je per training al deed wat er stond en alleen trainingen oversloeg', () => {
    expect(propose(model, LOW)).toBeUndefined();
  });

  it('stelt voor na drie weken onder 70 procent van het opbouwdoel, alleen weken van de opbouw', () => {
    const p = propose(model, SHORT)!;
    expect(p.kind).toBe('vast');
    expect(p.doneSets).toBe(4);
    expect(p.ramp).toBeUndefined();
    expect(rampProposalText(p).lines.join(' ')).toContain('Vastzetten op 4? Het blok groeit dan niet verder tot je Opbouw hervatten tikt.');
  });

  it('Akkoord: elke training hooguit het vastgezette aantal, het doel per spier groeit niet; Opbouw hervatten zet het terug', () => {
    const p = propose(model, SHORT)!;
    const vast = rampProposalAccepted(model, p, NOW);
    const now = rampOn({ model: vast, strategyId: 'blk', logs: SHORT, date: TODAY, templateId: 'tpl_upper_a' })!;
    expect(now.cap).toBe(4);
    expect(now.week).toBe(4);
    // Weken later, ook als je meer deed: het doel staat stil.
    const more = [...SHORT, ...logsWith({ '2026-12-14': [20, 20, 20] })];
    const later = rampOn({ model: vast, strategyId: 'blk', logs: more, date: '2026-12-23', templateId: 'tpl_upper_a' })!;
    expect(later.targets).toEqual(now.targets);
    expect(later.cap).toBe(4);
    expect(later.week).toBe(5);
    expect(rampStatus(vast, 'blk', SHORT, TODAY)?.button).toBe('Opbouw hervatten');
    const resumed = rampRowUndone(vast, 'blk', 'vast', '2026-12-24T08:00:00.000Z');
    expect(activeRampRow(resumed.forgePlan?.blk, 'vast')).toBeUndefined();
    const again = rampOn({ model: resumed, strategyId: 'blk', logs: more, date: '2026-12-23', templateId: 'tpl_upper_a' })!;
    expect(again.cap).not.toBe(4);
  });

  it('nooit tegelijk: met een lopende vastzetting geen nieuw voorstel', () => {
    const p = propose(model, SHORT)!;
    // Een Akkoord van lang geleden en een vastzetting daarna, ouder dan vier weken: alleen de vastzetting houdt het tegen.
    const early: StrengthSettings = { forgePlan: { blk: { ramp: { ...ramp, at: '2026-10-01T08:00:00.000Z' } } } };
    const vast = rampProposalAccepted(early, p, '2026-10-02T08:00:00.000Z');
    expect(propose(rampRowUndone(vast, 'blk', 'vast', '2026-10-03T08:00:00.000Z'), SHORT)?.kind).toBe('vast');
    expect(propose(vast, SHORT)).toBeUndefined();
  });
});

describe('strengthDoneWeeks: de gedeelde telling', () => {
  it('telt per week de geplande trainingen van het blok en wat je deed', () => {
    const weeks = strengthDoneWeeks({ planned, logs: LOW, templateIds: new Set(IDS), leftOut: () => false, plannedSetsOf: () => 20, from: '2026-11-02', before: TODAY });
    expect(weeks.map((w) => w.weekStart)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(weeks[0].plannedSets).toBe(60);
    expect(weeks[0].doneSets).toBe(8);
    expect(weeks[0].sessions.filter((s) => s.logged)).toHaveLength(1);
  });
});

describe('opslag: alleen erbij, uit de opslag en nooit uit het concept', () => {
  const row = { kind: 'vast', weekStart: '2026-12-14', at: NOW, sets: 8 } as const;

  it('een oude back-up leest ongewijzigd in; een kapotte rij valt weg', () => {
    const old = { blk: { rampFull: ['2026-12-07'] } };
    expect(cleanForgePlan(old)).toEqual(old);
    const withRows = { blk: { rampRows: [row, { kind: 'vast', weekStart: '2026-12-14', at: NOW, sets: 0 }, { kind: 'raar', weekStart: '2026-12-14', at: NOW }], rampAsked: '2026-12-01' } };
    expect(cleanForgePlan(withRows)).toEqual({ blk: { rampRows: [row], rampAsked: '2026-12-01' } });
  });

  it('Akkoord op een nieuw blok neemt de rijen uit de opslag, niet uit het concept', () => {
    const fresh = { blk: { rampRows: [row] } };
    const merged = mergeForgePlan(fresh, { blk: {} }, { blk: { rampRows: [], focus: { muscles: [], from: TODAY } } }) as Record<string, Record<string, unknown>>;
    expect(merged.blk.rampRows).toEqual([row]);
  });

  it('samenvoegen van blokken houdt de rijen van het blok dat blijft', () => {
    const model: StrengthSettings = { forgePlan: { nieuw: { rampRows: [] }, blk: { rampRows: [row] } } };
    expect(moveForgePlanEntry(model, 'nieuw', 'blk')?.forgePlan?.blk.rampRows).toEqual([row]);
  });

  it('rampProposal zonder genoeg weken: niets', () => {
    expect(rampProposal({ model: {}, blockId: 'blk', blockStart: '2026-11-02', weeks: [], logs: [], volume: [], full: {} as never, today: TODAY, now: NOW })).toBeUndefined();
  });
});

describe('Warden: een rij geldt alleen binnen het Akkoord waarin hij ontstond', () => {
  const draft = { days: 3, minutes: 60, aim: 'hypertrofie', levels: { rug: 'normaal' }, layout: 'auto' } as unknown as Parameters<typeof draftStrengthModel>[1];
  const later = '2026-12-20T09:00:00.000Z';

  it('Meteen vol na een aangenomen Opbouw starten: geen opbouw meer, de rij blijft staan', () => {
    const started = rampProposalAccepted({}, propose({}, LOW)!, NOW);
    expect(rampOn({ model: started, strategyId: 'blk', logs: LOW, date: TODAY })).toBeDefined();
    const full = draftStrengthModel(started, draft, 'blk', '2026-12-20', null, undefined, later);
    expect(rampOn({ model: full, strategyId: 'blk', logs: LOW, date: '2026-12-21' })).toBeUndefined();
    expect(full.forgePlan?.blk.rampRows).toHaveLength(1);
    expect(rampStatus(full, 'blk', LOW, '2026-12-21')).toBeUndefined();
  });

  it('een nieuwe opbouw bij Akkoord terwijl een oude vastzetting liep: de nieuwe opbouw geldt', () => {
    const old: RampEntry = { from: '2026-11-23', start: { chest: 2 }, full: { chest: 12 }, at: '2026-11-23T08:00:00.000Z' };
    const vast: StrengthSettings = { forgePlan: { blk: { ramp: old, rampRows: [{ kind: 'vast', weekStart: '2026-12-14', at: NOW, sets: 4 }] } } };
    expect(rampOn({ model: vast, strategyId: 'blk', logs: [], date: TODAY, templateId: 'tpl_upper_a' })?.cap).toBe(4);
    const fresh: RampEntry = { from: '2026-12-21', start: { chest: 4 }, full: { chest: 12 }, at: later, perTraining: { start: 10 } };
    const next = draftStrengthModel(vast, draft, 'blk', '2026-12-20', fresh, undefined, later);
    const week = rampOn({ model: next, strategyId: 'blk', logs: [], date: '2026-12-21', templateId: 'tpl_upper_a' })!;
    expect(week.week).toBe(1);
    expect(week.cap).toBe(12);
    expect(activeRampRow(next.forgePlan?.blk, 'vast')).toBeUndefined();
    expect(next.forgePlan?.blk.rampRows).toHaveLength(1);
  });

  it('samenvoegen met een nieuw Akkoord zonder opbouw: de oude rij van het blok dat blijft stuurt niets', () => {
    const started = rampProposalAccepted({}, propose({}, LOW)!, NOW);
    const model: StrengthSettings = { forgePlan: { ...started.forgePlan, nieuw: { acceptedAt: later } } };
    const moved = moveForgePlanEntry(model, 'nieuw', 'blk')!;
    expect(moved.forgePlan?.blk.rampRows).toHaveLength(1);
    expect(rampOn({ model: moved, strategyId: 'blk', logs: LOW, date: '2026-12-21' })).toBeUndefined();
  });

  it('acceptedAt leest in en uit een back-up', () => {
    expect(cleanForgePlan({ blk: { acceptedAt: later } })).toEqual({ blk: { acceptedAt: later } });
    expect(cleanForgePlan({ blk: { acceptedAt: 'gisteren' } })).toEqual({ blk: {} });
  });
});
