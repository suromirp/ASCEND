import type { SubjectiveFeel } from '../../../models/training';
import { anySportDefinition } from '../../../data/sports';
import { formatNumberNL } from '../../../utils/number';
import { formatHoursMinutesNL } from '../../../utils/dates';
import type { ExternalActivityKind, ExternalActivity } from './externalActivity';

const ACTIVITY_KIND_LABEL: Record<ExternalActivityKind, string> = {
  run: 'Loop',
  hike: 'Wandeling',
  ride: 'Fietstocht',
  strength: 'Krachttraining',
  other: 'Activiteit',
};

export function durationLabel(sec: number): string {
  return formatHoursMinutesNL(Math.max(1, Math.round(sec / 60)));
}

export function describeActivity(activity: ExternalActivity): string {
  const parts: string[] = [activity.countedSport ? anySportDefinition(activity.countedSport).label : activity.otherType ? activity.otherType.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2') : ACTIVITY_KIND_LABEL[activity.kind]];
  if (activity.distanceM !== undefined && activity.distanceM > 0) parts.push(`${formatNumberNL(activity.distanceM / 1000, 1)} km`);
  parts.push(durationLabel(activity.durationSec));
  if (activity.elevationGainM !== undefined && activity.elevationGainM >= 1) {
    parts.push(`+${formatNumberNL(activity.elevationGainM, 0)} m${activity.treadmill ? ' (geschat)' : ''}`);
  }
  return parts.join(', ');
}

const FEEL_LABEL: Record<SubjectiveFeel, string> = { better: 'beter dan normaal', normal: 'zoals normaal', worse: 'zwaarder dan normaal' };

export function describeActivityDetails(activity: ExternalActivity): string[] {
  const lines: string[] = [];
  if (activity.elevationLossM !== undefined && activity.elevationLossM >= 1) {
    lines.push(`Gedaald: ${formatNumberNL(activity.elevationLossM, 0)} m`);
  }
  if (activity.avgHeartRate !== undefined) {
    lines.push(`Hartslag gemiddeld ${activity.avgHeartRate}${activity.maxHeartRate !== undefined ? `, hoogst ${activity.maxHeartRate}` : ''} slagen per minuut`);
  }
  if (activity.rpe !== undefined) lines.push(`Inspanning ${activity.rpe} van 10 (zoals je op je horloge invulde)`);
  if (activity.feel) lines.push(`Gevoel: ${FEEL_LABEL[activity.feel]}`);
  const form = describeRunForm(activity);
  if (form) lines.push(form);
  return lines;
}

/** A fact without a judgement: one run says little about form. */
export function describeRunForm(activity: Pick<ExternalActivity, 'kind' | 'dynamics'>): string | undefined {
  const d = activity.dynamics;
  if (activity.kind !== 'run' || !d) return undefined;
  const parts: string[] = [];
  if (d.stanceTimeMs !== undefined) parts.push(`grondcontact ${formatNumberNL(d.stanceTimeMs, 0)} ms`);
  if (d.stepLengthM !== undefined) parts.push(`pas ${formatNumberNL(d.stepLengthM, 2)} m`);
  if (parts.length === 0) return undefined;
  const line = parts.join(', ');
  return `Loopvorm: ${line}`;
}
