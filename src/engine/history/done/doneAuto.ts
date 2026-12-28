// The screen after a training that opens by itself, for what the watch ticked off: which logs wait for it, in which
// order, when it may open, and whether it asks how it felt. Writes nothing.

import type { SessionLog } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import type { AutoLogged } from '../../core/autoTick';
import type { RoleCarrier } from '../../planning/templateRoles';
import { isRestLog } from '../savedMoments';

export interface WaitingInput {
  state: { use: { activities: boolean }; autoLogged: readonly AutoLogged[] } | null | undefined;
  logs: readonly SessionLog[];
  templates?: Iterable<RoleCarrier>;
  today: string;
  /** The setting "Scherm na je training". */
  on: boolean;
}

/** The ids of the logs of today and yesterday that wait for their screen, oldest training first. A recovery session
 * has no such screen; the card on Vandaag asks about it. */
export function waitingDoneScreens({ state, logs, templates, today, on }: WaitingInput): string[] {
  if (!on || !state?.use.activities) return [];
  const byId = new Map(logs.map((l) => [l.id, l]));
  const from = addDays(today, -1);
  const roles = templates ? [...templates] : undefined;
  return state.autoLogged
    .filter((a) => a.status === 'asking' && !a.shown)
    .map((a) => ({ a, log: byId.get(a.logId) }))
    .filter((w): w is { a: AutoLogged; log: SessionLog } => !!w.log && w.log.externalId === w.a.externalId)
    .map((w) => w.log)
    .filter((l) => l.completedDate >= from && l.completedDate <= today && !isRestLog(l, roles))
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt))
    .map((l) => l.id);
}

/** What is still to show: what was lined up, then what came in since. A log that was taken away falls out. */
export function doneQueue(lined: readonly string[], waiting: readonly string[], logs: readonly SessionLog[]): string[] {
  const there = new Set(logs.map((l) => l.id));
  return [...lined, ...waiting.filter((id) => !lined.includes(id))].filter((id) => there.has(id));
}

export interface CalmScreen {
  ready: boolean;
  onToday: boolean;
  /** The app is on the screen of the phone. */
  visible: boolean;
  /** Open sheets, dialogs and screens. */
  layers: number;
  /** Sheets and moments that open by themselves. */
  sheets: number;
  /** The moment after "Gedaan". */
  moment: boolean;
  /** A Forge training or a guided run is going. */
  training: boolean;
}

/** Nothing is on top and you are not training. */
export function mayOpenDoneScreen(s: CalmScreen): boolean {
  return s.ready && s.onToday && s.visible && s.layers === 0 && s.sheets === 0 && !s.moment && !s.training;
}

/** Whether the screen asks how it felt, judged when it opens: a log without an answer. The screen keeps that for as long
 * as it is open, so no tile disappears under your finger. */
export function asksFeel(entry: AutoLogged | undefined, log: SessionLog): boolean {
  return entry?.status === 'asking' && log.subjectiveFeel === undefined;
}

/** A screen that opens by itself takes no taps at first: a tap meant for what was under it would close it for good. */
export const AUTO_TAP_GUARD_MS = 600;
