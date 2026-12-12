import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { bestTopUp, lossOf, planTopUp, setsBack, topUpForgeAdd, type TopUpContext, type TopUpPlan } from './forgeShortfall';
import { forgeSlotsFor } from './forgeSlots';
import { planMerge, type MergeContext } from './mergeSessions';
import { prescribedSets, setsOf } from './prescribedSets';
import { topUpSetsOf, validForgeAdd } from './sessionMerge';
import { resolveStrengthSettings, type StrengthSettings } from './strengthSettings';
import { topUpAdvice, topUpItems, topUpNoteFor, topUpText } from './topUpProposal';
import { sessionValue } from './muscleBudget';
import { catchUpEligibility, catchUpPause, qualifiesForCatchUp } from './catchUp';
import { caughtUpFromIds, topUpLapsedFor, toppedUpIds } from './sessionMerge';
import { reentryCatchUp } from './reentry';

// I-387: bijvullen. Week van maandag 9 november, vandaag woensdag 11. Ma Bovenlichaam A gemist, do Benen A, vr
// Bovenlichaam B.
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const log = (s: PlannedSession, over: Partial<SessionLog> = {}): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', ...over,
} as SessionLog);

const missed = ps('ua', 'tpl_upper_a', d(0));
const legs = ps('la', 'tpl_lower_a', d(3));
const upperB = ps('ub', 'tpl_upper_b', d(4));
const ctx = (over: Partial<TopUpContext> = {}, model?: StrengthSettings): TopUpContext => ({
  sessions: [missed, legs, upperB], templates, logs: [], settings: { strengthModel: model }, program: null, today: d(2), ...over,
});

describe('terug per spier (besluit, regel 3 en 4)', () => {
  it('het rekenvoorbeeld: verlies 5, doel 10, week 1: onder de kern 3 helemaal, erboven 2 voor de helft: 4', () => {
    expect(setsBack({ loss: 5, aim: 10, week: 1, share: 0.5 })).toBe(4);
    expect(setsBack({ loss: 5, aim: 10, week: 1, share: 0 })).toBe(3);
    expect(setsBack({ loss: 5, aim: 10, week: 1, share: 1 })).toBe(5);
  });

  it('alleen wat deze week verloren ging, nooit meer dan tot het doel', () => {
    expect(setsBack({ loss: 2, aim: 10, week: 0, share: 1 })).toBe(2);
    expect(setsBack({ loss: 6, aim: 10, week: 9, share: 1 })).toBe(1);
    // Gedekt door halve sets van andere oefeningen: de week zit al op het doel.
    expect(setsBack({ loss: 6, aim: 10, week: 10, share: 1 })).toBe(0);
  });

  it('boven de kern naar beneden afgerond: 1 set erboven voor de helft is niets', () => {
    expect(setsBack({ loss: 3, aim: 10, week: 6, share: 0.5 })).toBe(1);
    expect(setsBack({ loss: 1, aim: 10, week: 6, share: 0.5 })).toBe(0);
  });

  it('een doel onder de kern: de kern is dan het doel', () => {
    expect(setsBack({ loss: 4, aim: 2, week: 0, share: 0 })).toBe(2);
  });
});

