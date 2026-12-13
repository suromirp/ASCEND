// ASCEND — the head of a training, in one place.
//
// The training screen and the info screen used to each build their own
// heading, and drifted apart (audit 2026-10, report 6: the sport was
// missing, the numbers differed). Both now render this brief: the sport and
// kind of training ("HARDLOPEN · BERGOP"), one sentence why, the week, three
// key numbers and the signals to stop or ease off. The way you choose to
// train (modality) decides the sport, so a ride on a run day reads FIETSEN.
//
// Pure: no React, no IndexedDB.

import { weekPositionLabel } from './weekLabel';
import type { Program } from '../models/program';
import type { SessionTemplate } from '../models/training';
import { SESSION_STYLE } from '../data/sessionStyle';
import { INTENSITY } from '../data/workoutStructure';
import { modalitySport } from '../data/modalities';
import { placeBrief } from '../data/placeBrief';
import { buildWorkoutPlan, type WorkoutPlan } from './workoutPlan';
import { progressionTarget } from './programLayout';
import { resolveEffectiveFullDuration } from './substitutions';
import { hasRole } from './templateRoles';
import { SPORT_LABEL, sessionKindLabel, templateSport, type Sport } from './sports';
import { addDays, resolveProgramWeek } from '../utils/dates';
import { formatNumberNL } from '../utils/number';
import { kgLabel } from '../utils/kg';

export interface BriefFact {
  value: string;
  label: string;
}

export interface SessionBrief {
  sportLabel: string; // "Hardlopen"
  headline: string; // "HARDLOPEN · BERGOP"
  // Set when the chosen way of training is a different sport than the plan.
  sportSwitch?: string;
  purpose: string;
  weekLabel?: string; // "Week 3 van 20, basisfase · zwaarste week"
  facts: BriefFact[];
  stopSignals: string[];
  tomorrow?: string; // the hiking day: what day 2 asks
  // De uitleg van het sjabloon, zin voor zin, voor een training zonder opbouw (data/sessionStyle.ts#notesAsHowTo).
  howTo?: string[];
  plan?: WorkoutPlan;
}

// "45 min", "2 uur", "2,5 uur".
export function durationLabel(minutes: number): string {
  if (minutes < 90) return `${minutes} min`;
  return `${formatNumberNL(Math.round((minutes / 60) * 2) / 2, 1)} uur`;
}

