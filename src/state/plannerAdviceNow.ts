// The question of the weekly prescription as it would be asked now, without writing anything.

import type { Advice } from '../engine/today/adviceEngine';
import { plannerCard } from '../engine/planning/plannerCard';
import { runWeeklyPrescriptionStep } from '../storage/planning/weeklyPrescriptionStep';
import { todayISO } from '../utils/dates';
import { planSettled } from './planningSync';

export async function plannerAdviceNow(): Promise<Advice | null> {
  await planSettled();
  const outcome = await runWeeklyPrescriptionStep(todayISO(), { onlyAsk: true });
  return outcome.kind === 'ask' ? plannerCard(outcome) : null;
}
