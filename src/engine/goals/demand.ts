// What a goal asks, per capability. A requirement that is not filled in is unknown, never zero, and one that this
// engine does not know is skipped, never guessed at.

import type { GoalRequirement } from '../../models/goals';
import type { CapabilityDemand } from '../../models/capability';
import type { MeasuredValue } from '../../models/units';
import { typicalDayValue, estimatedHikingMinutes } from './goalRoute';

function req(requirements: GoalRequirement[], kind: GoalRequirement['kind']): GoalRequirement | undefined {
  return requirements.find((r) => r.kind === kind);
}

/** The one place that reads the pack weight a goal asks for. */
export function targetPackWeightKg(requirements: GoalRequirement[]): number | undefined {
  return req(requirements, 'packWeight')?.target?.amount;
}

export function computeDemand(requirements: GoalRequirement[]): CapabilityDemand[] {
  const demand: CapabilityDemand[] = [];
  const discipline = requirements.find((r) => r.discipline)?.discipline;

  // Compared as a typical day, never as a route total: that is what one training session can be held against. A goal
  // of several days without a day count gives no demand at all, rather than the total.
  const distanceDay = typicalDayValue(requirements, 'distance')?.value;
  const gainDay = typicalDayValue(requirements, 'elevationGain')?.value;
  const lossDay = typicalDayValue(requirements, 'elevationLoss')?.value;
  const targetTime = req(requirements, 'targetTime');
  const duration = req(requirements, 'duration');
  const packWeight = req(requirements, 'packWeight');
  const consecutiveDays = req(requirements, 'consecutiveDays');

  // Distance asks for endurance and for repeated impact. For hiking the day is expressed as time on foot, the unit in
  // which hikes are recorded, because otherwise the two could not be compared.
  if (distanceDay) {
    let enduranceDemand: MeasuredValue = distanceDay;
    if (discipline === 'hiking' && distanceDay.unit === 'km') {
      enduranceDemand = { amount: estimatedHikingMinutes(distanceDay.amount, gainDay?.amount, lossDay?.amount), unit: 'min' };
    }
    demand.push({ key: { dimension: 'endurance_duration', discipline }, demand: enduranceDemand, criticality: 'critical' });
    demand.push({ key: { dimension: 'mechanical_tolerance', discipline }, demand: enduranceDemand, criticality: 'critical' });
  }

  if (!distanceDay && duration?.target) {
    demand.push({ key: { dimension: 'endurance_duration', discipline }, demand: duration.target, criticality: 'critical' });
  }

  // Running only: a target speed on the bike is unreliable without route, wind and equipment.
  if (discipline === 'running' && distanceDay && targetTime?.target && distanceDay.unit === 'km' && targetTime.target.unit === 'min') {
    const paceMinPerKm = targetTime.target.amount / distanceDay.amount;
    demand.push({
      key: { dimension: 'sustainable_output', discipline },
      demand: { amount: paceMinPerKm, unit: 'min_per_km' },
      criticality: 'critical',
    });
  }

  // A cycling goal climbs on the bike, so it has its own ascent key. Descending on a bike and bike bags are not the
  // eccentric load and the pack that the hiking dimensions measure, so a cycling goal does not ask for those.
  const cycling = discipline === 'cycling';
  if (gainDay && gainDay.amount > 0) {
    demand.push({ key: cycling ? { dimension: 'ascent_capacity', discipline } : { dimension: 'ascent_capacity' }, demand: gainDay, criticality: 'critical' });
  }

  // Descent is never inferred from ascent.
  if (!cycling && lossDay && lossDay.amount > 0) {
    demand.push({ key: { dimension: 'descent_tolerance' }, demand: lossDay, criticality: 'critical' });
  }

  if (!cycling && packWeight?.target && packWeight.target.amount > 0) {
    demand.push({ key: { dimension: 'load_carriage' }, demand: packWeight.target, criticality: 'critical' });
  }

  // The longest stretch of days in a row, never the day count of a trip done in stages.
  if (consecutiveDays?.target && consecutiveDays.target.amount > 1) {
    demand.push({ key: { dimension: 'multi_day_durability' }, demand: consecutiveDays.target, criticality: 'critical' });
  }

  // No demand for aerobic_engine or strength: both matter, but a goal gives no number for them, and an invented one
  // would be false precision.

  return demand;
}
