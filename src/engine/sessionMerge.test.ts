import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { ForgeAdd, PlannedSession, SessionLog } from '../models/training';
import { mergeHostOf, mergedGuestIds, mergedGuests, validForgeAdd, validMergedInto } from './sessionMerge';
import { deriveSessionStatus, isMissedSession } from './sessionStatus';
import { leftOutOfCount } from './weekLogs';
import { buildWeekReview } from './weekReview';
import { missedInWeek } from './weekList';
import { planMissed, MISSED_ADVICE } from './missedTraining';
import { catchUpEligibility, catchUpPause } from './catchUp';
import { weekLoss } from './fullWeek';
import { computeCurrentStreak } from './streak';
import { computeAdvice, type AdviceInputs } from './adviceEngine';
import { missedAdvice } from './adviceWeek';
import { weekDaysFor } from '../components/forge/useMuscleWeek';
import { addDays, mondayOfWeek } from '../utils/dates';

// I-382 stap 1 (docs/beslissingen/2026-12-12-samenvoegen-basis.md): een gemiste Upper die met Akkoord in een Lower van
// dezelfde week opging, telt overal als niet gemist en niet als extra training. Alleen afgeleid, nooit een vlag.

const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-05' };
const byId = new Map(templates.map((t) => [t.id, t]));

const ps = (id: string, templateId: string, d: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: d, weekStartDate: mondayOfWeek(d), status: 'planned', order: 0, ...over,
});
const log = (s: PlannedSession, min = 60): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: min, source: 'manual',
} as SessionLog);

const add = (from: string[], over: Partial<ForgeAdd> = {}): ForgeAdd => ({
  kind: 'merge', proposalId: 'p1', at: '2026-11-11T09:00:00.000Z', from, keepOnly: 'compound',
  add: [{ slot: 'squat', templateId: 'tpl_upper_a', sets: 3 }], ...over,
});
const into = (hostId: string, proposalId = 'p1') => ({ hostId, at: '2026-11-11T09:00:00.000Z', proposalId });

// Week van maandag 9 november. Di Upper A gemist, do Lower A de gastheer, za Upper B nog open. Vandaag is donderdag.
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
function week(over: { guest?: Partial<PlannedSession>; host?: Partial<PlannedSession>; hostDay?: number } = {}) {
  const guest = ps('ua', 'tpl_upper_a', d(1), { mergedInto: into('la'), ...over.guest });
  const host = ps('la', 'tpl_lower_a', d(over.hostDay ?? 3), { forgeAdd: add(['ua']), lock: { by: 'proposal', proposalId: 'p1', at: '2026-11-11T09:00:00.000Z' }, ...over.host });
  const other = ps('ub', 'tpl_upper_b', d(5));
  return { guest, host, other, plan: [guest, host, other] };
}

