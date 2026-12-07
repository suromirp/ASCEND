import type { SessionLog } from '../models/training';
import { idHasRole, type RoleCarrier } from './templateRoles';

// What the moment after Gedaan says for the trainings a caller saved: one
// training gets its own moment, several (MacroFactor "Alles opslaan") one
// summary. Every caller keeps its own list, so what one saves is never
// announced with what another saved at the same time.

// Alleen een echte herstelwandeling is "Herstel gedaan"; een gewone wandeling (rol plain_walk,
// ook van type recovery) krijgt gewoon "Gedaan".
export function isRestLog(log: Pick<SessionLog, 'type' | 'templateId'>, templates?: Iterable<RoleCarrier>): boolean {
  return log.type === 'recovery' && !idHasRole(log.templateId, 'plain_walk', templates);
}

export interface SavedMoment {
  logId: string;
  recovery: boolean;
  clearedTitle?: string;
  coachNote?: string;
  // Mijlpalen die dit krachtlog haalde (hoogstens twee), "Mijlpaal: Squat 100 kg voor 5".
  milestoneLines?: string[];
  // Ticked off by itself from the watch (docs/beslissingen/2026-10-22-vanzelf-afvinken.md):
  // the user did not just do anything, so the moment does not say what it means.
  auto?: boolean;
}

export interface SavedAnnouncement {
  kind: 'milestone' | 'recovery' | 'session';
  title?: string;
  coachNote?: string;
  // Alleen bij één training: drie trainingen zouden elk hun eigen regels hebben.
  milestoneLines?: string[];
  logIds: string[];
  // The log the moment also says what it means for (Telt mee, your test, advice): only a single
  // training the user ticked off. The debrief that used to show this is gone (I-34).
  meaningLogId?: string;
}

export function announcementFor(saved: SavedMoment[]): SavedAnnouncement | undefined {
  if (saved.length === 0) return undefined;
  const cleared = saved.filter((s) => s.clearedTitle).at(-1);
  const last = saved[saved.length - 1];
  return {
    kind: cleared ? 'milestone' : saved.every((s) => s.recovery) ? 'recovery' : 'session',
    title: cleared?.clearedTitle,
    // The coach's line only speaks for a single training: three of them would each say the same.
    coachNote: saved.length === 1 ? last.coachNote : undefined,
    milestoneLines: saved.length === 1 && last.milestoneLines && last.milestoneLines.length > 0 ? last.milestoneLines : undefined,
    logIds: saved.map((s) => s.logId),
    meaningLogId: saved.length === 1 && !last.auto ? last.logId : undefined,
  };
}
