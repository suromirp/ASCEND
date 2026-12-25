// A duration or kind never changes silently after a sport. With football as a heavy fixed day the week check must
// propose a change to a hard run, never write it by itself. Run with TZ=Europe/Amsterdam.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, SettingsRepo, SessionLogsRepo, PlannedSessionsRepo, SessionTemplatesRepo, ProgramsRepo } from '../core/database';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { SessionLog, PlannedSession, SessionTemplate } from '../../models/training';
import type { SportHandlingMap } from '../../engine/history/sportRole';
import { isHardRun } from '../../engine/planning/scheduler';
import { withCountingSports } from '../../engine/history/sportTemplate';
import { patternDays } from '../../engine/planning/planPass';
import { weekNotice } from '../../engine/week/weekFixProposal';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import { planCheckRecord } from '../../engine/forge/program/repairAudit';
import type { CheckInput } from '../../engine/week/weekValidator';

const NOW = '2026-11-23T08:00:00';
const TODAY = '2026-11-23';
// Football on Tuesday and Thursday and padel on Friday, all heavy. With the hill intervals on Saturday that is four
// hard days in a week of six training days, where three is the limit (hardDayLimit).
const FOOTBALL: SportHandlingMap = {
  football: { role: 'fixed', fixed: [{ day: 2, minutes: 90, intensity: 'high' }, { day: 4, minutes: 90, intensity: 'high' }] },
  padel: { role: 'fixed', fixed: [{ day: 5, minutes: 60, intensity: 'high' }] },
};

function fakeLog(i: number, daysAgo: number, templateId: string, minutes: number, km: number): SessionLog {
  const date = addDays(TODAY, -daysAgo);
  return {
    id: `fake_log_${i}`, templateId, type: 'cardio', completedDate: date, completedAt: `${date}T18:00:00`, variant: 'full', durationMinutes: minutes, rpe: 6, source: 'manual',
    cardioData: { durationMinutes: minutes, distanceKm: km, environment: 'outdoor', source: 'manual' },
  };
}

async function open(build: string) {
  await runBootMigrations({ build });
  await primePlanningRegisters();
  return syncProgramHorizon();
}

async function hardRunsNear() {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const until = addDays(mondayOfWeek(TODAY), 13);
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.scheduledDate >= TODAY && s.scheduledDate <= until && s.status !== 'skipped' && !s.fixed)
    .filter((s) => { const t = templates.get(s.templateId); return !!t && isHardRun(t); })
    .map((s) => `${s.id}|${s.templateId}|${s.plannedMinutes ?? ''}`)
    .sort();
}

// What Week reads: the stored plan with the sports as templates, as weekCheckInput does.
async function weekInput(): Promise<CheckInput> {
  const [sessions, logs, stored, programs, settings] = await Promise.all([PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), SettingsRepo.get()]);
  const templates = withCountingSports(stored, settings);
  const program = programs[0] ?? null;
  const restDay = settings.restDay ?? 1;
  return {
    sessions, logs, templates, today: TODAY, restDay, program, slotDays: patternDays(templates, settings, restDay),
    minutesOf: (s: PlannedSession, t: SessionTemplate) => resolveVariantDuration(t, 'full', s.scheduledDate, program),
  };
}

// The rows as they are stored, without what every start sets again.
async function rows() {
  return (await PlannedSessionsRepo.getAll()).map((s) => `${s.id}|${s.templateId}|${s.scheduledDate}|${s.status}|${s.plannedMinutes ?? ''}`).sort();
}

