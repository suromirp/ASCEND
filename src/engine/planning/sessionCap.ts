// An upper limit in minutes per training; without a value there is none. It works as a duration register, so Week,
// Today, the proposal and the planning run show the same number.
// A race, a test and a calibration hike keep their length, because they are a fixed distance or a measurement. A
// row with its own fixed length is your choice and stays too. When the goal does not fit, the proposal says so: the
// limit is never stretched silently.

import type { SessionTemplate } from '../../models/training';
import { hasRole } from './templateRoles';

export const SESSION_CAP_OPTIONS = [30, 45, 60, 75, 90] as const;
export type SessionCap = (typeof SESSION_CAP_OPTIONS)[number];

export function parseSessionCap(raw: unknown): SessionCap | undefined {
  return SESSION_CAP_OPTIONS.find((m) => m === raw);
}

export function capsTemplate(template: Pick<SessionTemplate, 'id' | 'roles'>): boolean {
  return !hasRole(template, 'race') && !hasRole(template, 'test') && !hasRole(template, 'calibration');
}

// 0 is no limit.
let sessionCap = 0;
export function setSessionCap(raw: unknown): void {
  sessionCap = parseSessionCap(raw) ?? 0;
}
export function currentSessionCap(): number {
  return sessionCap;
}

export function cappedMinutes(minutes: number, template: Pick<SessionTemplate, 'id' | 'roles'>, cap: number = sessionCap): number {
  return cap > 0 && capsTemplate(template) ? Math.min(minutes, cap) : minutes;
}

export interface CapCut {
  name: string;
  // In minutes, what the plan would ask without the limit.
  wanted: number;
}

/** One honest sentence when the limit shortens a training, about the one that asks most. */
export function sessionCapLine(cap: number, cuts: CapCut[], withGoal: boolean): string | undefined {
  if (!(cap > 0) || cuts.length === 0) return undefined;
  const most = [...cuts].sort((a, b) => b.wanted - a.wanted || a.name.localeCompare(b.name))[0];
  return withGoal
    ? `Je doel vraagt trainingen tot ${most.wanted} minuten (${most.name}); met ${cap} minuten per training blijft het plan daaronder, en dat maakt je doel lastiger te halen.`
    : `Met ${cap} minuten per training blijven je trainingen korter dan het plan ze wil (${most.name} tot ${most.wanted} minuten).`;
}
