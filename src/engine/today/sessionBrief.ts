// The head of a training, for the training screen and the info screen alike. The chosen way to train (modality)
// decides the sport, so a ride on a run day reads "FIETSEN".

import { weekPositionLabel } from '../week/weekLabel';
import { askedClimb } from '../running/ladderHikes';
import type { Program } from '../../models/program';
import type { SessionTemplate } from '../../models/training';
import { SESSION_STYLE } from '../../data/sessionStyle';
import { INTENSITY } from '../../data/workoutStructure';
import { ladderText } from '../../text/ladder';
import { strengthStartText } from '../../text/strengthStart';
import { modalitySport } from '../../data/modalities';
import { placeBrief } from '../../data/placeBrief';
import { buildWorkoutPlan, type WorkoutPlan } from '../forge/session/workoutPlan';
import { progressionTarget } from '../planning/programProgression';
import { resolveEffectiveFullDuration, walkJogOn } from '../planning/substitutions';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { hasRole } from '../planning/templateRoles';
import { SPORT_LABEL, sessionKindLabel, templateSport, type Sport } from '../history/sports';
import { addDays, resolveProgramWeek } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { kgLabel } from '../../utils/kg';

export interface BriefFact {
  value: string;
  label: string;
  // How to do the training at all, such as taking turns or the blocks of an interval: without it the card on Vandaag does not say what to do.
  essential?: true;
}

export interface SessionBrief {
  // For example "Hardlopen".
  sportLabel: string;
  // For example "HARDLOPEN · BERGOP".
  headline: string;
  // Set when the chosen way of training is another sport than the plan.
  sportSwitch?: string;
  purpose: string;
  // For example "Week 3 van 20, basisfase · zwaarste week".
  weekLabel?: string;
  facts: BriefFact[];
  stopSignals: string[];
  stopBehindButton: boolean;
  // On the first hiking day: what day two asks.
  tomorrow?: string;
  // The notes of the template, sentence by sentence, for a training without steps.
  howTo?: string[];
  plan?: WorkoutPlan;
}

const ESSENTIAL = { essential: true } as const;

// "45 min", "2 uur", "2,5 uur".
export function durationLabel(minutes: number): string {
  if (minutes < 90) return `${minutes} min`;
  return `${formatNumberNL(Math.round((minutes / 60) * 2) / 2, 1)} uur`;
}

