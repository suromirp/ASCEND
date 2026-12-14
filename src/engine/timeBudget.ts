// ASCEND: Trainingstijd per dag aan of uit (I-442, besluit 2026-12-14-trainingstijd-aan-uit.md).
// Het budget zelf (availability.dailyTimeBudget) blijft altijd opgeslagen. Uit is alleen een andere
// weergave voor de planning: elke trainingsdag krijgt een budget dat niet telt (MINUTES_OFF), zodat alle
// plekken die al op "heeft deze dag een budget" kijken zonder aanpassing dezelfde vorm zien. Alleen
// scheduler.ts#dayHasRoomFor kent het teken en past dan de regel "een tweede training alleen als de week geen
// andere vrije trainingsdag heeft" toe. Aan (het advies en de standaard) geeft het budget ongewijzigd door.

import type { DailyTimeBudget, TrainingAvailability, Weekday } from '../models/goalEngineConfig';

export const MINUTES_OFF = 100_000;

const WEEKDAY_BY_ISO: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export function isMinutesOff(budget: DailyTimeBudget | undefined): boolean {
  return !!budget && budget.preferredMinutes >= MINUTES_OFF;
}

// Staat de trainingstijd per dag aan? Een ontbrekend veld is Aan, zodat oude gegevens en back-ups niet veranderen.
export function timeBudgetOn(availability: Pick<TrainingAvailability, 'dailyTimeBudgetEnabled'>): boolean {
  return availability.dailyTimeBudgetEnabled !== false;
}

// Het budget zoals de planning het leest. `restDay` is de rustdag (1 tot 5, maandag is 1): die dag is geen
// vrije dag om een tweede training te ontlopen, dus hij krijgt bij Uit geen teken en blijft één per dag.
export function effectiveTimeBudget(
  availability: Pick<TrainingAvailability, 'dailyTimeBudget' | 'dailyTimeBudgetEnabled' | 'allowedDays'>,
  restDay: number | undefined = 1,
): Partial<Record<Weekday, DailyTimeBudget>> {
  if (timeBudgetOn(availability)) return availability.dailyTimeBudget;
  const off: Partial<Record<Weekday, DailyTimeBudget>> = {};
  for (const day of availability.allowedDays) {
    if (WEEKDAY_BY_ISO[restDay - 1] === day) continue;
    off[day] = { preferredMinutes: MINUTES_OFF, softFlexMinutes: 0 };
  }
  return off;
}

// Een budget dat echt minuten telt voor die weekdag; bij Uit en zonder budget: undefined.
export function countedBudget(map: Partial<Record<Weekday, DailyTimeBudget>> | undefined, weekday: Weekday): DailyTimeBudget | undefined {
  const b = map?.[weekday];
  return isMinutesOff(b) ? undefined : b;
}

// Staat er een echt budget in de kaart (niet leeg en niet Uit)? Voor teksten die "stel de tijd in" zeggen.
export function hasCountedBudget(map: Partial<Record<Weekday, DailyTimeBudget>> | undefined): boolean {
  return Object.values(map ?? {}).some((b) => !isMinutesOff(b));
}

// Het hele availability-object zoals de planning het leest, voor de plekken die het als geheel doorgeven.
export function planningAvailability(availability: TrainingAvailability, restDay?: number): TrainingAvailability {
  return timeBudgetOn(availability) ? availability : { ...availability, dailyTimeBudget: effectiveTimeBudget(availability, restDay) };
}
