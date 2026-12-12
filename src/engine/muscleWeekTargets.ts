// ASCEND: het weekdoel per spier op één plek (I-393). De wizard (weekFromRules.ts) en Forge en Week per spier
// (forgeSlim.ts#aimTargets) vragen hier allebei "hoeveel sets per spier deze week"; een nieuwe regel voor het weekdoel
// (bijvoorbeeld een stap per week, I-385) hoort hier en nergens anders. Puur: geen React, geen opslag.
//
// Twee wegen, zoals voorheen:
// - een blok met niveaus: focusPlan.ts met de dagsoorten van de week;
// - anders: het richtdoel bij je doel (aimBudget.ts#slimTargets met K1), met de oude focusspieren keer 1,5
//   (muscleBudget.ts#focusTargets), begrensd op het maximum en daarna K1 nog eens, zodat focus de benen in een zware
//   loopweek niet ophoogt. `fits` toetst of de week dat haalt (weekFromRules vult de week echt); zonder `fits` past
//   alles, wat gelijk is aan slimTargets met focus (aimBudget.ts, test in muscleWeekTargets.test.ts).
// Daarna, voor beide wegen, de opbouw van een nieuw blok (I-385, strengthRamp.ts#rampWeek): het doel van een spier van
// het blok is deze week hoogstens de opbouw, ook onder het minimum van 4.

import type { MuscleGroup } from '../models/exercise';
import { slimMaxima, slimTargets } from './aimBudget';
import { focusPlan, type FocusPlan, type FocusPlanInput } from './focusPlan';
import { focusTargets, legsForRunLoad, type Budget } from './muscleBudget';
import type { StrengthAim } from './strengthSettings';

export interface MuscleWeekTargetsInput {
  aim: StrengthAim;
  // K1: de beenzware loop- of bergdagen in de week.
  legHeavyDays: number;
  // Een blok met niveaus: de invoer van focusPlan, met de dagsoorten van de week.
  plan?: FocusPlanInput;
  // Zonder niveaus: de oude focusspieren (forgePlan[blok].focus.muscles of de focus van de wizard).
  focus?: readonly MuscleGroup[];
  // Past dit doel in de week? Zonder: altijd.
  fits?: (targets: Budget) => boolean;
  // De opbouw van deze week (strengthRamp.ts#rampWeek): per spier van het blok een plafond; een spier op 0 of zonder
  // waarde in de opbouw houdt zijn doel. Alleen `targets` en `ratio` doen ertoe.
  ramp?: { targets: Budget; ratio: Budget };
}

export interface MuscleWeekTargets {
  targets: Budget;
  // Alleen bij een blok met niveaus.
  plan?: FocusPlan;
}

export function muscleWeekTargets(input: MuscleWeekTargetsInput): MuscleWeekTargets {
  const out = weekTargets(input);
  return input.ramp ? { ...out, targets: withRamp(out.targets, input.ramp) } : out;
}

// Het plafond van de opbouw, alleen voor spieren die de opbouw kent (ratio onder 1).
function withRamp(targets: Budget, ramp: { targets: Budget; ratio: Budget }): Budget {
  const next = { ...targets };
  for (const m of Object.keys(next) as MuscleGroup[]) {
    if (ramp.ratio[m] < 1) next[m] = Math.min(next[m], ramp.targets[m]);
  }
  return next;
}

function weekTargets(input: MuscleWeekTargetsInput): MuscleWeekTargets {
  if (input.plan) {
    const plan = focusPlan(input.plan);
    return { targets: plan.targets, plan };
  }
  const r = input.legHeavyDays;
  const base = slimTargets(input.aim, { legHeavyDays: r });
  const focus = input.focus ?? [];
  if (focus.length === 0) return { targets: base };
  const max = slimMaxima(input.aim);
  const fits = input.fits ?? (() => true);
  // De focusspieren begrensd op hun maximum (een meelifter zonder maximum houdt wat focus gaf), en K1 erna.
  const capFocus = (t: Budget): Budget => {
    const c = { ...t };
    for (const m of focus) if (max[m] > 0) c[m] = Math.min(c[m], max[m]);
    return legsForRunLoad(c, r);
  };
  return { targets: capFocus(focusTargets(base, focus, (t) => fits(capFocus(t)))) };
}
