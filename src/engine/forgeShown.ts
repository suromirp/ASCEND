// ASCEND: de oefeningen die Forge echt toont bij het openen (I-291). Eén berekening voor Forge en de Vandaag-kaart:
// de voorschriften van de training (forgeSlotsFor), de beginnersladder, en de tijdsgrens (capForTemplate met de
// sessiedatum, daarna capSlots). Puur: geen React, geen opslag.

import type { Program } from '../models/program';
import type { AppSettings } from '../storage/database';
import type { SessionLog, SessionTemplate, SessionVariant, ExercisePrescription } from '../models/training';
import { learnedMinutesPerSet } from './durationLearning';
import { forgeSlotsFor } from './forgeSlots';
import { capForTemplate, capSlots, resolveTimeCap, servesMountainMuscle, startLadderSlots, type TimeCapResult } from './forgeTimeCap';
import { exercisesForVariant } from './substitutions';

type Model = NonNullable<AppSettings['strengthModel']>;

export interface ForgeShownArgs {
  template: SessionTemplate;
  date: string;
  variant?: SessionVariant;
  program: Program | null | undefined;
  settings: Partial<Pick<AppSettings, 'strengthModel' | 'sessionDurationEstimates' | 'forgeCapStrength' | 'forgeCapLegs' | 'beginnerBuild' | 'beginnerLadder'>>;
  logs: SessionLog[];
  // Bij een bergdoel met Spieren voor de berg aan beschermt de tijdsgrens kuit, scheen en bilspieren.
  mountainGoal?: boolean;
  // Wat je in de sessie zelf wisselde of toevoegde (Forge); de kaart laat het weg. Geeft Forge de sleutel mee, ook
  // als undefined, dan geldt alleen dat: een stap die je midden in de sessie aanneemt, verandert de sessie niet.
  stepSwaps?: Model['stepSwaps'];
  added?: Model['addedExercises'];
}

export interface ForgeShown {
  all: ExercisePrescription[];
  capped: TimeCapResult;
}

export function forgeShown(a: ForgeShownArgs): ForgeShown {
  const { template, date, program, settings } = a;
  const all = forgeSlotsFor(template, { ...settings.strengthModel, ...('stepSwaps' in a ? { stepSwaps: a.stepSwaps } : {}), ...('added' in a ? { addedExercises: a.added } : {}) }, date);
  const estimate = settings.sessionDurationEstimates?.[template.id];
  // Terugval zonder genoeg logs: de verwachte duur van het sjabloon (of je eigen schatting).
  const fullMinutes = estimate && estimate > 0 ? estimate : template.durationVariants.full;
  const capSetting = resolveTimeCap({ forgeCapStrength: settings.forgeCapStrength, forgeCapLegs: settings.forgeCapLegs });
  const capped = capSlots({
    slots: startLadderSlots(exercisesForVariant({ ...template, exercises: all }, a.variant ?? 'full'), all, { program, date, settings: { beginnerBuild: settings.beginnerBuild, beginnerLadder: settings.beginnerLadder } }),
    fullSlots: all,
    fullMinutes,
    minutesPerSet: learnedMinutesPerSet(template, a.logs),
    // De datum van de sessie, niet vandaag: Week en Forge lezen dezelfde rustige-instapgrens.
    cap: capForTemplate(template, capSetting, undefined, date),
    ...(a.mountainGoal ? { keep: servesMountainMuscle } : {}),
  });
  return { all, capped };
}

// Het aantal oefeningen dat Forge toont voor deze krachttraining (de kaart op Vandaag).
export const forgeShownCount = (a: ForgeShownArgs): number => forgeShown(a).capped.slots.length;