describe('het voorstel', () => {
  const plan = bestTopUp(missed, ctx()) as TopUpPlan;

  it('vult bij in Bovenlichaam B op vrijdag: Benen A ligt de dag voor vrijdag, dus het bovenlichaam heeft daar geen 48 uur', () => {
    expect(plan).toBeDefined();
    expect(plan.host.id).toBe('ub');
    expect(planTopUp(missed, legs, ctx())).toBe('geen_tekort');
  });

  it('hoogstens 20 procent extra sets, en per spier nooit boven 10 in die training', () => {
    expect(plan.sets.before).toBe(23);
    expect(plan.sets.after - plan.sets.before).toBeGreaterThan(0);
    // 20 procent van 23 is 4,6: naar beneden, dus hoogstens 4.
    expect(plan.sets.after - plan.sets.before).toBeLessThanOrEqual(4);
    const slots = forgeSlotsFor(byId.get('tpl_upper_b')!, undefined, upperB.scheduledDate, { row: { forgeAdd: topUpForgeAdd(plan, 'p', 'nu') } });
    expect(setsOf(slots)).toBe(plan.sets.after);
    const value = sessionValue(slots);
    expect(Object.values(value).every((v) => v <= 10 + 1e-9)).toBe(true);
  });

  it('haalt nergens sets weg en zet nooit een set op de kern', () => {
    const own = forgeSlotsFor(byId.get('tpl_upper_b')!, undefined, upperB.scheduledDate);
    const slots = forgeSlotsFor(byId.get('tpl_upper_b')!, undefined, upperB.scheduledDate, { row: { forgeAdd: topUpForgeAdd(plan, 'p', 'nu') } });
    for (const s of own) {
      const after = slots.find((x) => x.id === s.id)!;
      expect(prescribedSets(after)).toBeGreaterThanOrEqual(prescribedSets(s));
      if (s.priority === 'core') expect(prescribedSets(after)).toBe(prescribedSets(s));
    }
  });

  it('alleen spieren die de gemiste training gaf', () => {
    const loss = lossOf(missed, ctx());
    expect(plan.muscles.length).toBeGreaterThan(0);
    expect(plan.muscles.every((m) => loss[m.muscle] > 0)).toBe(true);
  });

  it('een geldige forgeAdd soort topup, met de gemiste rij als bron', () => {
    const add = topUpForgeAdd(plan, 'p1', '2026-11-11T10:00:00.000Z');
    expect(validForgeAdd(add)).toBe(true);
    expect(add.from).toEqual(['ua']);
    expect(topUpSetsOf(add)).toBe(plan.sets.after - plan.sets.before);
  });

  it('48 uur per spier: nog een bovenlichaam op zaterdag houdt de schouders weg van vrijdag', () => {
    const sat = ps('ua2', 'tpl_upper_a', d(5));
    const p = bestTopUp(missed, ctx({ sessions: [missed, legs, upperB, sat] }));
    expect(plan.muscles.some((m) => m.muscle === 'side_delts')).toBe(true);
    expect(p?.muscles.some((m) => m.muscle === 'side_delts') ?? false).toBe(false);
  });

  it('een grotere grens geeft meer terug, Niets boven de kern minder', () => {
    const more = bestTopUp(missed, ctx({}, { topUpExtra: 30, topUpAbove: 'alles' }));
    const less = bestTopUp(missed, ctx({}, { topUpAbove: 'niets' }));
    expect(more!.sets.after).toBeGreaterThanOrEqual(plan.sets.after);
    expect(less?.sets.after ?? 23).toBeLessThanOrEqual(plan.sets.after);
  });
});

describe('wanneer niet', () => {
  it('instelling uit: niets', () => {
    expect(bestTopUp(missed, ctx({}, { topUpMissed: false }))).toBeUndefined();
  });

  it('krachtdoel Kracht: geen extra sets', () => {
    expect(bestTopUp(missed, ctx({}, { strengthAim: 'kracht' }))).toBeUndefined();
    expect(planTopUp(missed, upperB, ctx({}, { strengthAim: 'kracht' }))).toBe('kracht');
  });

  it('nooit over de weekgrens: een training van vorige week vult niets in deze week', () => {
    const last = ps('old', 'tpl_upper_a', d(-3));
    expect(bestTopUp(last, ctx({ sessions: [last, legs, upperB] }))).toBeUndefined();
    expect(planTopUp(last, upperB, ctx({ sessions: [last, legs, upperB] }))).toBe('andere_week');
  });

  it('een ontvanger die al iets kreeg, gedaan is of nu loopt: niet', () => {
    expect(planTopUp(missed, upperB, ctx({ logs: [log(upperB)] }))).toBe('niet_open');
    expect(planTopUp(missed, upperB, ctx({ openDraft: 'ub' }))).toBe('niet_open');
  });

  it('een keer: al bijgevuld geeft niets meer, en samenvoegen weigert dan ook', () => {
    const plan = bestTopUp(missed, ctx())!;
    const host = { ...upperB, forgeAdd: topUpForgeAdd(plan, 'p1', 'nu') };
    expect(bestTopUp(missed, ctx({ sessions: [missed, legs, host] }))).toBeUndefined();
    const mctx: MergeContext = { sessions: [missed, legs, host], templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today: d(2) };
    expect(planMerge(missed, legs, mctx)).toBe('al_bijgevuld');
  });
});

describe('vervalt vanzelf', () => {
  const plan = bestTopUp(missed, ctx())!;
  const forgeAdd = topUpForgeAdd(plan, 'p1', 'nu');
  const t = byId.get('tpl_upper_b')!;
  it('krijgt de gemiste training alsnog een log, dan de gewone lijst', () => {
    const own = forgeSlotsFor(t, undefined, upperB.scheduledDate);
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: { forgeAdd }, topUpLapsed: (id) => id === 'ua' }))).toBe(setsOf(own));
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: { forgeAdd }, topUpLapsed: (id) => id === 'ua' }))).toBe(setsOf(own));
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: { forgeAdd }, topUpLapsed: () => false }))).toBe(plan.sets.after);
  });

  it('de regel in Week alleen zolang het geldt', () => {
    const host = { ...upperB, forgeAdd };
    expect(topUpNoteFor(host, () => false)).toBe(`+${plan.sets.after - plan.sets.before} sets bijgevuld`);
    expect(topUpNoteFor(host, topUpLapsedFor([missed, host], new Set(['ua']), d(2)))).toBeUndefined();
  });
});

