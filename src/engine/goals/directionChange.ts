import { DIRECTIONS, GUIDELINE_MINUTES, GUIDELINE_STRENGTH, type DirectionId } from '../../data/directions';
import { belowGuideline, budgetFor, resolveWeekBudget } from '../week/weekBudget';
import { strengthTrainingOn } from '../forge/program/strengthTraining';

export function directionChangeTitle(id: DirectionId): string {
  return `Richting: ${DIRECTIONS[id].label}`;
}

const WHAT_IT_DOES: Record<DirectionId, string> = {
  maintain: 'Elke week hetzelfde, en elke vierde week wat lichter.',
  improve: 'Drie weken opbouwen, dan een lichtere week.',
  stronger: 'Kracht staat voorop. De duur loopt rustig mee en is elke vierde week wat korter.',
  easy: 'Elke week hetzelfde en nooit een harde training: de heuvelloop van de zaterdag wordt een herstelloop.',
};

const ORDINAL: Record<number, string> = { 2: 'tweede', 3: 'derde', 4: 'vierde', 5: 'vijfde', 6: 'zesde', 7: 'zevende' };

/**
 * What the plan really holds, so that the text follows the plan: `strength` is its number of strength days. `days`
 * and `fitsWith` (the number of days with which the budget does fit) only when it differs from what the direction
 * asks.
 */
export interface PlannedStrength {
  strength: number;
  days?: number;
  fitsWith?: number;
  // False when the week holds no run.
  runs?: boolean;
}

function strengthPart(budget: number, planned: PlannedStrength | undefined): string {
  if (!planned || planned.strength === budget) return `${budget} keer kracht`;
  const fits = planned.fitsWith === undefined ? ''
    : planned.days !== undefined && planned.fitsWith === planned.days + 1 && ORDINAL[planned.fitsWith] ? `, met een ${ORDINAL[planned.fitsWith]} dag past het`
    : `, met ${planned.fitsWith} dagen per week past het`;
  // More than the direction asks is no shortage, so there is no "past het" here.
  if (planned.strength > budget) return `${planned.strength} keer kracht, meer dan de ${budget} die je richting vraagt`;
  return `${planned.strength} keer kracht; je richting vraagt ${budget}${fits}`;
}

// Below the guideline is a choice. When the sentence names two numbers for strength, it also says which one is below
// the guideline, because "Dat" would point at the wrong one.
function guidelineLine(week: string, budget: { minutes: number; strength: number }, on: boolean, planned: PlannedStrength | undefined): string {
  if (!planned || planned.strength === budget.strength || !on) return belowGuideline(budget, on) ? `${week} Dat is onder de richtlijn, en dat mag een keuze zijn.` : week;
  const below = [
    ...(budget.minutes < GUIDELINE_MINUTES ? [`${budget.minutes} minuten`] : []),
    ...(planned.strength < GUIDELINE_STRENGTH ? [`${planned.strength} keer kracht`] : []),
  ];
  if (below.length === 0) return week;
  return `${week} Met ${below.join(' en ')} zit je onder de richtlijn, en dat mag een keuze zijn.`;
}

/**
 * With strength training off the budget counts no strength, so the lines name only minutes and running. `planned` is
 * for the first proposal, which names the strength days of the plan.
 */
export function directionChangeLines(id: DirectionId, settings: { weekBudget?: unknown; strengthTraining?: unknown }, planned?: PlannedStrength): string[] {
  const on = strengthTrainingOn(settings);
  const budget = budgetFor(id, { choice: resolveWeekBudget(settings.weekBudget) });
  const minutes = planned?.runs === false ? '' : `${budget.minutes} minuten`;
  const week = `Je week: ${[minutes, on ? strengthPart(budget.strength, planned) : ''].filter(Boolean).join(' en ')}.`;
  return [
    `Richting: ${DIRECTIONS[id].label}.`,
    // Without a run the minutes are not named, so there is nothing to measure against the guideline for them.
    guidelineLine(week, minutes ? budget : { ...budget, minutes: GUIDELINE_MINUTES }, on, planned),
    // With strength training off it does not come first, so "Sterker worden" only says what the duration does.
    !on && id === 'stronger' ? 'De duur loopt rustig mee en is elke vierde week wat korter.' : WHAT_IT_DOES[id],
    'Geen bergtocht en geen rugzak, tot je een tocht als doel kiest.',
    on ? 'Je week bestaat uit kracht en lopen. Andere sporten die je doet tellen straks gewoon mee.' : 'Je week bestaat uit lopen. Andere sporten die je doet tellen straks gewoon mee.',
  ];
}
