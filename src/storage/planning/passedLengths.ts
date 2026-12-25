// The lengths of the trainings behind you, under one meta key (engine/planning/passedLengths.ts). It goes along in the
// backup. Nothing here throws: without it the app shows the lengths of the program of now, as it always did.

import type { TrainingGoal } from '../../models/goals';
import type { PlanChangeProposal } from '../../models/planChange';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { durationScopeFor, type DurationSettings } from '../../engine/history/durationScope';
import { keepPassedLengths, readPassedLengths, setPassedLengths, type PassedLengths } from '../../engine/planning/passedLengths';
import { plannedMinutesOf, recentSessionMaxima, withDurationScope, withRecentMaxima } from '../../engine/planning/substitutions';
import { localDateOf, mondayOfWeek } from '../../utils/dates';
import { getDB, MetaRepo, PlanChangeProposalsRepo } from '../core/database';
import { afterWipe } from '../core/databaseBackupWrites';

export const PASSED_LENGTHS_KEY = 'passedLengths';

afterWipe(() => setPassedLengths(undefined));

interface PassedInput {
  today: string;
  program: Program | null;
  templates: SessionTemplate[];
  sessions: PlannedSession[];
  logs: SessionLog[];
  settings: DurationSettings;
  goals: TrainingGoal[];
  raceDates: ReadonlySet<string>;
}

// Before the last change you accepted the program may have been another one, and before this week the app itself.
const firstCertainDay = (proposals: readonly PlanChangeProposal[], today: string): string =>
  [mondayOfWeek(today), ...proposals.flatMap((p) => (p.resolution === 'accepted' && p.resolvedAt ? [localDateOf(p.resolvedAt)] : []))].filter((d) => d <= today).reduce((a, b) => (a > b ? a : b));

// An import or a wipe in between wins: the next refresh keeps the lengths of what then stands there.
async function putUnlessChanged(was: unknown, next: PassedLengths): Promise<boolean> {
  const tx = (await getDB()).transaction('meta', 'readwrite');
  const same = JSON.stringify(await tx.store.get(PASSED_LENGTHS_KEY)) === JSON.stringify(was);
  if (same) await tx.store.put(next, PASSED_LENGTHS_KEY);
  await tx.done;
  return same;
}

/** Keeps what passed since the last time. Call it after the registers are set and before anything changes the plan. */
export async function keepPassed(input: PassedInput): Promise<void> {
  const { today, program, templates, sessions, logs, settings, goals, raceDates } = input;
  try {
    const raw = await MetaRepo.get<unknown>(PASSED_LENGTHS_KEY);
    const stored = readPassedLengths(raw);
    // What is worked out below reads the register too: an import may have brought other lengths, or none.
    setPassedLengths(stored);
    const proposals = stored ? [] : await PlanChangeProposalsRepo.getAll();
    const byId = new Map(templates.map((t) => [t.id, t]));
    // As on the day itself: what you logged on it or after it did not count yet.
    const days = new Map<string, { scope: ReturnType<typeof durationScopeFor>; maxima: ReturnType<typeof recentSessionMaxima> }>();
    const on = (date: string) => {
      const known = days.get(date);
      if (known) return known;
      const before = logs.filter((l) => l.completedDate < date);
      const day = { scope: durationScopeFor(settings, before, templates, program, date, goals), maxima: recentSessionMaxima(before, date, raceDates) };
      days.set(date, day);
      return day;
    };
    const next = keepPassedLengths({
      stored, rows: sessions, today, doneOn: new Map(logs.flatMap((l): [string, string][] => (l.plannedSessionId ? [[l.plannedSessionId, l.completedDate]] : []))),
      firstDay: () => firstCertainDay(proposals, today),
      minutesOn: (row, day) => {
        const t = byId.get(row.templateId);
        if (!t) return undefined;
        const { scope, maxima } = on(day);
        return Math.round(withDurationScope(scope, () => withRecentMaxima(maxima, () => plannedMinutesOf(row, t, program))));
      },
    });
    if (JSON.stringify(next) !== JSON.stringify(raw) && !(await putUnlessChanged(raw, next))) return;
    setPassedLengths(next);
  } catch (err) {
    console.error('Lengtes van voorbije trainingen bewaren mislukt:', err);
  }
}
