// What a new strength block needs from outside the block: your running days, the busy days, the phase of your goal,
// your settings and your level. The wizard and the end of a block count with the same.
import { useMemo } from 'react';
import { ownTargets } from '../../../engine/forge/program/focusPlan';
import { blockLevelFor } from '../../../engine/forge/program/blockLevel';
import { presentBlock, type DraftContext } from '../../../engine/forge/program/strengthBlockDraft';
import { busyDaysOfWeek, runDaysOfWeek, wizardContext } from '../../../engine/forge/program/strengthBlockWizard/wizardContext';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { effectiveTimeBudget } from '../../../engine/week/timeBudget';
import { useAppData } from '../../../state/AppDataContext';

export function useDraftContext(model: StrengthSettings | undefined, today: string, block: { strategy: StrengthProgramStrategy | undefined; over: boolean; adjusts?: StrengthProgramStrategy | undefined }): DraftContext {
  const { strategy, over, adjusts } = block;
  const { settings, templates, plannedSessions, sessionLogs, goalEngineConfig, program } = useAppData();
  // Your present block: a group on Meer gets no fewer sets than there, and the same choices keep its week.
  const now = useMemo(() => presentBlock({ strategy, over, templates, model }), [strategy, over, templates, model]);
  return useMemo(
    () => ({
      ...wizardContext({
        model,
        runs: runDaysOfWeek({ planned: plannedSessions, templates, today, program }),
        busyDays: busyDaysOfWeek({
          planned: plannedSessions, templates, today,
          dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
          sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
        }),
        program,
        today,
      }),
      own: ownTargets(model?.budgetChanges, today),
      // Your level at the start of the block; Akkoord stores it with the block.
      ...blockLevelFor({ model, logs: sessionLogs, today, adjusts, templates }),
      ...now,
    }),
    [model, plannedSessions, templates, program, today, goalEngineConfig, settings.restDay, sessionLogs, adjusts, now],
  );
}
