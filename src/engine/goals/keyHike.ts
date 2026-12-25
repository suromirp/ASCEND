// The key hike: a hike that may be worth the drive, whatever the outdoor clock in placeAdvice.ts says, because you
// test your gear and your body under real conditions. It is the dress rehearsal or the first time with the pack
// weight of the trek. When both apply, the rehearsal counts. Nothing is stored or planned here.

import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { progressionTarget } from '../planning/programProgression';
import { plannedMinutesOf } from '../planning/substitutions';
import { walkKind } from '../route/routeTarget';
import { templateSport } from '../history/sports';

// The window of the rehearsal, in days before the trek. The last ten days bring no new or larger descent.
const REHEARSAL_FROM_DAYS = 56;
const REHEARSAL_UNTIL_DAYS = 10;
/** A rehearsal is about one day of the trek, so a hike under three hours does not count. A rule of thumb. */
export const REHEARSAL_MIN_MINUTES = 180;

export type KeyHike = { kind: 'rehearsal' } | { kind: 'firstPack'; packKg: number; tripPackKg: number };

export interface KeyHikeInput {
  template: SessionTemplate;
  date: string;
  today: string;
  /** In minutes, as the Briefing shows it. */
  minutes: number;
  /** The first day of the trek. Without a trek there is no rehearsal. */
  tripDate?: string;
  /**
   * For the pack ladder and the pack weight. Without a program there is no first time with the weight of the trek.
   */
  program?: Program | null;
  logs?: readonly SessionLog[];
  sessionId?: string;
  plannedSessions?: readonly PlannedSession[];
  templates?: readonly SessionTemplate[];
}

const isWalk = (t: SessionTemplate) => walkKind(t) === 'walk' || (templateSport(t) === 'hiking' && t.type !== 'recovery');

// From the pack ladder of the program, otherwise from the template.
function packOf(t: SessionTemplate, date: string, program: Program | null | undefined): number {
  return progressionTarget(t, program ?? undefined, date)?.step.backpackKg ?? t.outdoorTarget?.backpackWeightKg ?? 0;
}

const logPack = (l: SessionLog) => l.outdoorData?.backpackWeightKg ?? 0;

// The other planned hikes that can still happen.
function openWalks(input: KeyHikeInput): { p: PlannedSession; t: SessionTemplate }[] {
  const done = new Set((input.logs ?? []).map((l) => l.plannedSessionId).filter(Boolean));
  const out: { p: PlannedSession; t: SessionTemplate }[] = [];
  for (const p of input.plannedSessions ?? []) {
    if (p.id === input.sessionId || p.status === 'skipped' || done.has(p.id) || p.scheduledDate < input.today) continue;
    const t = input.templates?.find((x) => x.id === p.templateId);
    if (t && isWalk(t)) out.push({ p, t });
  }
  return out;
}

const before = (a: { date: string; id: string }, b: { date: string; id: string }) => a.date < b.date || (a.date === b.date && a.id < b.id);

function isRehearsal(input: KeyHikeInput): boolean {
  // Without a plan nobody knows whether this is the longest one.
  if (!input.tripDate || !input.plannedSessions || !input.templates) return false;
  const inWindow = (date: string) => {
    const d = daysBetween(date, input.tripDate as string);
    return d > REHEARSAL_UNTIL_DAYS && d <= REHEARSAL_FROM_DAYS;
  };
  const minutes = Math.round(input.minutes);
  if (!inWindow(input.date) || minutes < REHEARSAL_MIN_MINUTES) return false;
  const own = { date: input.date, id: input.sessionId ?? '' };
  for (const { p, t } of openWalks(input)) {
    if (!inWindow(p.scheduledDate)) continue;
    const m = Math.round(plannedMinutesOf(p, t, input.program));
    if (m > minutes || (m === minutes && before({ date: p.scheduledDate, id: p.id }, own))) return false;
  }
  // A hike of this length in the window means the rehearsal is behind you.
  for (const l of input.logs ?? []) {
    if (l.plannedSessionId && l.plannedSessionId === input.sessionId) continue;
    const t = input.templates?.find((x) => x.id === l.templateId);
    if ((t ? isWalk(t) : l.type === 'hiking') && inWindow(l.completedDate) && l.completedDate < input.date && l.durationMinutes >= minutes) return false;
  }
  return true;
}

function firstPack(input: KeyHikeInput): KeyHike | undefined {
  const trip = input.program?.packTargetKg;
  if (!trip || !Number.isFinite(trip) || trip <= 0) return undefined;
  const packKg = packOf(input.template, input.date, input.program);
  if (packKg < trip) return undefined;
  if ((input.logs ?? []).some((l) => l.completedDate < input.date && logPack(l) >= trip)) return undefined;
  const own = { date: input.date, id: input.sessionId ?? '' };
  for (const { p, t } of openWalks(input)) {
    if (before({ date: p.scheduledDate, id: p.id }, own) && packOf(t, p.scheduledDate, input.program) >= trip) return undefined;
  }
  return { kind: 'firstPack', packKg, tripPackKg: trip };
}

export function keyHikeOf(input: KeyHikeInput): KeyHike | undefined {
  if (!isWalk(input.template)) return undefined;
  if (isRehearsal(input)) return { kind: 'rehearsal' };
  return firstPack(input);
}
