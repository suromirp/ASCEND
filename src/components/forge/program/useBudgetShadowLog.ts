// Compares, in the console and only with the debug flag on, the old way to shorten (capSlots) with the new one
// (trimByBudget), per muscle against the rest of the week. Forge itself does not change, and an error here never
// touches it.

import { useEffect, useRef } from 'react';
import type { SlimBudget } from '../../../engine/forge/session/forgeSlim';
import { shadowLine, shadowSession, weekSoFarFor } from '../../../engine/forge/program/budgetShadow';
import type { forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import type { ForgeShown } from '../../../engine/forge/session/forgeShown';
import { servesMountainMuscle } from '../../../engine/forge/session/forgeTimeCap';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { debugOn } from '../../../utils/debugFlag';

export function useBudgetShadowLog(args: {
  templateId: string;
  date: string;
  today: string;
  plannedSessionId?: string;
  shown: ForgeShown;
  logs: SessionLog[];
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  strengthModel: Parameters<typeof forgeSlotsFor>[1];
  mountainGoal: boolean;
  // The fixed budget of Slim; without it (Vast) the guide target.
  slim?: SlimBudget;
}): void {
  const { templateId, date, today, plannedSessionId, shown, logs, plannedSessions, templates, strengthModel, mountainGoal, slim } = args;
  const done = useRef<string | null>(null);
  useEffect(() => {
    // With the length of plannedSessions in the key a second line comes when the week loads later.
    const key = `${templateId}|${date}|${plannedSessions.length}`;
    if (done.current === key) return;
    try {
      if (!debugOn()) return;
      done.current = key;
      const { capped, all } = shown;
      const s = shadowSession({
        templateId,
        date,
        slots: capped.from,
        fullSlots: all,
        fullMinutes: 0,
        minutesPerSet: capped.perSet,
        cap: capped.cap,
        ...(slim ? { targets: slim.targets, whenStuck: slim.whenStuck } : {}),
        ...(mountainGoal ? { keep: servesMountainMuscle } : {}),
        weekSoFar: slim?.weekSoFar ?? weekSoFarFor({ planned: plannedSessions, templates, model: strengthModel, date, today, logs, plannedSessionId }),
      });
      // oxlint-disable-next-line no-console -- the shadow budget is only meant for the console
      console.info(shadowLine(s));
    } catch {
      // Only a debug line, so an error is skipped in silence.
    }
  }, [templateId, date, today, plannedSessionId, shown, logs, plannedSessions, templates, strengthModel, mountainGoal, slim]);
}
