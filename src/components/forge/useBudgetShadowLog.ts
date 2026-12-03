// ASCEND: de ontwikkelregel van de schaduwmodus (engine/budgetShadow.ts, Forge slim stap 2). Met de ontwikkelvlag aan
// (utils/debugFlag.ts) schrijft Forge bij het openen één regel in de console: wat het oude inkorten (capSlots) en het
// nieuwe (trimByBudget) met deze sessie doen, per spier, tegen de rest van de week (gedaan plus gepland, A4 en I1).
// Niets op het scherm; Forge blijft op capSlots. Eén regel per sessie, en een fout hier raakt Forge nooit.

import { useEffect, useRef } from 'react';
import type { SlimBudget } from '../../engine/forgeSlim';
import { shadowLine, shadowSession, weekSoFarFor } from '../../engine/budgetShadow';
import type { forgeSlotsFor } from '../../engine/forgeSlots';
import type { ForgeShown } from '../../engine/forgeShown';
import { servesMountainMuscle } from '../../engine/forgeTimeCap';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { debugOn } from '../../utils/debugFlag';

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
  // Het vastgelegde budget van Slim (doelen met K1 en focus, weekstand); zonder (Vast) het richtdoel.
  slim?: SlimBudget;
}): void {
  const { templateId, date, today, plannedSessionId, shown, logs, plannedSessions, templates, strengthModel, mountainGoal, slim } = args;
  const done = useRef<string | null>(null);
  useEffect(() => {
    // Met plannedSessions.length in de sleutel komt er nog een regel als de week later laadt (Warden ronde 7).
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
      console.info(shadowLine(s));
    } catch {
      // Alleen een ontwikkelregel: stil overslaan.
    }
  }, [templateId, date, today, plannedSessionId, shown, logs, plannedSessions, templates, strengthModel, mountainGoal, slim]);
}