describe('tekst en schrijven', () => {
  const plan = bestTopUp(missed, ctx())!;
  it('het feit eerst, zonder gedachtestreepjes', () => {
    const t = topUpText(plan);
    expect(t.title).toBe('Sets bijvullen');
    expect(t.line.startsWith('Je bovenlichaam A is gemist. In bovenlichaam B van ')).toBe(true);
    for (const s of Object.values(t)) expect(s).not.toMatch(/[–—]/);
  });

  it('één rij, keep, met forgeAdd van dit voorstel; het advies draagt het voorstel', () => {
    const items = topUpItems(plan, 'p9', 'nu');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ plannedSessionId: 'ub', action: 'keep' });
    expect(items[0].forgeAdd?.proposalId).toBe('p9');
    const a = topUpAdvice(plan);
    expect(a.proposal?.trigger).toBe('sets_topped_up');
    expect(a.proposal?.changes[0].forgeAdd?.proposalId).toBe(a.proposal?.id);
  });
});

describe('instellingen', () => {
  it('het advies: aan, 20 procent, de helft; kapotte waarden vallen terug', () => {
    const s = resolveStrengthSettings(undefined);
    expect([s.topUpMissed, s.topUpExtra, s.topUpAbove]).toEqual([true, 20, 'helft']);
    const bad = resolveStrengthSettings({ topUpExtra: 25 as never, topUpAbove: 'veel' as never });
    expect([bad.topUpExtra, bad.topUpAbove]).toEqual([20, 'helft']);
  });
});

describe('niet dubbel (Warden Moet 1)', () => {
  const plan = bestTopUp(missed, ctx())!;
  const host = { ...upperB, forgeAdd: topUpForgeAdd(plan, 'p1', 'nu') };
  const sessions = [missed, legs, host];
  const t = byId.get('tpl_upper_a')!;

  it('bijgevuld: inhalen weigert, in het blad en via een voorstel', () => {
    const toppedUp = toppedUpIds(sessions, new Set(), d(2));
    expect([...toppedUp]).toEqual(['ua']);
    expect(catchUpEligibility(missed, t, { logged: false, today: d(2), caughtUp: false, pause: { toppedUp } })).toEqual({ ok: false, reason: 'topup' });
    const pause = catchUpPause({ leave: undefined, illness: undefined, sessions, templates: byId, programStart: undefined, merge: { loggedIds: new Set(), today: d(2) } });
    expect(qualifiesForCatchUp(missed, t, { sessionId: 'ua', fromDate: d(0), toDate: d(5) } as never, { logged: false, today: d(2), caughtUp: false, pause })).toBe(false);
    // Zonder bijvullen mag het wel: de week telt de gemiste training dus hoogstens één keer.
    const plain = catchUpPause({ leave: undefined, illness: undefined, sessions: [missed, legs, upperB], templates: byId, programStart: undefined, merge: { loggedIds: new Set(), today: d(2) } });
    expect(qualifiesForCatchUp(missed, t, { sessionId: 'ua', fromDate: d(0), toDate: d(5) } as never, { logged: false, today: d(2), caughtUp: false, pause: plain })).toBe(true);
  });

  it('vervalt het bijvullen (ontvanger overgeslagen of voorbij zonder log), dan mag inhalen weer', () => {
    expect(toppedUpIds([missed, legs, { ...host, status: 'skipped' }], new Set(), d(2)).size).toBe(0);
    expect(toppedUpIds(sessions, new Set(), d(5)).size).toBe(0);
    expect(toppedUpIds(sessions, new Set(['ub']), d(5)).has('ua')).toBe(true);
  });
});

