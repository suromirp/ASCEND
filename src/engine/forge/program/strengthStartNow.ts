// The light start with strength as the app holds it now: for the row on Forge and the one in the settings.

import { buildTemplates } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { parseStrengthStart, programFills, strengthStartView, withStrengthStart, type StrengthStart, type StrengthStartView } from '../../planning/strengthStart';
import { cleanLevelHistory } from './strengthSettings/levelHistory';
import { STRENGTH_PARTS } from '../../../data/strengthMilestones';
import { levelNow, levelsByPart, resolveLevelMode } from './strengthLevel';

export function strengthStartNow(args: {
  settings: { strengthStart?: unknown; strengthModel?: { levelHistory?: unknown; levelMode?: unknown; program?: unknown } };
  templates: readonly SessionTemplate[];
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  today: string;
}): StrengthStartView | undefined {
  const { settings, today } = args;
  const model = { levelHistory: cleanLevelHistory(settings.strengthModel?.levelHistory), levelMode: resolveLevelMode(settings.strengthModel?.levelMode) };
  const levels = levelsByPart(model, args.logs, today);
  const parts = model.levelMode === 'onderdeel' ? STRENGTH_PARTS : [undefined];
  const filled = programFills(settings.strengthModel);
  return strengthStartView({
    start: parseStrengthStart(settings.strengthStart),
    templates: args.templates,
    ordinary: buildTemplates(),
    upcoming: new Set(args.plannedSessions.filter((s) => s.scheduledDate >= today && s.status !== 'skipped' && !filled.has(s.templateId)).map((s) => s.templateId)),
    logs: args.logs,
    // Your own answer, or no answer and too few trainings to know.
    beginner: levels.boven === 'beginner' && levels.benen === 'beginner',
    unknown: parts.every((p) => !levelNow(model, args.logs, today, p).entry),
  });
}

/** The trainings as a proposal leaves them, when it starts or ends the light start; otherwise the list itself. */
export function templatesAfter(templates: SessionTemplate[], settings: { strengthStart?: unknown } | undefined, logs: readonly SessionLog[], model?: unknown): SessionTemplate[] {
  if (!settings || !('strengthStart' in settings)) return templates;
  return withStrengthStart(templates, parseStrengthStart(settings.strengthStart), logs, programFills(model));
}

/** What an Akkoord stores: the start itself, or the ordinary exercises. */
export function strengthStartAccepted(view: StrengthStartView, start: StrengthStart | undefined, today: string): StrengthStart {
  return view.kind === 'offer' || !start ? { from: today } : { ...start, heavier: today };
}