describe('a duration or kind does not change silently after a sport', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
    await wipeAllData();
    await runBootMigrations({ seedProgram: true });
    for (const l of [fakeLog(1, 2, 'tpl_easy_run', 40, 6), fakeLog(2, 4, 'tpl_long_run', 75, 11), fakeLog(3, 9, 'tpl_easy_run', 35, 5.5), fakeLog(4, 16, 'tpl_easy_run', 45, 7)]) await SessionLogsRepo.put(l);
    // The state without a sport: the first start may update the plan.
    await open('stand');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('adding football on Zwaar: the hard run stays hard until you give Akkoord (the advice)', async () => {
    const before = await hardRunsNear();
    expect(before.length).toBeGreaterThan(0);
    await SettingsRepo.set({ sportHandling: FOOTBALL });
    const sync = await open('voetbal');
    // No hard training was changed silently in this week or the next.
    expect(sync.repairs?.lines.filter((l) => l.includes('harde training minder')) ?? []).toEqual([]);
    expect(await hardRunsNear()).toEqual(before);
  });

  it('with Vanzelf, with a notice: converted, and the audit record gets the change with the minutes before and after', async () => {
    await SettingsRepo.set({ sportHandling: FOOTBALL, sportDurationChange: 'auto' });
    const sync = await open('voetbal-vanzelf');
    const hard = sync.repairs?.lines.filter((l) => l.includes('harde training minder')) ?? [];
    expect(hard.length).toBeGreaterThan(0);
    const items = sync.repairs?.items ?? [];
    expect(items.some((c) => c.templateId === 'tpl_easy_run' && typeof c.fromMinutes === 'number' && typeof c.toMinutes === 'number')).toBe(true);
  });

  it('Week shows it as Let op with a proposal, with the minutes before and after; after Akkoord the easy run stays', async () => {
    await SettingsRepo.set({ sportHandling: FOOTBALL });
    await open('voetbal');
    const monday = mondayOfWeek(TODAY);
    let found: { concern: ReturnType<typeof weekNotice>['concerns'][number]; fix: ReturnType<typeof weekNotice>['fixes'][string] } | undefined;
    for (const week of [monday, addDays(monday, 7)]) {
      const notice = weekNotice(await weekInput(), week, true);
      const concern = notice.concerns.find((c) => c.rule === 'HARD-DAYS');
      if (concern && notice.fixes[concern.key]) { found = { concern, fix: notice.fixes[concern.key] }; break; }
    }
    expect(found).toBeDefined();
    const { concern, fix } = found!;
    expect(concern.headline).toMatch(/^Met (voetbal|padel) op \w+ past er deze week een harde training minder\.$/);
    expect(fix.effect).toMatch(/rustige duurloop van \d+ minuten in plaats van \d+\./);
    const change = fix.proposal!.changes.find((c) => c.templateId === 'tpl_easy_run');
    expect(change).toBeDefined();
    expect(typeof change!.fromMinutes).toBe('number');
    expect(typeof change!.toMinutes).toBe('number');

    // Akkoord: the change with its lock, stored as planChangeActions does.
    const applied = applyPlanChangeItems(fix.proposal!.changes, await PlannedSessionsRepo.getAll(), undefined, { by: 'proposal', proposalId: fix.proposal!.id, at: NOW });
    expect(applied.unsupported).toEqual([]);
    for (const s of applied.sessions) await PlannedSessionsRepo.put(s);
    await open('na-akkoord');
    const after = (await PlannedSessionsRepo.getAll()).find((s) => s.id === change!.plannedSessionId);
    expect(after?.templateId).toBe('tpl_easy_run');
  });

  it('three openings in a row: the second and third change nothing and report nothing', async () => {
    await SettingsRepo.set({ sportHandling: FOOTBALL });
    await open('een');
    const first = await rows();
    for (const build of ['twee', 'drie']) {
      const sync = await open(build);
      expect(sync.repairs?.lines ?? []).toEqual([]);
      expect(await rows()).toEqual(first);
    }
  });

  it('the audit record of a round on Vanzelf holds the changes, a new record per round', async () => {
    await SettingsRepo.set({ sportHandling: FOOTBALL, sportDurationChange: 'auto' });
    const sync = await open('voetbal-vanzelf');
    const record = planCheckRecord(sync.repairs!, 'plan_check_1', NOW);
    expect(record.trigger).toBe('plan_check');
    expect(record.resolution).toBe('accepted');
    expect(record.changes.length).toBeGreaterThan(0);
    for (const c of record.changes) {
      expect(c.action).toBe('move');
      expect(typeof c.fromMinutes).toBe('number');
      expect(typeof c.toMinutes).toBe('number');
    }
    // After that there is nothing left to do: no second record.
    const again = await open('voetbal-vanzelf-2');
    expect(again.repairs?.lines ?? []).toEqual([]);
  });

  it('without sport the setting makes no difference', async () => {
    await SettingsRepo.set({ sportDurationChange: 'auto' });
    const auto = await open('zonder-auto');
    const autoRows = await rows();
    await SettingsRepo.set({ sportDurationChange: 'propose' });
    const propose = await open('zonder-voorstel');
    expect(auto.repairs?.lines ?? []).toEqual([]);
    expect(propose.repairs?.lines ?? []).toEqual([]);
    expect(await rows()).toEqual(autoRows);
  });
});
