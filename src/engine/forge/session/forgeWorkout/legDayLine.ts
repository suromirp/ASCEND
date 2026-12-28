import type { Program } from '../../../../models/program';
import type { SessionLog, SessionTemplate } from '../../../../models/training';
import { formatNumberNL } from '../../../../utils/number';
import { clampFactor, fatigueEvents, fatigueWord, legFatigueOn } from '../../../body/legFatigue';
import { earlierTodayPoints } from '../../../body/legDayEase';
import { legSorenessList, type SoreSource } from '../../../body/legSoreness';
import { legsTiredLine } from '../../program/legsTired';
import { legsTiredAt } from '../../program/strengthHistory';

/**
 * One short line on a leg day: why the legs may be tired, or the leg index. The index leaves out a training of the
 * same day on purpose, so the points of a hard run earlier today are added here.
 */
export interface LegDayLineDeps {
  logs: SessionLog[];
  templates: SessionTemplate[];
  program?: Program | null;
  bodyKg?: number;
  sore?: SoreSource;
  // The training itself, so that it does not count as "earlier".
  excludeId?: string;
  // Your own factor for the leg index, never below 1.
  factor?: number;
  // In your very first strength training the bare index means nothing yet; a reason in words still does.
  noIndex?: boolean;
  // The real day, when the training is done before the day it is planned.
  today?: string;
}

export function legDayLine(date: string, deps: LegDayLineDeps): string | undefined {
  const inputs = { logs: deps.logs, plannedSessions: [], templates: deps.templates, today: date, bodyKg: deps.bodyKg, program: deps.program, factor: Math.max(1, clampFactor(deps.factor)), ...(deps.sore ? { soreness: legSorenessList(deps.sore.checkIns, deps.sore.injuries) } : {}) };
  const earlier = earlierTodayPoints(date, { logs: deps.logs, templates: deps.templates, program: deps.program, bodyKg: deps.bodyKg, excludeId: deps.excludeId });
  if (earlier.points > 0) {
    const index = legFatigueOn(date, inputs, fatigueEvents(inputs)).index + earlier.points;
    const what = earlier.label === 'testloop' ? 'Je testloop' : 'Je loop';
    const when = earlier.morning ? 'van vanochtend' : 'van eerder vandaag';
    return `${what} ${when} telt nog mee. Beenindex ${formatNumberNL(index, 0)}, ${fatigueWord(index).word.toLowerCase()}.`;
  }
  const tired = legsTiredAt(date, undefined, deps);
  if (tired) return legsTiredLine(tired);
  if (deps.noIndex) return undefined;
  const index = legFatigueOn(date, inputs, fatigueEvents(inputs)).index;
  return `Beenindex ${formatNumberNL(index, 0)}, ${fatigueWord(index).word.toLowerCase()}.`;
}
