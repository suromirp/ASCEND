/** One hook, so that Ascend, Forge, Instellingen and the sheet read the same fact line. */
import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { blockEnded } from '../../../engine/planning/blockEnd';
import { strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { strengthBlockView, type StrengthBlockView } from '../../../engine/forge/program/strengthBlock';
import { todayISO } from '../../../utils/dates';

export function useStrengthBlock(): StrengthBlockView {
  const { strengthProgramStrategies, templates, settings, plannedSessions } = useAppData();
  const today = todayISO();
  return useMemo(
    () => strengthBlockView({ strategies: strengthProgramStrategies, templates, strengthModel: settings.strengthModel, caps: settings, today, planned: plannedSessions }),
    [strengthProgramStrategies, templates, settings, today, plannedSessions],
  );
}

/** The route that opens the story of a finished block. */
export const BLOCK_END_ROUTE = { to: '/forge', state: { blockEnd: true } } as const;

/** Your block is over and the story waits for your answer; the same condition as the row on Forge. */
export function useBlockEnded(): boolean {
  const { strengthProgramStrategies: strategies, templates, settings } = useAppData();
  const today = todayISO();
  return useMemo(
    () => strengthTrainingOn(settings) && resolveStrengthSettings(settings.strengthModel).enabled && blockEnded({ strategies, templates, model: settings.strengthModel, today }),
    [strategies, templates, settings, today],
  );
}
