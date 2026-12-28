import { describe, expect, it } from 'vitest';
import type { PlannedSession } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { isTestOrRace } from '../planning/templateRoles';
import { nl } from '../../text/place/nl';
import { placeReason, purposeOf } from './placeReason';


const { templates } = buildDefaultProgramData();

// A made-up week; Monday is day 1.
const base: PlannedSession = { id: 's1', templateId: 'tpl_tempo_run', scheduledDate: '2026-11-04', weekStartDate: '2026-11-02', status: 'planned', order: 0 };

function proposal(over: Partial<PlanChangeProposal> = {}): PlanChangeProposal {
  return {
    id: 'p1', trigger: 'session_skipped', issue: 'Extra herstel na je lange loop', alternatives: [], consequences: '', explanation: '',
    createdAt: '2026-10-30T07:00:00.000Z', resolvedAt: '2026-10-30T07:05:00.000Z', resolution: 'accepted',
    changes: [{ plannedSessionId: 's1', action: 'move', fromDate: '2026-11-03', toDate: '2026-11-04', reason: 'Een dag later voor frisse benen.' }],
    ...over,
  };
}

describe('why a training is on its day', () => {
  it('follows the week pattern when the day is the fixed day', () => {
    const r = placeReason({ session: base, proposals: [], patternDay: 3 });
    expect(r.kind).toBe('pattern');
    expect(r.text).toBe('De vaste dag voor deze training is woensdag.');
  });

  it('first says what the training is for', () => {
    const template = templates.find((t) => t.id === 'tpl_tempo_run');
    expect(placeReason({ session: base, proposals: [], patternDay: 3, template }).text).toBe('Met de snelle stukken leer je een hoger tempo volhouden. De vaste dag voor deze training is woensdag.');
  });

  it('every training that can be planned has a purpose that fits its kind', () => {
    // Read next to the name of the training: a new one gets its line here.
    const kinds: Record<keyof typeof nl.purpose, string[]> = {
      walkJog: ['tpl_walk_jog', 'tpl_walk_jog_long'], walk: ['tpl_walk'], rest: ['tpl_herstel'],
      legs: ['tpl_lower_a', 'tpl_lower_b'], upper: ['tpl_upper_a', 'tpl_upper_b'], wholeBody: ['tpl_full_body', 'tpl_bodyweight'],
      race: ['tpl_race'], test: ['tpl_test_run'], longRun: ['tpl_long_run'], hills: ['tpl_hill_intervals', 'tpl_hills_descent'],
      fastRun: ['tpl_tempo_run', 'tpl_intervals', 'tpl_fartlek', 'tpl_progression_run'],
      easyRun: ['tpl_easy_run', 'tpl_strides_run', 'tpl_recovery_run', 'tpl_hill_easy'],
      hike: ['tpl_mountain_hike', 'tpl_hike_day_one', 'tpl_ijktocht', 'tpl_ruck_walk'],
      stairs: ['tpl_stairs_down'], uphill: ['tpl_bergconditie'], bike: ['tpl_bike'],
    };
    const expected = Object.fromEntries(Object.entries(kinds).flatMap(([kind, ids]) => ids.map((id) => [id, nl.purpose[kind as keyof typeof nl.purpose]])));
    expect(Object.fromEntries(templates.map((t) => [t.id, purposeOf(t)]))).toEqual(expected);
  });

  it('never says that something was not saved: without a trace it says the day of the plan, and that you can move it', () => {
    const r = placeReason({ session: base, proposals: [], patternDay: 5 });
    expect(r.kind).toBe('unknown');
    expect(r.text).toBe('De vaste dag is vrijdag, maar deze keer staat hij op woensdag.');
    expect(placeReason({ session: base, proposals: [] }).text).toBe('In je plan staat deze training op woensdag.');
    const easy = templates.find((t) => t.id === 'tpl_easy_run');
    expect(placeReason({ session: base, proposals: [], template: easy, today: '2026-11-02' }).text).toBe(`${nl.purpose.easyRun} ${nl.movable}`);
    expect(placeReason({ session: base, proposals: [], template: easy }).text).toBe(`${nl.purpose.easyRun} In je plan staat deze training op woensdag.`);
  });

  it('a walk says what it is for and does not offer to be moved', () => {
    const walk = templates.find((t) => t.id === 'tpl_walk');
    expect(placeReason({ session: base, proposals: [], template: walk, today: '2026-11-02' }).text).toBe(nl.purpose.walk);
  });

  it('a race is on the day you chose, not on a day of the plan', () => {
    const race = templates.find((t) => t.id === 'tpl_race');
    expect(placeReason({ session: base, proposals: [], template: race, patternDay: 5 }).text).toBe(nl.purpose.race);
  });

  it('a race or test is never offered to be moved', () => {
    for (const t of templates.filter(isTestOrRace)) expect(placeReason({ session: base, proposals: [], template: t, today: '2026-11-02' }).text).not.toContain(nl.movable);
  });

  it('names the proposal that moved it, with the day of Akkoord and the reason', () => {
    const s: PlannedSession = { ...base, status: 'moved', movedFromDate: '2026-11-03', lock: { by: 'proposal', proposalId: 'p1', at: '2026-10-30T07:05:00.000Z' } };
    const r = placeReason({ session: s, proposals: [proposal()], patternDay: 2 });
    expect(r.kind).toBe('proposal');
    expect(r.text).toBe('Verplaatst van di 3 nov via het voorstel "Extra herstel na je lange loop", Akkoord op vr 30 okt. Een dag later voor frisse benen.');
  });

  it('finds the proposal by the lock even without an id, the last accepted and not reverted one', () => {
    const s: PlannedSession = { ...base, status: 'moved', movedFromDate: '2026-11-03', lock: { by: 'proposal', at: '2026-10-31T07:05:00.000Z' } };
    const older = proposal({ id: 'p0', issue: 'Ouder voorstel', resolvedAt: '2026-10-20T07:00:00.000Z', createdAt: '2026-10-20T07:00:00.000Z' });
    const reverted = proposal({ id: 'p2', issue: 'Teruggedraaid', resolvedAt: '2026-10-31T07:00:00.000Z', createdAt: '2026-10-31T07:00:00.000Z' });
    const undo = proposal({ id: 'p3', revertsProposalId: 'p2', changes: [] });
    const r = placeReason({ session: s, proposals: [older, reverted, undo], patternDay: 2 });
    expect(r.text).toContain('"Ouder voorstel"');
  });

  it('for a summarised proposal without changes still says the title and the day', () => {
    const s: PlannedSession = { ...base, lock: { by: 'proposal', proposalId: 'p1', at: '2026-10-30T07:05:00.000Z' } };
    const r = placeReason({ session: s, proposals: [proposal({ changes: [], summarizedAt: '2027-01-01T00:00:00.000Z' })], patternDay: 2 });
    expect(r.text).toBe('Via het voorstel "Extra herstel na je lange loop", Akkoord op vr 30 okt.');
  });

  it('falls back to the day of the lock when the proposal no longer exists', () => {
    const s: PlannedSession = { ...base, lock: { by: 'proposal', proposalId: 'weg', at: '2026-10-28T09:00:00.000Z' } };
    expect(placeReason({ session: s, proposals: [], patternDay: 2 }).text).toBe('Via een voorstel, Akkoord op wo 28 okt.');
  });

  it('a proposal that changed only the length: the slot comes from the week pattern, the proposal added', () => {
    const s: PlannedSession = { ...base, plannedMinutes: 30, movedFromDate: '2026-11-04', status: 'moved', lock: { by: 'proposal', proposalId: 'p1', at: '2026-11-04T06:00:00.000Z' } };
    const p = proposal({ issue: 'Minder tijd vandaag', resolvedAt: '2026-11-04T06:00:00.000Z', changes: [{ plannedSessionId: 's1', action: 'move', fromDate: '2026-11-04', toDate: '2026-11-04', plannedMinutes: 30 }] });
    const r = placeReason({ session: s, proposals: [p], patternDay: 3 });
    expect(r.kind).toBe('pattern');
    expect(r.extra).toBe('Het voorstel "Minder tijd vandaag" (Akkoord op wo 4 nov) veranderde alleen de lengte.');
  });

  it('a proposal on the same day does not erase an earlier move', () => {
    const s: PlannedSession = { ...base, plannedMinutes: 30, movedFromDate: '2026-11-03', status: 'moved', lock: { by: 'proposal', proposalId: 'p1', at: '2026-11-04T06:00:00.000Z' } };
    const p = proposal({ issue: 'Minder tijd vandaag', resolvedAt: '2026-11-04T06:00:00.000Z', changes: [{ plannedSessionId: 's1', action: 'move', fromDate: '2026-11-04', toDate: '2026-11-04', plannedMinutes: 30 }] });
    expect(placeReason({ session: s, proposals: [p], patternDay: 2 }).text).toBe('Eerst stond hij op di 3 nov, maar je plan is daarna aangepast.');
  });

  it('what you moved yourself is yours, with the day', () => {
    const s: PlannedSession = { ...base, status: 'moved', movedFromDate: '2026-11-05', lock: { by: 'user', at: '2026-11-01T18:00:00.000Z' } };
    const r = placeReason({ session: s, proposals: [], patternDay: 4 });
    expect(r.kind).toBe('yours');
    expect(r.text).toBe('Je zette hem hier zelf neer op zo 1 nov. Hij stond op do 5 nov.');
  });

  it('an old move without a lock is yours too', () => {
    const s: PlannedSession = { ...base, status: 'moved', movedFromDate: '2026-11-05' };
    expect(placeReason({ session: s, proposals: [] }).text).toBe('Je verplaatste hem zelf. Hij stond op do 5 nov.');
  });

  it('a caught-up training says where it came from', () => {
    const s: PlannedSession = { ...base, catchUp: { fromId: 's0', fromDate: '2026-10-29' }, lock: { by: 'user', at: '2026-11-02T08:00:00.000Z' } };
    expect(placeReason({ session: s, proposals: [] }).text).toBe('Verplaatst: hij stond op do 29 okt en ging toen niet door.');
  });

  it('a vacation or trek names the period', () => {
    const trek: LeavePeriod = { id: 'l1', kind: 'trek', startDate: '2026-11-06', endDate: '2026-11-08', trek: { name: 'Rondje heide', terrain: 'uneven_trail', tent: false, importance: 'training' } };
    const off: LeavePeriod = { id: 'l2', kind: 'no_training', startDate: '2026-11-05', endDate: '2026-11-05' };
    const moved: PlannedSession = { ...base, movedFromDate: '2026-11-05', leave: { periodId: 'l2', role: 'moved', from: '2026-11-05' } };
    expect(placeReason({ session: moved, proposals: [], leavePeriods: [trek, off] }).text).toBe('Hij schoof hierheen voor je vakantie. Hij stond op do 5 nov.');
    const placed: PlannedSession = { ...base, scheduledDate: '2026-11-06', leave: { periodId: 'l1', role: 'placed', from: '2026-11-06' } };
    expect(placeReason({ session: placed, proposals: [], leavePeriods: [trek, off] }).text).toBe('Je tocht "Rondje heide" zette hem hier.');
    const unknown: PlannedSession = { ...base, leave: { periodId: 'weg', role: 'placed' } };
    expect(placeReason({ session: unknown, proposals: [] }).text).toBe('Een vrije periode zette hem hier.');
  });

  it('the planning run: a swap for the test, recovery after a goal, or a shift without a saved rule', () => {
    const swap: PlannedSession = { ...base, raceBlock: { pair: 'x', from: '2026-11-03', to: '2026-11-04' } };
    expect(placeReason({ session: swap, proposals: [] }).kind).toBe('rule');
    expect(placeReason({ session: swap, proposals: [] }).text).toBe('De planning ruilde hem van di 3 nov naar hier, zodat je tempoloop of test niet naast zware benen staat.');
    const after: PlannedSession = { ...base, afterGoal: { templateId: 'tpl_intervals', date: '2026-11-01' } };
    expect(placeReason({ session: after, proposals: [], patternDay: 3 }).text).toBe('De vaste dag voor deze training is woensdag.');
    expect(placeReason({ session: after, proposals: [], patternDay: 3 }).extra).toBe('Na je doel van zo 1 nov maakte de planning er een rustige loop van.');
    const sys: PlannedSession = { ...base, movedFromDate: '2026-11-03' };
    expect(placeReason({ session: sys, proposals: [] }).text).toBe('Eerst stond hij op di 3 nov, maar je plan is daarna aangepast.');
  });

  it('an exercise that came back by itself is no proposal: you gave no Akkoord', () => {
    const back: PlannedSession = { ...base, forgeAdd: { kind: 'catchup', proposalId: 'c', at: '2026-11-02T10:00:00.000Z', from: ['l'], add: [{ slot: 'ex1', templateId: 'tpl_upper_a', sets: 3, fromId: 'l' }] } };
    expect(placeReason({ session: back, proposals: [], patternDay: 3 }).text).toBe('De vaste dag voor deze training is woensdag.');
  });
});
