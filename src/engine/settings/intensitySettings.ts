// The setting "Intensiteit tellen": your running and walking minutes count by heart rate (the advice) or by the plan.
// A missing or damaged value means the advice.

export type IntensityCounting = 'heartrate' | 'plan';
const INTENSITY_COUNTINGS: IntensityCounting[] = ['heartrate', 'plan'];
const DEFAULT_INTENSITY_COUNTING: IntensityCounting = 'heartrate';

export function resolveIntensityCounting(raw: { intensityCounting?: unknown } | undefined): IntensityCounting {
  return INTENSITY_COUNTINGS.find((c) => c === raw?.intensityCounting) ?? DEFAULT_INTENSITY_COUNTING;
}
