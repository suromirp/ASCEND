import { describe, it, expect, beforeEach } from 'vitest';
import {
  wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, ProgramsRepo, SettingsRepo, MetaRepo,
} from '../core/database';
import { planRestDayChange } from '../../engine/week/restDayProposal';
import { patternDays } from '../../engine/planning/planPass';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import { addDays, isoWeekday, mondayOfWeek, todayISO } from '../../utils/dates';

// Changing the rest day is a proposal with an honest count: nothing changes before Akkoord, and after it the planning
// run changes nothing more.

const quiet = { phasesChanged: false, added: 0, swapped: 0, removed: 0 };

async function plan(restDay: number) {
  const [sessions, templates, programs, settings] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), SettingsRepo.get()]);
  const program = programs[0];
  const today = todayISO();
  let n = 0;
  return planRestDayChange({
    restDay, sessions, logs: [], templates, today,
    context: {
      today, logs: [], templates, program, blocks: [], restDay, slotDays: patternDays(templates, settings, restDay),
      minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program), newId: () => `rd-${n++}`,
    },
  });
}

describe('changing the rest day is a proposal with Akkoord', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
    await syncProgramHorizon();
  });

  it('counts every training that shifts, also in this and next week, and changes nothing before Akkoord', async () => {
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());
    const result = await plan(3);
    const moves = result.proposal.changes.filter((c) => c.action === 'move');
    expect(moves.length).toBeGreaterThan(2);
    expect(result.near).toBeGreaterThan(0);
    expect(result.proposal.consequences).toContain(String(result.proposal.changes.length));
    // No lock: they stay sessions of the system.
    for (const m of moves) expect(m.restore).toBe(true);
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
  });

  it('names in the first sentence the training that was on the new rest day and where it goes', async () => {
    const result = await plan(3);
    expect(result.proposal.consequences).toMatch(/^Je rustdag wordt woensdag\. .+ (gaat|gaan) van woensdag naar \w+\./);
    // Never the same training twice, although it moves every week.
    const sentences = result.proposal.consequences.split(/(?<=\.) /).filter((x) => / van woensdag naar /.test(x));
    expect(new Set(sentences).size).toBe(sentences.length);
  });

  it('after Akkoord nothing is on the new rest day anymore, and the planning round after it writes nothing', async () => {
    const result = await plan(3);
    const sessions = await PlannedSessionsRepo.getAll();
    const applied = applyPlanChangeItems(result.proposal.changes, sessions, undefined, { by: 'proposal', proposalId: result.proposal.id, at: new Date().toISOString() });
    expect(applied.unsupported).toEqual([]);
    const ids = new Set(applied.sessions.map((s) => s.id));
    for (const s of sessions) if (!ids.has(s.id)) await PlannedSessionsRepo.delete(s.id);
    for (const s of applied.sessions) await PlannedSessionsRepo.put(s);
    await SettingsRepo.set({ restDay: 3 });
    await MetaRepo.set('appliedRestDay', 3);
    expect(await syncProgramHorizon()).toEqual(quiet);
    const from = addDays(mondayOfWeek(todayISO()), 7);
    const onRestDay = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= from && s.status !== 'skipped' && isoWeekday(s.scheduledDate) === 3);
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    expect(onRestDay.filter((s) => templates.get(s.templateId)?.type !== 'recovery')).toEqual([]);
  });
});