const at = (day: string, time = '10:40:00') => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${day}T${time}+01:00`)); };
afterEach(() => vi.useRealTimers());

const adviceInputs = (over: Partial<AdviceInputs>): AdviceInputs => ({
  logs: [], plannedSessions: [], templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: d(3), restDay: 1, ...over,
});

describe('de velden lezen', () => {
  it('een geldige forgeAdd en mergedInto', () => {
    expect(validForgeAdd(add(['ua']))).toBe(true);
    expect(validForgeAdd({ kind: 'topup', proposalId: 'p', at: 'x', from: ['a'], add: [{ slot: 's', plus: 1 }, { exerciseId: 'curl', sets: 2 }] })).toBe(true);
    expect(validMergedInto(into('la'))).toBe(true);
  });

  it('een kapotte waarde telt niet', () => {
    for (const bad of [
      null, 'merge', {},
      add(['ua'], { kind: 'other' as never }),
      add([]),
      add(['ua'], { add: [] }),
      add(['ua'], { add: [{ slot: 'squat', templateId: 'tpl_upper_a', sets: 0 }] }),
      // topup met een slot van de gast, merge met sets erbij: niet de soort
      add(['ua'], { kind: 'topup' }),
      add(['ua'], { add: [{ slot: 's', plus: 2 }] }),
      add(['ua'], { kind: 'topup', keepOnly: 'compound', add: [{ slot: 's', plus: 2 }] }),
      add(['ua'], { minutes: { before: -1, after: 3 } }),
      add(['ua'], { proposalId: '' }),
    ]) expect(validForgeAdd(bad)).toBe(false);
    for (const bad of [null, {}, { hostId: '', at: 'x', proposalId: 'p' }, { hostId: 'la', at: 'x' }]) expect(validMergedInto(bad)).toBe(false);
  });
});

describe('de afleiding: wanneer een gast samengevoegd is', () => {
  it('gastheer nog niet gedaan en niet voorbij: samengevoegd, nog wachtend', () => {
    const { plan } = week();
    const r = mergedGuests(plan, new Set(), d(3));
    expect([...r.ids]).toEqual(['ua']);
    expect([...r.pending]).toEqual(['ua']);
  });

  it('gastheer gedaan: samengevoegd, ook na zijn dag', () => {
    const { plan, host } = week();
    const r = mergedGuests(plan, new Set([host.id]), d(6));
    expect([...r.ids]).toEqual(['ua']);
    expect([...r.pending]).toEqual([]);
  });

  it('gastheer voorbij zonder log: vervallen, de gast is weer gemist', () => {
    const { plan } = week();
    expect([...mergedGuestIds(plan, new Set(), d(4))]).toEqual([]);
  });

  it('gastheer voorbij zonder log maar nog open in Forge: loopt nog, samengevoegd', () => {
    const { plan } = week();
    expect([...mergedGuestIds(plan, new Set(), d(4), 'la')]).toEqual(['ua']);
  });

  it('gastheer overgeslagen of weg: vervallen', () => {
    expect([...mergedGuestIds(week({ host: { status: 'skipped' } }).plan, new Set(), d(3))]).toEqual([]);
    const { guest, other } = week();
    expect([...mergedGuestIds([guest, other], new Set(), d(3))]).toEqual([]);
  });

  it('niet wederkerig: ander voorstel, gast niet in from, of geen merge', () => {
    expect([...mergedGuestIds(week({ guest: { mergedInto: into('la', 'p2') } }).plan, new Set(), d(3))]).toEqual([]);
    expect([...mergedGuestIds(week({ host: { forgeAdd: add(['ander']) } }).plan, new Set(), d(3))]).toEqual([]);
    const topup: ForgeAdd = { kind: 'topup', proposalId: 'p1', at: 'x', from: ['ua'], add: [{ slot: 's', plus: 1 }] };
    expect([...mergedGuestIds(week({ host: { forgeAdd: topup } }).plan, new Set(), d(3))]).toEqual([]);
    expect(mergeHostOf(week({ guest: { mergedInto: into('ua') } }).guest, week().plan)).toBeUndefined();
  });

  it('alleen binnen dezelfde week (besluit, vraag 2)', () => {
    const { plan } = week({ hostDay: 7 });
    expect([...mergedGuestIds(plan, new Set(), d(3))]).toEqual([]);
  });

  it('een gast met een eigen log of op overgeslagen is geen samengevoegde gast', () => {
    const { plan, guest } = week();
    expect([...mergedGuestIds(plan, new Set([guest.id]), d(3))]).toEqual([]);
    expect([...mergedGuestIds(week({ guest: { status: 'skipped' } }).plan, new Set(), d(3))]).toEqual([]);
  });

  it('een rij zonder de velden verandert niets', () => {
    const plan = [ps('a', 'tpl_upper_a', d(1)), ps('b', 'tpl_lower_a', d(3))];
    expect(mergedGuestIds(plan, new Set(), d(3)).size).toBe(0);
  });
});

describe('de stand merged (engine/sessionStatus.ts)', () => {
  it('met de set samengevoegd, niet gemist; zonder de set leest hij zoals altijd', () => {
    at(d(3));
    const { plan, guest } = week();
    const merged = mergedGuestIds(plan, new Set(), d(3));
    expect(deriveSessionStatus(guest, [], false, { merged }).status).toBe('merged');
    expect(isMissedSession(guest, new Set(), d(3), { merged })).toBe(false);
    // Nooit op het veld alleen: zonder de afgeleide set is een voorbije gast gewoon gemist.
    expect(deriveSessionStatus(guest, [], false, {}).status).toBe('missed');
    expect(isMissedSession(guest, new Set(), d(3))).toBe(true);
  });

  it('een log van de gast zelf wint: gedaan', () => {
    at(d(3));
    const { plan, guest } = week();
    const merged = mergedGuestIds(plan, new Set(), d(3));
    expect(deriveSessionStatus(guest, [log(guest)], false, { merged }).status).toBe('completed');
  });

  it('vervallen samenvoeging: weer gemist', () => {
    at(d(4));
    const { plan, guest } = week();
    const merged = mergedGuestIds(plan, new Set(), d(4));
    expect(deriveSessionStatus(guest, [], false, { merged }).status).toBe('missed');
  });
});

describe('de tellingen: niet gemist en niet als extra training (besluit, vraag 3)', () => {
  it('Week, de weekterugblik en de kaart Gemist zeggen hetzelfde', () => {
    at(d(4));
    const { plan, host } = week();
    const logs = [log(host)];
    const loggedIds = new Set(logs.map((l) => l.plannedSessionId));
    const leftOut = leftOutOfCount(plan, [], undefined, d(4), program.startDate, { loggedIds });
    expect(leftOut('ua')).toBe(true);
    expect(leftOut('la')).toBe(false);
    const review = buildWeekReview({ weekStart: MON, plannedSessions: plan, logs, templates, program, planChangeLog: [], asOf: d(4) })!;
    // Twee trainingen in de telling (Lower en Upper B), één gedaan, niets gemist.
    expect(review.planned).toBe(2);
    expect(review.done).toBe(1);
    expect(review.missedTemplateIds).toEqual([]);
    const merged = mergedGuestIds(plan, loggedIds, d(4));
    expect(missedInWeek(plan, logs, byId, { merged })).toBe(0);
    // Zonder samenvoeging is diezelfde Upper gewoon gemist: de test meet echt iets.
    const plain = plan.map((s) => ({ ...s, mergedInto: undefined, forgeAdd: undefined }));
    expect(missedInWeek(plain, logs, byId, {})).toBe(1);
    expect(buildWeekReview({ weekStart: MON, plannedSessions: plain, logs, templates, program, planChangeLog: [], asOf: d(4) })!.missedTemplateIds).toEqual(['tpl_upper_a']);
  });

  it('de reeks breekt niet op de gast en telt hem niet als extra dag', () => {
    at(d(4));
    const { guest, host } = week();
    const plan = [ps('ma', 'tpl_lower_b', d(0)), guest, host];
    const logs = [log(plan[0]), log(host)];
    const leftOut = leftOutOfCount(plan, [], undefined, d(4), program.startDate, { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) });
    expect(computeCurrentStreak(plan, logs, { templateById: byId, programStart: program.startDate, leftOut })).toBe(2);
    expect(computeCurrentStreak(plan.map((s) => ({ ...s, mergedInto: undefined })), logs, { templateById: byId, programStart: program.startDate, leftOut: leftOutOfCount(plan.map((s) => ({ ...s, mergedInto: undefined })), [], undefined, d(4), program.startDate, { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) }) })).toBe(1);
  });

  it('geen Niet gedaan?, geen koppelvoorstel, niets vanzelf overgeslagen', () => {
    const { plan } = week();
    const res = planMissed({ plannedSessions: plan, logs: [], templates, today: d(3), settings: { ...MISSED_ADVICE, days: 1, choice: 'auto' }, memory: {} });
    expect(res.item).toBeUndefined();
    expect(res.autoSkip.map((m) => m.session.id)).not.toContain('ua');
    const lapsed = planMissed({ plannedSessions: week({ host: { status: 'skipped' } }).plan, logs: [], templates, today: d(3), settings: { ...MISSED_ADVICE, days: 1 }, memory: {} });
    expect(lapsed.item?.session.id).toBe('ua');
  });

  it('niet inhaalbaar zolang de samenvoeging geldt; daarna weer wel', () => {
    const { plan, guest } = week();
    const tpl = byId.get(guest.templateId)!;
    const pause = catchUpPause({ leave: undefined, illness: undefined, sessions: plan, templates: byId, programStart: program.startDate, merge: { loggedIds: new Set(), today: d(3) } });
    expect(catchUpEligibility(guest, tpl, { logged: false, today: d(3), caughtUp: false, pause })).toEqual({ ok: false, reason: 'merged' });
    const later = catchUpPause({ leave: undefined, illness: undefined, sessions: plan, templates: byId, programStart: program.startDate, merge: { loggedIds: new Set(), today: d(4) } });
    expect(catchUpEligibility(guest, tpl, { logged: false, today: d(4), caughtUp: false, pause: later })).toEqual({ ok: true });
  });

  it('het inhaaladvies en de krachtwaarschuwing tellen de gast niet', () => {
    const { plan } = week();
    const plain = plan.map((s) => ({ ...s, mergedInto: undefined }));
    // Het inhaaladvies gaat over de sleuteltraining (de lange duurloop); de filter zelf is algemeen, dus de toets
    // gebruikt die als gast om te zien dat een samengevoegde gast eruit valt.
    at(d(3));
    // Geen open training vandaag (die houdt het voorstel tegen): de gastheer staat op vrijdag.
    // Een gedane training maandag, anders geeft de app eerst de rustige instap na een pauze.
    const mon = ps('ma', 'tpl_lower_b', d(0));
    const lr = [mon, ...week({ guest: { templateId: 'tpl_long_run' }, hostDay: 4 }).plan];
    const withLog = (p: PlannedSession[]) => missedAdvice(adviceInputs({ plannedSessions: p, logs: [log(mon)] }), byId);
    expect(withLog(lr.map((s) => ({ ...s, mergedInto: undefined }))).length).toBe(1);
    expect(withLog(lr)).toEqual([]);
    // Twee gemiste krachttrainingen in 14 dagen geven de waarschuwing; een samengevoegde telt niet mee.
    const extra = ps('lb', 'tpl_lower_b', d(2));
    const strength = (p: PlannedSession[]) => computeAdvice(adviceInputs({ plannedSessions: p })).filter((a) => a.ruleId === 'STRENGTH-REGULARITY');
    expect(strength([...plain, extra]).length).toBe(1);
    expect(strength([...plan, extra])).toEqual([]);
  });

  it('geen verlies voor Week vol', () => {
    const { plan } = week();
    const loss = weekLoss({ today: d(3), sessions: plan, logs: [], templates } as Parameters<typeof weekLoss>[0]);
    expect(loss.map((l) => l.how)).toEqual([]);
    const plain = plan.map((s) => ({ ...s, mergedInto: undefined }));
    expect(weekLoss({ today: d(3), sessions: plain, logs: [], templates } as Parameters<typeof weekLoss>[0]).map((l) => l.how)).toEqual(['missed']);
  });

  it('Week per spier: de gast geeft geen volume en is niet gemist', () => {
    const { plan } = week();
    const out = weekDaysFor({ weekStart: MON, today: d(3), planned: plan, logs: [], templateById: byId, strengthModel: undefined });
    expect(out.days.flatMap((x) => x.strength.map((s) => s.id))).not.toContain('ua');
    const plain = plan.map((s) => ({ ...s, mergedInto: undefined }));
    expect(weekDaysFor({ weekStart: MON, today: d(3), planned: plain, logs: [], templateById: byId, strengthModel: undefined }).days.flatMap((x) => x.strength.map((s) => s.id))).toContain('ua');
  });
});