describe('tijdsgrens en dezelfde dag (Warden Moet 3, Mag)', () => {
  it('zonder grens geen belofte over de tijdsgrens; met een grens wel', () => {
    const plan = bestTopUp(missed, ctx())!;
    expect(plan.limit).toBe(0);
    expect(topUpText(plan).cost).not.toMatch(/tijdsgrens/);
    const capped = bestTopUp(missed, ctx({ settings: { forgeCapStrength: 90 } }));
    expect(capped?.limit).toBe(90);
    expect(topUpText(capped!).cost).toMatch(/binnen je tijdsgrens/);
  });

  it('een tweede krachttraining met dezelfde spieren op dezelfde dag: die spieren krijgen niets', () => {
    const twin = ps('ua3', 'tpl_upper_a', d(4), { order: 1 });
    const p = planTopUp(missed, upperB, ctx({ sessions: [missed, legs, upperB, twin] }));
    expect(typeof p === 'string' || !p.muscles.some((m) => m.muscle === 'side_delts')).toBe(true);
  });
});

describe('Warden herhaling: elke weg terug sluit een bijgevulde training uit', () => {
  const topup = (from: string) => ({ kind: 'topup' as const, proposalId: 'p1', at: 'x', from: [from], add: [{ exerciseId: 'face-pull', sets: 2 }] });

  it('de instap na een pauze (reentryCatchUp) zet een bijgevulde training niet terug; zonder bijvullen wel', () => {
    const gone = ps('ub', 'tpl_upper_b', d(1));
    const host = ps('ua2', 'tpl_upper_a', d(6));
    const input = (filled: boolean) => ({
      week: { from: d(4), until: d(10), factor: 0.7 },
      pauseFrom: d(0),
      today: d(4),
      plannedSessions: filled ? [gone, { ...host, forgeAdd: topup('ub') }] : [gone, host],
      logs: [],
      templates,
    });
    expect(reentryCatchUp(input(false))?.sessionId).toBe('ub');
    expect(reentryCatchUp(input(true))?.sessionId).not.toBe('ub');
  });

  it('ingehaald na een vervallen bijvulling en de ontvanger terug: het bijvullen geldt niet meer', () => {
    const host = { ...upperB, forgeAdd: topup('ua') };
    const caught = ps('ua-in', 'tpl_upper_a', d(5), { catchUp: { fromId: 'ua', fromDate: d(0) } });
    const skippedMissed = { ...missed, status: 'skipped' as const };
    expect(toppedUpIds([skippedMissed, host, caught], new Set(), d(2)).size).toBe(0);
    const t = byId.get('tpl_upper_b')!;
    const own = forgeSlotsFor(t, undefined, upperB.scheduledDate);
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: host, topUpLapsed: topUpLapsedFor([skippedMissed, host, caught], new Set(), d(2)) }))).toBe(setsOf(own));
    expect(topUpNoteFor(host, topUpLapsedFor([skippedMissed, host, caught], new Set(), d(2)))).toBeUndefined();
    expect(caughtUpFromIds([caught]).has('ua')).toBe(true);
  });

  it('samenvoegen en opnieuw bijvullen alleen dicht zolang het bijvullen geldt', () => {
    const host = { ...upperB, forgeAdd: topup('ua') };
    const mctx = (h: PlannedSession, today = d(2)): MergeContext => ({ sessions: [missed, legs, h], templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today });
    expect(planMerge(missed, legs, mctx(host))).toBe('al_bijgevuld');
    expect(planMerge(missed, legs, mctx({ ...host, status: 'skipped' }))).not.toBe('al_bijgevuld');
  });
});

describe('Warden laatste: zelf verplaatsen naar vandaag of later laat het bijvullen vervallen', () => {
  it('bijgevulde gemiste rij verplaatst naar donderdag: niet meer bijgevuld, regel weg, ontvanger met eigen sets', () => {
    const plan = bestTopUp(missed, ctx())!;
    const host = { ...upperB, forgeAdd: topUpForgeAdd(plan, 'p1', 'nu') };
    const moved = { ...missed, scheduledDate: d(3), status: 'moved' as const };
    const sessions = [moved, legs, host];
    const lapsed = topUpLapsedFor(sessions, new Set(), d(2));
    expect(toppedUpIds(sessions, new Set(), d(2)).size).toBe(0);
    expect(topUpNoteFor(host, lapsed)).toBeUndefined();
    const t = byId.get('tpl_upper_b')!;
    expect(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate, { row: host, topUpLapsed: lapsed }))).toBe(setsOf(forgeSlotsFor(t, undefined, upperB.scheduledDate)));
    // Niet verplaatst: het geldt nog.
    expect(toppedUpIds([missed, legs, host], new Set(), d(2)).has('ua')).toBe(true);
    // Zelf overgeslagen na Akkoord: het blijft staan (besluit).
    expect(topUpLapsedFor([{ ...missed, status: 'skipped' }, legs, host], new Set(), d(2))('ua')).toBe(false);
  });
});
