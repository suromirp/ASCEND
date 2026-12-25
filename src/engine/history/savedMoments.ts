import type { SessionLog } from '../../models/training';
import type { LeftOutMoment } from '../forge/session/leftOutExercise';
import { idHasRole, type RoleCarrier } from '../planning/templateRoles';

// The moment after Gedaan for the trainings a caller saved. Every caller keeps its own list, so what one saves is
// never announced with what another saved at the same time.

// A plain walk is of type recovery too, but gets just "Gedaan".
export function isRestLog(log: Pick<SessionLog, 'type' | 'templateId'>, templates?: Iterable<RoleCarrier>): boolean {
  return log.type === 'recovery' && !idHasRole(log.templateId, 'plain_walk', templates);
}

export interface SavedMoment {
  logId: string;
  recovery: boolean;
  clearedTitle?: string;
  coachNote?: string;
  // Milestones this strength log reached, at most two: "Mijlpaal: Squat 100 kg voor 5".
  milestoneLines?: string[];
  // Ticked off by itself from the watch: you did not just do anything, so the moment does not say what it means.
  auto?: boolean;
  // The exercises you left out of this strength training, and what happens with them.
  leftOut?: LeftOutMoment;
}

export interface SavedAnnouncement {
  kind: 'milestone' | 'recovery' | 'session';
  title?: string;
  coachNote?: string;
  // Only for one training: three would each have their own lines.
  milestoneLines?: string[];
  logIds: string[];
  // The log whose meaning the moment also tells: only a single training you ticked off yourself.
  meaningLogId?: string;
  leftOut?: LeftOutMoment;
}

export function announcementFor(saved: SavedMoment[]): SavedAnnouncement | undefined {
  if (saved.length === 0) return undefined;
  const cleared = saved.filter((s) => s.clearedTitle).at(-1);
  const last = saved[saved.length - 1];
  return {
    kind: cleared ? 'milestone' : saved.every((s) => s.recovery) ? 'recovery' : 'session',
    title: cleared?.clearedTitle,
    // For three trainings the coach's line would say the same each time.
    coachNote: saved.length === 1 ? last.coachNote : undefined,
    milestoneLines: saved.length === 1 && last.milestoneLines && last.milestoneLines.length > 0 ? last.milestoneLines : undefined,
    logIds: saved.map((s) => s.logId),
    meaningLogId: saved.length === 1 && !last.auto ? last.logId : undefined,
    ...(saved.length === 1 && last.leftOut ? { leftOut: last.leftOut } : {}),
  };
}