export function buildSessionBrief(
  template: SessionTemplate,
  dateIso: string | undefined,
  program: Program | null | undefined,
  // `macroFactor`: of MacroFactor gekoppeld is. Alleen met true het feit "Zwaarte volgens MacroFactor"
  // (profielen 14 november, punt I); niet meegegeven telt als niet gekoppeld.
  options: { modalityKey?: string; templates?: SessionTemplate[]; macroFactor?: boolean; exerciseCount?: number; loweredAscentM?: number } = {},
): SessionBrief {
  const style = SESSION_STYLE[template.id];
  const plan = buildWorkoutPlan(template, dateIso, program);
  const minutes = dateIso ? resolveEffectiveFullDuration(template, dateIso, program) : template.durationVariants.full;

  // The sport: the plan's, unless the chosen way of training is another one.
  const planned = template.type === 'strength' || template.type === 'recovery' ? undefined : templateSport(template);
  const chosen: Sport | undefined = options.modalityKey ? modalitySport(options.modalityKey) : undefined;
  const sport = chosen ?? planned;
  // Wandelen en dribbelen in de beginnersstart en een gewone wandeling heten in de kop zoals op Vandaag (I-165).
  const ownKind = !chosen && (hasRole(template, 'start_only') || hasRole(template, 'plain_walk'));
  const sportLabel = sport && !ownKind && template.type !== 'strength' && template.type !== 'recovery' ? SPORT_LABEL[sport] : sessionKindLabel(template);
  const sportSwitch = chosen && planned && chosen !== planned ? `Dit telt als ${SPORT_LABEL[chosen].toLowerCase()}, niet als ${SPORT_LABEL[planned].toLowerCase()}.` : undefined;
  // Zegt de stijl hetzelfde woord als de sport (Wandeling: Wandelen · wandelen), dan staat het er één keer.
  const headline = [sportLabel, placeBrief(template.id, options.modalityKey)?.styleLabel ?? style?.styleLabel]
    .filter((part, i, all): part is string => !!part && !all.slice(0, i).some((p) => p?.toLowerCase() === part.toLowerCase()))
    .join(' · ').toUpperCase();

  // The week: position in the phase and this week's note ("Zwaarste week").
  let weekLabel: string | undefined;
  if (dateIso && program) {
    const position = resolveProgramWeek(program, dateIso);
    if (position) {
      const note = progressionTarget(template, program, dateIso)?.step.note?.split(/, | \(/)[0];
      weekLabel = `${weekPositionLabel(position)}${note ? ` · ${note.toLowerCase()}` : ''}`;
    }
  }

  const step = dateIso ? progressionTarget(template, program, dateIso)?.step : undefined;
  const total = { value: durationLabel(minutes), label: 'totaal' };
  const baseFacts: BriefFact[] = (() => {
    // Een eigen krachttraining van een Krachtblok (tpl_kb_strength_...) staat niet in SESSION_STYLE: de soort bepaalt dan
    // de feiten, nooit de zone van een duurtraining.
    switch (style?.facts ?? (template.type === 'strength' ? 'strength' : template.type === 'recovery' ? 'recovery' : undefined)) {
      case 'intervals': {
        const work = plan?.items.find((it) => 'repeat' in it);
        const hard = work && 'repeat' in work ? work.steps.find((s) => s.intensity === 4) : undefined;
        return [
          total,
          { value: work && 'repeat' in work && hard ? `${work.repeat} × ${Math.round(hard.seconds / 60)} min` : 'Kort', label: 'hard bergop' },
          { value: INTENSITY[4].rpe, label: 'op de heuvel' },
        ];
      }
      case 'long': {
        // Na Akkoord op Minder hoogtemeters (engine/ascentAsk.ts) staat hier het verlaagde getal: dat is wat de
        // training nu vraagt, ook als de stap van de week een ander getal had dan het sjabloon.
        const lowered = options.loweredAscentM;
        const d = lowered !== undefined && Number.isFinite(lowered) && lowered > 0 ? lowered : template.outdoorTarget?.targetElevationM;
        return [total, { value: 'Zone 2', label: 'rustig' }, d ? { value: `±${formatNumberNL(d, 0)} m`, label: 'omhoog als het kan' } : { value: 'Praten kan', label: 'hele zinnen' }];
      }
      case 'hike': {
        const d = step?.elevationGainM ?? template.outdoorTarget?.targetElevationM;
        const kg = step?.backpackKg ?? template.outdoorTarget?.backpackWeightKg;
        return [total, { value: d ? `${formatNumberNL(d, 0)} m` : 'Heuvels', label: 'omhoog en omlaag' }, { value: kg ? kgLabel(kg) : 'Licht', label: 'rugzak' }];
      }
      case 'tempo': {
        const work = plan?.items.find((it) => 'repeat' in it);
        const block = work && 'repeat' in work ? work.steps.find((st) => st.intensity === 3) : undefined;
        return [total, { value: work && 'repeat' in work && block ? `${work.repeat} × ${Math.round(block.seconds / 60)} min` : 'Blokken', label: 'op drempel' }, { value: 'Zone 3', label: 'korte zinnen' }];
      }
      case 'strides': {
        const work = plan?.items.find((it) => 'repeat' in it);
        return [total, { value: work && 'repeat' in work ? `${work.repeat} × 20 s` : 'Kort', label: 'versnellingen' }, { value: 'Zone 2', label: 'de rest rustig' }];
      }
      case 'vo2': {
        const work = plan?.items.find((it) => 'repeat' in it);
        return [total, { value: work && 'repeat' in work ? `${work.repeat} × 4 min` : 'Blokken', label: 'hard' }, { value: 'Zone 4', label: 'ongeveer 5 km-tempo' }];
      }
      case 'descent': {
        const work = plan?.items.find((it) => 'repeat' in it);
        return [total, { value: work && 'repeat' in work ? `${work.repeat} × 1 min` : 'Kort', label: 'hard bergop' }, { value: 'Afdalen', label: 'beheerst, kleine pasjes' }];
      }
      // De korte trapsessie: geen zone en geen hartslag, wel wat je doet.
      case 'stairs':
        return [total, { value: '10 min', label: 'dalen, na 5 min inlopen' }, { value: 'Afdalen', label: 'kleine passen, niet rennen' }];
      // De ijktocht: rustig, en alles hetzelfde als vorige keer.
      case 'calibration':
        return [total, { value: 'Zone 2', label: 'hele zinnen' }, { value: 'Zelfde', label: 'route en rugzak als vorige keer' }];
      case 'fartlek': {
        const work = plan?.items.find((it) => 'repeat' in it);
        return [total, { value: work && 'repeat' in work ? `${work.repeat} × 1 min` : 'Stukken', label: 'hard' }, { value: 'Op gevoel', label: 'niet op het horloge' }];
      }
      case 'progression':
        return [total, { value: 'Zone 2', label: 'het begin' }, { value: `${(() => { const w = plan?.items.find((it) => 'repeat' in it); return w && 'repeat' in w ? w.repeat * 5 : 10; })()} min`, label: 'laatste stuk steviger' }];
      case 'ruck': {
        // The pack of this week (engine/packLadder.ts), else the template's.
        const kg = step?.backpackKg ?? template.outdoorTarget?.backpackWeightKg;
        return [total, { value: kg ? kgLabel(kg) : 'Licht', label: 'rugzak' }, { value: 'Praten kan', label: 'hele zinnen' }];
      }
      case 'test':
        return [{ value: '5 km', label: 'op tijd' }, { value: 'Gelijkmatig', label: 'niet te snel starten' }, { value: 'Vlak', label: 'route' }];
      case 'race':
        return [total, { value: 'Inlopen', label: 'met versnellingen' }, { value: 'Rustig starten', label: 'eerste km' }];
      case 'strength':
        return options.macroFactor !== true
          ? [total, { value: String(options.exerciseCount ?? template.exercises?.length ?? 0), label: 'oefeningen' }]
          : [total, { value: String(options.exerciseCount ?? template.exercises?.length ?? 0), label: 'oefeningen' }, { value: 'MacroFactor', label: 'zwaarte volgens' }];
      case 'walk':
        return [total, { value: 'Eigen tempo', label: 'geen doel' }];
      case 'recovery':
        return [{ value: 'Rust', label: 'of rustig wandelen' }, { value: '30-60 min', label: 'als je wandelt' }, { value: 'Geen doel', label: 'tempo of hartslag' }];
      default:
        return [total, { value: 'Zone 2', label: 'hartslag' }, { value: 'Praten kan', label: 'hele zinnen' }];
    }
  })();

  // De gekozen manier (data/placeBrief.ts): "hard bergop" wordt op de StairMaster "stevig traplopen".
  const place = placeBrief(template.id, options.modalityKey);
  const facts = baseFacts.map((f, i) => {
    if (i === 1 && place?.workLabel) return { ...f, label: place.workLabel };
    if (i === 2 && place?.third) return { value: place.third.value ?? f.value, label: place.third.label };
    return f;
  });

  // The first hiking day: what tomorrow's mountain hike asks.
  let tomorrow: string | undefined;
  if (template.id === 'tpl_hike_day_one' && dateIso && options.templates) {
    const hike = options.templates.find((t) => t.id === 'tpl_mountain_hike');
    const next = hike ? progressionTarget(hike, program, addDays(dateIso, 1)) : undefined;
    if (next) {
      const parts = [durationLabel(next.minutes), next.step.elevationGainM ? `${formatNumberNL(next.step.elevationGainM, 0)} m omhoog` : undefined, next.step.backpackKg ? `${kgLabel(next.step.backpackKg)} rugzak` : undefined].filter(Boolean);
      tomorrow = `Morgen: bergtocht van ${parts.join(', ')}.`;
    }
  }

  return {
    sportLabel,
    headline,
    sportSwitch,
    purpose: place?.purpose ?? style?.purpose ?? plan?.summary ?? template.focus ?? '',
    weekLabel,
    facts,
    stopSignals: place?.stopSignals ?? style?.stopSignals ?? [],
    tomorrow,
    howTo: style?.notesAsHowTo && template.notes ? template.notes.split(/(?<=\.)\s+/).map((s) => s.trim()).filter(Boolean) : undefined,
    plan,
  };
}

// De stappen zoals de gekozen manier ze noemt (data/placeBrief.ts), voor het profiel en het blad Zo doe je het in
// de Briefing. Minuten en zwaarte blijven; wat naar je horloge gaat leest het plan zelf, niet dit.
export function placePlan(plan: WorkoutPlan, templateId: string, placeKey: string | undefined): WorkoutPlan {
  const steps = placeBrief(templateId, placeKey)?.steps;
  if (!steps) return plan;
  const relabel = <S extends { label: string; detail?: string }>(s: S): S => (steps[s.label] ? { ...s, ...steps[s.label] } : s);
  const items = plan.items.map((it) => ('step' in it ? { step: relabel(it.step) } : { repeat: it.repeat, steps: it.steps.map(relabel) }));
  return { ...plan, items, timeline: plan.timeline.map(relabel) };
}
