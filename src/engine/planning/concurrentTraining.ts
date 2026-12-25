// Advice about two sessions on one day, never a rule that blocks. Combining strength and endurance costs no
// relevant maximal strength or muscle; only explosive strength suffers a little, mostly when the sessions lie close
// together (Schumann et al. 2022, 43 studies). Loading the same system twice in a day is the second concern. A pair
// that is preferred on purpose gets no advice about that.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { LoadLevel } from '../../models/prescription';
import { resolveEffectiveStressProfile } from '../body/stressProfile';
import { isIntentionalBackToBack } from './scheduler';

export interface ConcurrentTrainingTip {
  reason: string;
}

// Any strength template counts: a tired session is worse whatever the lift was for.
function isKeyStrengthSession(template: SessionTemplate): boolean {
  return template.type === 'strength';
}

function isKeyEnduranceSession(template: SessionTemplate): boolean {
  return template.type === 'cardio' || template.type === 'hiking';
}

// Without lowerBodyLoad: the scheduler has a harder rule for the legs, which also covers two sessions on one day.
const SAME_AXIS_LOAD_AXES = ['cardioLoad', 'upperBodyLoad', 'eccentricLoad'] as const;

function findSameAxisHighStacking(templateA: SessionTemplate, templateB: SessionTemplate): (typeof SAME_AXIS_LOAD_AXES)[number] | null {
  const profileA = resolveEffectiveStressProfile(templateA);
  const profileB = resolveEffectiveStressProfile(templateB);
  const isHeavy = (level: LoadLevel | undefined) => level === 'heavy';
  return SAME_AXIS_LOAD_AXES.find((axis) => isHeavy(profileA[axis]) && isHeavy(profileB[axis])) ?? null;
}

const AXIS_LABEL_NL: Record<(typeof SAME_AXIS_LOAD_AXES)[number], string> = {
  cardioLoad: 'cardiovasculaire belasting',
  upperBodyLoad: 'bovenlichaamsbelasting',
  eccentricLoad: 'excentrische belasting',
};

export function suggestSameDayOrder(
  daySessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
): ConcurrentTrainingTip | null {
  const active = daySessions.filter((s) => s.status !== 'skipped');
  const activeTemplates = active
    .map((s) => templateById.get(s.templateId))
    .filter((t): t is SessionTemplate => !!t);

  for (let i = 0; i < activeTemplates.length; i++) {
    for (let j = i + 1; j < activeTemplates.length; j++) {
      if (isIntentionalBackToBack(activeTemplates[i], activeTemplates[j])) continue;

      const axis = findSameAxisHighStacking(activeTemplates[i], activeTemplates[j]);
      if (axis) {
        return {
          reason: `${activeTemplates[i].name} en ${activeTemplates[j].name} staan vandaag beide gepland en scoren allebei zwaar op ${AXIS_LABEL_NL[axis]}. Overweeg er een paar uur tussen te zetten, of één ervan een andere dag te geven, dit stapelt dezelfde belasting twee keer op één dag.`,
        };
      }
    }
  }

  const strengthSession = active.find((s) => {
    const template = templateById.get(s.templateId);
    return !!template && isKeyStrengthSession(template);
  });
  const enduranceSession = active.find((s) => {
    const template = templateById.get(s.templateId);
    return !!template && isKeyEnduranceSession(template);
  });
  if (!strengthSession || !enduranceSession) return null;

  const strengthName = templateById.get(strengthSession.templateId)?.name ?? strengthSession.templateId;
  const enduranceName = templateById.get(enduranceSession.templateId)?.name ?? enduranceSession.templateId;

  // Both heavy for the legs only happens on purpose. The run goes first, because its quality counts toward your
  // goal, and the strength at least 6 hours later, when the interference is smallest.
  const bothLegs = [strengthSession, enduranceSession].every((s) => {
    const t = templateById.get(s.templateId);
    return !!t && resolveEffectiveStressProfile(t).lowerBodyLoad === 'heavy';
  });
  if (bothLegs) {
    return {
      reason: `${enduranceName} en ${strengthName} op één dag: doe eerst ${enduranceName.toLowerCase()} en liefst 6 uur later ${strengthName} (minstens 3; voel je je eerder fit, dan kan het eerder). Zo blijven de dagen eromheen rustig.`,
    };
  }

  return {
    reason: `${strengthName} en ${enduranceName} staan vandaag beide gepland. Zet er bij voorkeur een paar uur tussen, een zware sessie vlak vóór de andere kan de kwaliteit ervan drukken, ook al is dat op de langere termijn meestal geen probleem.`,
  };
}
