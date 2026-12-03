// ASCEND: de ontwikkelregel van de schaduwmodus (engine/budgetShadow.ts, Forge slim stap 2). Met de ontwikkelvlag aan
// (utils/debugFlag.ts) schrijft Forge bij het openen één regel in de console: wat het oude inkorten (capSlots) en het
// nieuwe (trimByBudget) met deze sessie doen, per spier. Niets op het scherm; Forge blijft op capSlots.

import { useEffect } from 'react';
import { doneThisWeek, shadowLine, shadowSession } from '../../engine/budgetShadow';
import type { ForgeShown } from '../../engine/forgeShown';
import { servesMountainMuscle } from '../../engine/forgeTimeCap';
import type { SessionLog } from '../../models/training';
import { debugOn } from '../../utils/debugFlag';

export function useBudgetShadowLog(args: { templateId: string; date: string; shown: ForgeShown; logs: SessionLog[]; mountainGoal: boolean }): void {
  const { templateId, date, shown, logs, mountainGoal } = args;
  useEffect(() => {
    if (!debugOn()) return;
    const { capped, all } = shown;
    const s = shadowSession({
      templateId,
      date,
      slots: capped.from,
      fullSlots: all,
      fullMinutes: 0,
      minutesPerSet: capped.perSet,
      cap: capped.cap,
      ...(mountainGoal ? { keep: servesMountainMuscle } : {}),
      weekSoFar: doneThisWeek(logs, date),
    });
    console.info(shadowLine(s));
  }, [templateId, date, shown, logs, mountainGoal]);
}
