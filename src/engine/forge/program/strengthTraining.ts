// Strength training on or off. The advice is on: strength in legs and trunk makes a long descent with a backpack
// lighter. Off means that no strength training comes into your planning any more, also not with body weight only.
// Another choice is always a proposal with Akkoord.

import type { SessionTemplate } from '../../../models/training';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { activeStrengthStrategy } from './strengthProgram';

/** Absent is on (the advice); only `false` turns it off. */
export function strengthTrainingOn(s: { strengthTraining?: unknown }): boolean {
  return s.strengthTraining !== false;
}

/** Every strength training, also with body weight only; isGymStrengthTemplate in templateRoles.ts is only the gym. */
export function isStrengthTemplate(template: Pick<SessionTemplate, 'type'>): boolean {
  return template.type === 'strength';
}

export function strengthAllows(template: Pick<SessionTemplate, 'type'>, s: { strengthTraining?: unknown }): boolean {
  return strengthTrainingOn(s) || !isStrengthTemplate(template);
}

/** The warning when you turn it off. */
export const STRENGTH_OFF_WARNING = 'Kracht helpt bij bergtochten: sterke benen en romp vangen de klappen van het dalen op en sparen je knieën.';

/** The line on the row Kracht without a block: the invitation. */
export const NO_BLOCK_LINE = 'Nog geen krachtblok';

/**
 * The line of the row Kracht on Ascend: the fact line of the Krachtblok, or the invitation without a block. With
 * strength off a new block would be a dead end, so without an active block and without a schedule outside ASCEND
 * there is no row. Otherwise the row stays and says that strength is off.
 */
export function strengthBlockRowLine(
  s: { strengthTraining?: unknown },
  strategies: StrengthProgramStrategy[],
  external: boolean,
  factLine?: string,
): string | undefined {
  if (strengthTrainingOn(s)) return factLine ?? NO_BLOCK_LINE;
  return activeStrengthStrategy(strategies) || external ? 'Kracht staat uit in je planning' : undefined;
}
