import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, ProgramsRepo, SettingsRepo } from './database';
import { planRestDayChange } from '../engine/restDayProposal';
import { patternDays } from '../engine/planPass';
import { restDayRhythmAdvice, REST_RHYTHM_RULE } from '../engine/restDayAdvice';
import { applyPlanChangeItems } from '../engine/proposalEngine';
import { resolveVariantDuration } from '../engine/substitutions';
import { addDays, mondayOfWeek, todayISO } from '../utils/dates';
import type { SessionLog } from '../models/training';
import type { LeavePeriod } from '../models/leave';
import type { IllnessEpisode } from '../models/illness';

// I-434: met de gewone week (Herstel op maandag) en acht weken waarin je op maandag trainde en op vrijdag nooit,
// is de vrijdag het advies, met een voorstel dat niets laat vervallen en niets op slot zet.

const logOn = (date: string): SessionLog => ({ id: `log-${date}`, templateId: 'tpl_upper_a', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 45, rpe: 6, source: 'manual' }) as SessionLog;

async function fixture() {
  const [sessions, templates, programs, settings] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), SettingsRepo.get()]);
  const program = programs[0];
  const today = todayISO();
  const first = addDays(mondayOfWeek(today), -56);
  const logs: SessionLog[] = [];
  for (let w = 0; w < 8; w++) for (const wd of [0, 1, 3, 5, 6]) logs.push(logOn(addDays(first, w * 7 + wd)));
  let n = 0;
  const plan = (restDay: number) => {
    const result = planRestDayChange({
      restDay, sessions, logs: [], templates, today,
      context: { today, logs: [], templates, program, blocks: [], restDay, slotDays: patternDays(templates, settings, restDay), minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program), newId: () => `rr-${n++}` },
    });
    return { proposal: result.proposal, remaining: result.remaining };
  };
  const advice = (over: Partial<Parameters<typeof restDayRhythmAdvice>[0]> = {}) => restDayRhythmAdvice({ today, restDay: 1, logs, sessions, templates, weekendBlock: true, responded: () => false, plan, ...over });
  return { sessions, advice };
}

describe('rustdag uit je eigen gedrag (I-434)', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
    await syncProgramHorizon();
  });

  it('stelt de vrijdag voor met een voorstel dat de verhuizing noemt en niets op slot zet', async () => {
    const { sessions, advice } = await fixture();
    const [a] = advice();
    expect(a).toBeDefined();
    expect(a.ruleId).toBe(REST_RHYTHM_RULE);
    expect(a.restDayRhythm).toEqual({ restDay: 5 });
    expect(a.lead).toBe('Je traint op maandag in 8 van de 8 weken. Vrijdag was vrij in 8 van de 8.');
    expect(a.proposal!.consequences).toMatch(/^Je rustdag wordt vrijdag\. /);
    expect(a.proposal!.changes.some((c) => c.action === 'remove')).toBe(false);
    // Een patroonslot: de rijen staan waar het systeem ze plant, niet vast.
    for (const c of a.proposal!.changes.filter((x) => x.action === 'move')) expect(c.restore).toBe(true);
    const applied = applyPlanChangeItems(a.proposal!.changes, sessions, undefined, { by: 'proposal', proposalId: a.proposal!.id, at: new Date().toISOString() });
    expect(applied.unsupported).toEqual([]);
    const moved = new Set(a.proposal!.changes.map((c) => c.plannedSessionId));
    expect(applied.sessions.filter((s) => moved.has(s.id) && s.lock)).toEqual([]);
  });

  it('zwijgt na Liever niet, bij Uit en bij een rustiger instap', async () => {
    const { advice } = await fixture();
    const [a] = advice();
    expect(advice({ responded: (id) => id === a.id })).toEqual([]);
    expect(advice({ on: false })).toEqual([]);
    expect(advice({ quiet: true })).toEqual([]);
    expect(advice({ weekendBlock: false })).toEqual([]);
  });

  it('telt weken met een vakantie of ziekte niet mee: dan zijn er te weinig weken', async () => {
    const { advice } = await fixture();
    const first = addDays(mondayOfWeek(todayISO()), -56);
    const leave = [{ id: 'l1', kind: 'no_training', startDate: addDays(first, 2), endDate: addDays(first, 3) }, { id: 'l2', kind: 'no_training', startDate: addDays(first, 9), endDate: addDays(first, 9) }, { id: 'l3', kind: 'no_training', startDate: addDays(first, 16), endDate: addDays(first, 16) }] as LeavePeriod[];
    expect(advice({ leave })).toEqual([]);
    const ill = [{ id: 'i1', kind: 'below_neck', startDate: addDays(first, 23), endDate: addDays(first, 24) }, { id: 'i2', kind: 'below_neck', startDate: addDays(first, 30), endDate: addDays(first, 30) }, { id: 'i3', kind: 'below_neck', startDate: addDays(first, 37), endDate: addDays(first, 37) }] as IllnessEpisode[];
    expect(advice({ illnessEpisodes: ill })).toEqual([]);
    expect(advice()).toHaveLength(1);
  });

  it('zwijgt als je rustdag al de vrijdag is', async () => {
    const { advice } = await fixture();
    expect(advice({ restDay: 5 })).toEqual([]);
  });
});
