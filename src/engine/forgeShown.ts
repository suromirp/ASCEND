// ASCEND: de oefeningen die Forge echt toont bij het openen (I-291). Eén berekening voor Forge en de Vandaag-kaart:
// de voorschriften van de training (forgeSlotsFor), de beginnersladder, en de tijdsgrens (capForTemplate met de
// sessiedatum, daarna capSlots). Bij Forge slim kort capSlots in op vulgraad per spier (engine/forgeSlim.ts). Puur: geen React, geen opslag.

import type { Program } from '../models/program';
import type { AppSettings } from '../storage/database';
import type { PlannedSession, SessionLog, SessionTemplate, SessionVariant, ExercisePrescription } from '../models/training';
import { learnedMinutesPerSet } from './durationLearning';
import { forgeSlotsFor } from './forgeSlots';
import { mergedGuestIds, topUpLapsedFor } from './sessionMerge';
import { capForTemplate, capSlots, resolveTimeCap, servesMountainMuscle, startLadderSlots, type TimeCapResult } from './forgeTimeCap';
import { exercisesForVariant } from './substitutions';
import { slimBudgetFor, type SlimBudget, type SlimWeek } from './forgeSlim';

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
  // Forge slim: de rest van de week (gedaan plus gepland, zonder deze sessie). Forge en de Vandaag-kaart geven
  // hetzelfde mee, zodat ze hetzelfde tellen. Bij Vast doet het niets.
  week?: SlimWeek;
  // Een budget dat de aanroeper al vastlegde (Forge bij de start van de training, zodat K1, de weekstand en de datum
  // tijdens de training niet meebewegen). Staat de sleutel er, ook als undefined (Vast), dan geldt alleen dat.
  slim?: SlimBudget;
  // De rij zelf: een samenvoeging met Akkoord (I-382, `forgeAdd`) geeft de samengevoegde lijst. De sjablonen voor de
  // gast komen uit `week.templates`.
  row?: Pick<PlannedSession, 'forgeAdd'>;
}

export interface ForgeShown {
  all: ExercisePrescription[];
  capped: TimeCapResult;
}

function rowOf(a: ForgeShownArgs) {
  if (!a.row?.forgeAdd) return undefined;
  const templates = a.week?.templates ?? [];
  const logged = new Set(a.logs.map((l) => l.plannedSessionId));
  const merged = mergedGuestIds(a.week?.planned ?? [], logged, a.week?.today ?? a.date);
  return { row: a.row, templateOf: (id: string) => templates.find((t) => t.id === id), merged, topUpLapsed: topUpLapsedFor(a.week?.planned ?? [], logged, a.week?.today ?? a.date) };
}

export function forgeShown(a: ForgeShownArgs): ForgeShown {
  const { template, date, program, settings } = a;
  const all = forgeSlotsFor(template, { ...settings.strengthModel, ...('stepSwaps' in a ? { stepSwaps: a.stepSwaps } : {}), ...('added' in a ? { addedExercises: a.added } : {}) }, date, rowOf(a));
  const estimate = settings.sessionDurationEstimates?.[template.id];
  // Een samengevoegde training (I-382) duurt wat Akkoord zei en is toen al ingekort binnen de grens: geen tweede snede.
  const add = a.row?.forgeAdd;
  const applied = add?.kind === 'merge' && add.add.some((i) => 'templateId' in i && i.templateId !== template.id && all.some((s) => s.id === i.slot || s.id === `samen:${i.slot}`));
  const merged = applied ? add.minutes?.after : undefined;
  // Terugval zonder genoeg logs: de verwachte duur van het sjabloon (of je eigen schatting).
  const fullMinutes = merged ?? (estimate && estimate > 0 ? estimate : template.durationVariants.full);
  const capSetting = resolveTimeCap({ forgeCapStrength: settings.forgeCapStrength, forgeCapLegs: settings.forgeCapLegs });
  // Forge slim (A3): kort in op vulgraad per spier, alleen binnen deze sessie. Vast (het advies): undefined.
  // Bij een bergdoel zijn bergoefeningen de gelijkspelbreker, ook in de korte versie.
  const slim = 'slim' in a ? a.slim : slimBudgetFor({ model: settings.strengthModel, logs: a.logs, date, week: a.week });
  const budget = slim && a.mountainGoal ? { ...slim, keep: servesMountainMuscle } : slim;
  const capped = capSlots({
    slots: startLadderSlots(exercisesForVariant({ ...template, exercises: all }, a.variant ?? 'full', budget), all, { program, date, settings: { beginnerBuild: settings.beginnerBuild, beginnerLadder: settings.beginnerLadder } }),
    fullSlots: all,
    fullMinutes,
    minutesPerSet: merged !== undefined ? undefined : learnedMinutesPerSet(template, a.logs),
    // De datum van de sessie, niet vandaag: Week en Forge lezen dezelfde rustige-instapgrens.
    cap: merged !== undefined ? 0 : capForTemplate(template, capSetting, undefined, date),
    ...(a.mountainGoal ? { keep: servesMountainMuscle } : {}),
    ...(budget ? { budget } : {}),
  });
  return { all, capped };
}

// Het aantal oefeningen dat Forge toont voor deze krachttraining (de kaart op Vandaag).
export const forgeShownCount = (a: ForgeShownArgs): number => forgeShown(a).capped.slots.length;
