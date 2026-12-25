// Reads which capabilities a template exercises by its shape, because a planned session has not proven anything
// yet. What a done session proves comes from `capability.ts#extractEvidenceFromLog`. The two stay apart on purpose:
// intent is not fact.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { CapabilityDemand, CapabilityKey } from '../../models/capability';
import type { SessionContribution } from '../../models/feasibility';
import { templateSport } from '../history/sports';

function inferDiscipline(template: SessionTemplate): string | undefined {
  return templateSport(template);
}

// Must give the same dimensions as `extractEvidenceFromLog` would for a session of this shape.
export function inferCapabilityKeysForTemplate(template: SessionTemplate): CapabilityKey[] {
  const keys: CapabilityKey[] = [];
  const discipline = inferDiscipline(template);

  if (template.type !== 'recovery') {
    keys.push({ dimension: 'aerobic_engine' });
  }

  if (discipline) {
    keys.push({ dimension: 'endurance_duration', discipline });
    keys.push({ dimension: 'mechanical_tolerance', discipline });
    if (discipline === 'running') {
      keys.push({ dimension: 'sustainable_output', discipline });
    }
  }

  // A ride climbs for cycling and partly for hiking, but it never trains time on the feet, descent or pack.
  if (discipline === 'cycling') {
    keys.push({ dimension: 'ascent_capacity', discipline }, { dimension: 'ascent_capacity' });
    return keys;
  }

  if (template.outdoorTarget?.targetElevationM) {
    keys.push({ dimension: 'ascent_capacity' });
    // Only a real hike goes down; an incline treadmill does not.
    if (template.type === 'hiking') {
      keys.push({ dimension: 'descent_tolerance' });
    }
  }

  if (template.outdoorTarget?.backpackWeightKg) {
    keys.push({ dimension: 'load_carriage' });
  }

  if (template.type === 'strength') {
    keys.push({ dimension: 'strength' });
  }

  return keys;
}

function keysOverlap(a: CapabilityKey[], b: CapabilityKey[]): boolean {
  return a.some((ak) => b.some((bk) => ak.dimension === bk.dimension && ak.discipline === bk.discipline));
}

export interface GoalDemand {
  goalId: string;
  demands: CapabilityDemand[];
}

/** One row per session and goal. A session that serves more goals has more rows, which `goalArbiter.ts` reads. */
export function resolveSessionContributions(
  plannedSessions: PlannedSession[],
  templates: SessionTemplate[],
  goalDemands: GoalDemand[],
): SessionContribution[] {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const contributions: SessionContribution[] = [];

  for (const session of plannedSessions) {
    const template = templateById.get(session.templateId);
    if (!template) continue;
    const sessionKeys = inferCapabilityKeysForTemplate(template);
    if (sessionKeys.length === 0) continue;

    for (const goal of goalDemands) {
      const demandKeys = goal.demands.map((d) => d.key);
      const matchingKeys = sessionKeys.filter((sk) => keysOverlap([sk], demandKeys));
      if (matchingKeys.length > 0) {
        contributions.push({ plannedSessionId: session.id, goalId: goal.goalId, capabilityKeys: matchingKeys });
      }
    }
  }

  return contributions;
}
