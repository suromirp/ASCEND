// ASCEND: de duurregisters (engine/substitutions.ts) voor een stel instellingen,
// als één object. AppDataContext zet er de registers mee na elke refresh; een
// voorstel (storage/horizonPlan.ts) geeft het mee aan de planningsronde en
// zet niets op de module (Warden Planning punt 3).
//
// Pure: no React, no IndexedDB.

import type { SessionLog, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import type { IllnessEpisode } from '../models/illness';
import type { Ambition } from './ambitionLevels';
import type { DurationScope } from './substitutions';
import { effectiveAmbition } from './ambition';
import { recoveryDurationAdjustments } from './illness';
import { reentryAdjustments } from './reentry';
import { learnedStrengthDurations } from './durationLearning';
import { parseKindAmounts } from './kindAmount';
import { resolveStartBuild } from './beginnerStart';
import { parseCalmStart } from './calmStart';
import { parseRaceLeadIn } from './raceLeadIn';
import { parseSessionCap } from './sessionCap';

export interface DurationSettings {
  ambition?: Ambition;
  kindAmount?: unknown;
  illnessEpisodes?: IllnessEpisode[];
  // Een rustiger instap na een pauze, met Akkoord bewaard (engine/reentry.ts).
  reentryWeeks?: unknown;
  sessionDurationEstimates?: Record<string, number>;
  // Opbouw van de start en je Akkoord op de ladder (engine/beginnerStart.ts#resolveStartBuild): de ladder in de start
  // en de rem na de start zonder logs.
  beginnerBuild?: unknown;
  beginnerLadder?: unknown;
  // De rustige instap met een doel (engine/calmStart.ts): de startmaandag uit je antwoord in de start.
  calmStart?: unknown;
  // De aanloop naar het wedstrijdblok (engine/raceLeadIn.ts): het register uit je Akkoord.
  raceLeadIn?: unknown;
  // De tijd per training (engine/sessionCap.ts, I-247): een bovengrens in minuten.
  sessionCap?: unknown;
}

export function durationScopeFor(settings: DurationSettings, logs: SessionLog[], templates: SessionTemplate[], program: Program | null | undefined, today: string): Required<Omit<DurationScope, 'hardSameDay' | 'longRunThenLegs' | 'weekendBlock' | 'testRest' | 'legFactor'>> {
  return {
    ambition: effectiveAmbition(settings.ambition, logs, new Map(templates.map((t) => [t.id, t])), program, today).effective,
    durationAdjustments: [...recoveryDurationAdjustments(settings.illnessEpisodes), ...reentryAdjustments(settings.reentryWeeks)],
    learnedDurations: learnedStrengthDurations(templates, logs, settings.sessionDurationEstimates),
    kindAmounts: parseKindAmounts(settings.kindAmount).value ?? {},
    startBuild: resolveStartBuild(settings),
    calmStart: parseCalmStart(settings.calmStart) ?? null,
    raceLeadIn: parseRaceLeadIn(settings.raceLeadIn) ?? null,
    sessionCap: parseSessionCap(settings.sessionCap) ?? 0,
  };
}
