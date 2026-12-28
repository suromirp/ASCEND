// A done training opened again (calendar, logbook, Week, week review, Vandaag): which log gets the screen after a
// training, what it may still ask and what it may still fetch. Writes nothing.

import type { SessionLog } from '../../../models/training';
import { pendingQuestions, type AutoLogged } from '../../core/autoTick';
import { detailFetchMode } from '../../integrations/detailFetch';
import type { RoleCarrier } from '../../planning/templateRoles';
import { fromFile } from '../logSource';
import { isRestLog } from '../savedMoments';

/** A recovery session has no such screen; it keeps the log sheet. */
export function opensDoneScreen(log: Pick<SessionLog, 'type' | 'templateId'>, templates: Iterable<RoleCarrier> | undefined): boolean {
  return !isRestLog(log, templates);
}

export interface LookBackFeel {
  /** The tile stands on the screen. */
  show: boolean;
  /** An answer can still be given or changed: the card after the tick-off would still ask. */
  open: boolean;
}

export function lookBackFeel(state: { use: { activities: boolean }; autoLogged: readonly AutoLogged[] } | null | undefined, log: SessionLog, now: Date = new Date()): LookBackFeel {
  const open = !!state?.use.activities && pendingQuestions([...state.autoLogged], [log], now).length > 0;
  return { show: open || log.subjectiveFeel !== undefined, open };
}

/** An older run fetches nothing by itself: that stays the button "Details ophalen" in the log sheet. */
export function mayAskSeries(log: SessionLog, today: string): boolean {
  const mode = detailFetchMode(log, today);
  return mode === 'auto' || (fromFile(log) && mode === 'button');
}