export function buildSessionBrief(
  template: SessionTemplate,
  dateIso: string | undefined,
  program: Program | null | undefined,
  // `macroFactor`: whether MacroFactor is connected. Absent counts as not connected.
  options: { modalityKey?: string; templates?: SessionTemplate[]; macroFactor?: boolean; exerciseCount?: number; loweredAscentM?: number } = {},
): SessionBrief {
  const style = SESSION_STYLE[template.id];
  const plan = buildWorkoutPlan(template, dateIso, program);
  const minutes = dateIso ? resolveEffectiveFullDuration(template, dateIso, program) : template.durationVariants.full;

  const planned = template.type === 'strength' || template.type === 'recovery' ? undefined : templateSport(template);
  const chosen: Sport | undefined = options.modalityKey ? modalitySport(options.modalityKey) : undefined;
  const sport = chosen ?? planned;
  // Walking in the beginner start and a plain walk keep their own name, the same as on Vandaag.
  const ownKind = !chosen && (hasRole(template, 'start_only') || hasRole(template, 'plain_walk'));
  const sportLabel = sport && !ownKind && template.type !== 'strength' && template.type !== 'recovery' ? SPORT_LABEL[sport] : sessionKindLabel(template);
  const sportSwitch = chosen && planned && chosen !== planned ? `Dit telt als ${SPORT_LABEL[chosen].toLowerCase()}, niet als ${SPORT_LABEL[planned].toLowerCase()}.` : undefined;
  // A style word equal to the sport ("Wandelen · wandelen") shows once.
  const headline = [sportLabel, placeBrief(template.id, options.modalityKey)?.styleLabel ?? style?.styleLabel]
    .filter((part, i, all): part is string => !!part && !all.slice(0, i).some((p) => p?.toLowerCase() === part.toLowerCase()))
    .join(' · ').toUpperCase();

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
    // The own strength training of a strength block (tpl_kb_strength_...) has no entry in SESSION_STYLE, so its type
    // decides and it never gets the zone of an endurance training.
    switch (style?.facts ?? (template.type === 'strength' ? 'strength' : template.type === 'recovery' ? 'recovery' : undefined)) {
      case 'intervals': {
        const work = plan?.items.find((it) => 'repeat' in it);
        const hard = work && 'repeat' in work ? work.steps.find((s) => s.intensity === 4) : undefined;
        return [
          total,
          { value: work && 'repeat' in work && hard ? `${work.repeat} × ${Math.round(hard.seconds / 60)} min` : 'Kort', label: 'hard bergop', ...(work && hard ? ESSENTIAL : {}) },
          { value: INTENSITY[4].rpe, label: 'op de heuvel' },
        ];
      }
      case 'long': {
        // After an accepted "Minder hoogtemeters" the lowered number is what the training asks, also when the week
        // step differs from the template.
        const lowered = options.loweredAscentM;
        const d = lowered !== undefined && Number.isFinite(lowered) && lowered >= 0 ? lowered : template.outdoorTarget?.targetElevationM;
        return [total, { value: 'Zone 2', label: 'rustig' }, d ? { value: `±${formatNumberNL(d, 0)} m`, label: 'omhoog als het kan' } : { value: 'Praten kan', label: 'hele zinnen' }];
      }
      case 'hike': {
        const d = askedClimb(template.id, step?.elevationGainM ?? template.outdoorTarget?.targetElevationM, minutes);
        const kg = step?.backpackKg ?? template.outdoorTarget?.backpackWeightKg;
        return [total, { value: d ? `${formatNumberNL(d, 0)} m` : 'Heuvels', label: 'omhoog en omlaag' }, { value: kg ? kgLabel(kg) : 'Licht', label: 'rugzak' }];
      }
      case 'tempo': {
        const work = plan?.items.find((it) => 'repeat' in it);
        const block = work && 'repeat' in work ? work.steps.find((st) => st.intensity === 3) : undefined;
        return [total, { value: work && 'repeat' in work && block ? `${work.repeat} × ${Math.round(block.seconds / 60)} min` : 'Blokken', label: 'op drempel', ...(work && block ? ESSENTIAL : {}) }, { value: 'Zone 3', label: 'korte zinnen' }];
      }
      case 'strides': {
        const work = plan?.items.find((it) => 'repeat' in it);
        return [total, { value: work && 'repeat' in work ? `${work.repeat} × 20 s` : 'Kort', label: 'versnellingen' }, { value: 'Zone 2', label: 'de rest rustig' }];
      }
      case 'vo2': {
        const work = plan?.items.find((it) => 'repeat' in it);
        return [total, { value: work && 'repeat' in work ? `${work.repeat} × 4 min` : 'Blokken', label: 'hard', ...(work ? ESSENTIAL : {}) }, { value: 'Zone 4', label: 'ongeveer 5 km-tempo' }];
      }
      case 'descent': {
        const work = plan?.items.find((it) => 'repeat' in it);
        return [total, { value: work && 'repeat' in work ? `${work.repeat} × 1 min` : 'Kort', label: 'hard bergop' }, { value: 'Afdalen', label: 'beheerst, kleine pasjes' }];
      }
      // The short stair session: no zone and no heart rate.
      case 'stairs':
        return [total, { value: '10 min', label: 'dalen, na 5 min inlopen' }, { value: 'Afdalen', label: 'kleine passen, niet rennen' }];
      // The calibration trek: easy, and everything the same as last time.
      case 'calibration':
        return [total, { value: 'Zone 2', label: 'hele zinnen' }, { value: 'Zelfde', label: 'route en rugzak als vorige keer' }];
      case 'fartlek': {
        const work = plan?.items.find((it) => 'repeat' in it);
        return [total, { value: work && 'repeat' in work ? `${work.repeat} × 1 min` : 'Stukken', label: 'hard' }, { value: 'Op gevoel', label: 'niet op het horloge' }];
      }
      case 'progression':
        return [total, { value: 'Zone 2', label: 'het begin' }, { value: `${(() => { const w = plan?.items.find((it) => 'repeat' in it); return w && 'repeat' in w ? w.repeat * 5 : 10; })()} min`, label: 'laatste stuk steviger' }];
      case 'ruck': {
        // The pack of this week, else that of the template.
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
      default: {
        const inTurn = dateIso ? walkJogOn(template, dateIso, program) : undefined;
        const how: BriefFact = inTurn ? { value: ladderText.inTurn(inTurn.jog, inTurn.walk), label: ladderText.inTurnLabel, essential: true } : { value: 'Zone 2', label: 'hartslag' };
        return [total, how, { value: 'Praten kan', label: 'hele zinnen' }];
      }
    }
  })();

  // The chosen place words it differently: "hard bergop" is "stevig traplopen" on the StairMaster.
  const place = placeBrief(template.id, options.modalityKey);
  const facts = baseFacts.map((f, i) => {
    if (i === 1 && place?.workLabel) return { ...f, label: place.workLabel };
    if (i === 2 && place?.third) return { value: place.third.value ?? f.value, label: place.third.label };
    return f;
  });

  let tomorrow: string | undefined;
  if (template.id === 'tpl_hike_day_one' && dateIso && options.templates) {
    const hike = options.templates.find((t) => t.id === 'tpl_mountain_hike');
    const next = hike ? progressionTarget(hike, program, addDays(dateIso, 1)) : undefined;
    if (hike && next) {
      // The number of Week: what you hiked lately can make it shorter than the plan.
      const minutes = resolveEffectiveFullDuration(hike, addDays(dateIso, 1), program);
      const climb = askedClimb(hike.id, next.step.elevationGainM, minutes);
      const parts = [durationLabel(minutes), climb ? `${formatNumberNL(climb, 0)} m omhoog` : undefined, next.step.backpackKg ? `${kgLabel(next.step.backpackKg)} rugzak` : undefined].filter(Boolean);
      tomorrow = `Morgen: bergtocht van ${parts.join(', ')}.`;
    }
  }

  const startPurpose = template.startStage ? (isLegHeavyTemplate(template) ? strengthStartText.purposeLegs : strengthStartText.purposeUpper) : undefined;

  return {
    sportLabel,
    headline,
    sportSwitch,
    purpose: startPurpose ?? place?.purpose ?? style?.purpose ?? plan?.summary ?? template.focus ?? '',
    weekLabel,
    facts,
    stopSignals: place?.stopSignals ?? style?.stopSignals ?? [],
    stopBehindButton: style?.stopBehindButton === true,
    tomorrow,
    howTo: style?.notesAsHowTo && template.notes ? template.notes.split(/(?<=\.)\s+/).map((s) => s.trim()).filter(Boolean) : undefined,
    plan,
  };
}

// Only the words follow the chosen place; minutes and effort stay. The watch reads the plan itself, not this.
export function placePlan(plan: WorkoutPlan, templateId: string, placeKey: string | undefined): WorkoutPlan {
  const { steps, why } = placeBrief(templateId, placeKey) ?? {};
  if (!steps) return plan;
  const relabel = <S extends { label: string; detail?: string }>(s: S): S => (steps[s.label] ? { ...s, ...steps[s.label] } : s);
  const items = plan.items.map((it) => ('step' in it ? { step: relabel(it.step) } : { repeat: it.repeat, steps: it.steps.map(relabel) }));
  return { ...plan, items, timeline: plan.timeline.map(relabel), ...(why ? { builds: [{ why }], keyTag: undefined } : {}) };
}
