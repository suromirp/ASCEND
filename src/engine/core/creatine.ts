// The creatine reminder: when it is a day for it and which notices are planned ahead. A reminder only: nothing
// is ticked off, kept or counted. Off until switched on.

import type { IllnessEpisode } from '../../models/illness';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { illnessHeld } from '../week/replanWeek';
import { type ScheduledNotice } from './deviceNotices';
import { creatineText } from '../../text/creatine';
import { cleanClock } from '../../utils/clock';
import { toISODate } from '../../utils/dates';

const CREATINE_MODES = ['off', 'daily', 'training'] as const;
export type CreatineMode = (typeof CREATINE_MODES)[number];
const DEFAULT_CREATINE_TIME = '08:00';

export interface CreatineInput {
  creatineReminder?: string;
  creatineTime?: string;
}

export function cleanCreatineMode(raw: unknown): CreatineMode | undefined {
  return CREATINE_MODES.find((m) => m === raw);
}

export function cleanCreatineTime(raw: unknown): string | undefined {
  return cleanClock(raw);
}

export function resolveCreatine(s: CreatineInput): { mode: CreatineMode; time: string } {
  return { mode: cleanCreatineMode(s.creatineReminder) ?? 'off', time: cleanCreatineTime(s.creatineTime) ?? DEFAULT_CREATINE_TIME };
}

export interface CreatinePlan {
  planned: readonly PlannedSession[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  episodes?: IllnessEpisode[];
}

// A training day has a training on it that you did not skip. A rest day with its walk is not one.
export function isCreatineDay(mode: CreatineMode, date: string, { planned, templateById, episodes }: CreatinePlan): boolean {
  if (mode !== 'training') return mode === 'daily';
  // What an illness holds back, asked as if that day were today: while you are ill that covers every coming day.
  const held = illnessHeld(episodes, date, [...templateById.values()]);
  return planned.some((s) => {
    if (s.scheduledDate !== date || s.status === 'skipped' || held(date, s.templateId)) return false;
    const type = templateById.get(s.templateId)?.type;
    return type !== undefined && type !== 'recovery';
  });
}

// The notices are planned ahead, and again after every change and every time the app opens. An app that stays closed
// longer than this stops reminding.
export const CREATINE_NOTICE_DAYS = 14;
const CREATINE_NOTICE_BASE_ID = 5001;
export const CREATINE_NOTICE_IDS = Array.from({ length: CREATINE_NOTICE_DAYS }, (_, i) => CREATINE_NOTICE_BASE_ID + i);

export function creatineSchedule(p: CreatinePlan & { now: Date; mode: CreatineMode; time: string; }): ScheduledNotice[] {
  if (p.mode === 'off') return [];
  const [hours, minutes] = p.time.split(':').map(Number);
  const out: ScheduledNotice[] = [];
  for (let day = 0; day < CREATINE_NOTICE_DAYS; day++) {
    const at = new Date(p.now.getFullYear(), p.now.getMonth(), p.now.getDate() + day, hours, minutes);
    if (at.getTime() <= p.now.getTime() || !isCreatineDay(p.mode, toISODate(at), p)) continue;
    // The number belongs to the day in the window, so the same day keeps its number within one scheduling.
    out.push({ id: CREATINE_NOTICE_IDS[day], at: at.getTime(), title: creatineText.title, body: creatineText.noticeBody(p.time), channel: 'ascend-creatine', link: '#/' });
  }
  return out;
}
