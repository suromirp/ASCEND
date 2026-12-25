// A threshold from a lab test. It goes before every estimate: a test run never replaces it (zoneUpdate.ts). The first
// threshold (LT1) sets the top of zone 2. Both are lines in the history of heartAnchors.ts. Nothing changes until Akkoord.

import type { AnchorEntry, LabMethod } from '../../models/heartAnchor';
import type { ZoneAnswer } from '../../models/zoneAnswer';
import type { Intensity } from '../../data/workoutStructure';
import { thresholdText } from '../../text/threshold';
import { formatDateNL } from '../../utils/dates';
import { heartRateProblem } from '../forge/session/inputLimits';
import { anchorHistory, currentAnchor, typeAnchor, type AnchorPatch } from './heartAnchors';
import { usableLt1, zoneBpm, type HeartRateSettings } from './heartRateZones';

interface Settings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
}

export interface LabTest {
  /** ISO day of the test. */
  day: string;
  lthr?: number;
  lt1Hr?: number;
  method?: LabMethod;
}

/** The line of the threshold when it is a lab value. */
export function labThreshold(settings: Settings): AnchorEntry | undefined {
  const line = currentAnchor(settings, 'lthr');
  return line?.source === 'labtest' ? line : undefined;
}

/** What to start the form with: the lab value that holds now. */
export function labTestNow(settings: Settings): Partial<LabTest> {
  const second = labThreshold(settings);
  const first = currentAnchor(settings, 'lt1Hr');
  return {
    day: second?.measuredOn ?? first?.measuredOn,
    lthr: second?.value,
    lt1Hr: first?.value,
    method: second?.method,
  };
}

function after(hr: HeartRateSettings, lab: LabTest): HeartRateSettings {
  return { ...hr, ...(lab.lthr !== undefined ? { lthr: lab.lthr } : {}), ...(lab.lt1Hr !== undefined ? { lt1Hr: lab.lt1Hr } : {}) };
}

/** Why this lab test cannot be saved; undefined when it can. */
export function labTestProblem(settings: Settings, lab: LabTest, today: string): string | undefined {
  const text = thresholdText.problem;
  const hr = settings.heartRate ?? {};
  if (lab.lthr === undefined && lab.lt1Hr === undefined) return text.empty;
  const limit = heartRateProblem('lthr', lab.lthr, hr) ?? heartRateProblem('lt1Hr', lab.lt1Hr, {});
  if (limit) return limit;
  const next = after(hr, lab);
  if (lab.lt1Hr !== undefined) {
    if (next.lthr === undefined) return text.needsSecond;
    if (usableLt1(next) === undefined) return text.apart(lab.lt1Hr, next.lthr);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lab.day)) return text.noDay;
  return lab.day <= today ? undefined : text.day;
}

export interface ZoneChange {
  zone: Intensity;
  from?: [number, number];
  to: [number, number];
}

/** The zones before and after, for the proposal. */
export function labTestZones(settings: Settings, lab: LabTest): ZoneChange[] {
  const next = after(settings.heartRate ?? {}, lab);
  return ([1, 2, 3, 4] as const).flatMap((zone) => {
    const to = zoneBpm(zone, next);
    return to ? [{ zone, from: zoneBpm(zone, settings.heartRate), to }] : [];
  });
}

// Already there with this value, day and method.
function stored(settings: Settings, lab: LabTest, field: 'lthr' | 'lt1Hr'): boolean {
  const line = currentAnchor(settings, field);
  if (line?.source !== 'labtest' || line.value !== lab[field] || line.measuredOn !== lab.day) return false;
  return field === 'lt1Hr' || line.method === (lab.method ?? 'other');
}

/** Akkoord would change something: a number, its day or its method. */
export function labTestIsNew(settings: Settings, lab: LabTest): boolean {
  return (['lthr', 'lt1Hr'] as const).some((f) => lab[f] !== undefined && !stored(settings, lab, f));
}

/** After Akkoord. A number that stays the same still gets a line when it was no lab value: now it is measured. */
export function applyLabTest(settings: Settings, lab: LabTest, today: string): AnchorPatch | undefined {
  if (labTestProblem(settings, lab, today)) return undefined;
  let patch: AnchorPatch | undefined;
  if (lab.lthr !== undefined && !stored(settings, lab, 'lthr')) patch = typeAnchor(settings, 'lthr', lab.lthr, today, 'labtest', lab.day, lab.method ?? 'other');
  if (lab.lt1Hr !== undefined && !stored(settings, lab, 'lt1Hr')) patch = typeAnchor({ ...settings, ...patch }, 'lt1Hr', lab.lt1Hr, today, 'labtest', lab.day) ?? patch;
  return patch;
}

/** The history keeps its lines; zone 2 follows the threshold again. */
export function removeFirstThreshold(settings: Settings, today: string): AnchorPatch | undefined {
  return settings.heartRate?.lt1Hr === undefined ? undefined : typeAnchor(settings, 'lt1Hr', undefined, today);
}

export interface CourseLine {
  value: number;
  /** "Labtest, modified Dmax". */
  origin: string;
  /** "12 januari", "gemeten op 12 januari" or "dag onbekend". */
  day: string;
}

/** Every threshold that held, newest first. */
export function thresholdCourse(settings: Settings): CourseLine[] {
  const text = thresholdText.course;
  const lines = anchorHistory(settings).filter((e) => e.field === 'lthr' || e.field === 'lt1Hr');
  // Clearing a number makes no line of its own, so its last line says that it no longer holds.
  const gone = (['lthr', 'lt1Hr'] as const).filter((f) => settings.heartRate?.[f] === undefined).map((f) => lines.findLast((e) => e.field === f));
  const same = (a: AnchorEntry | undefined, b: AnchorEntry) => a?.source === 'labtest' && !a.back && !b.back && a.source === b.source && a.value === b.value && a.method === b.method && a.measuredOn === b.measuredOn;
  return lines
    // Clearing a lab value and tapping back gives the same measurement a second line: one is enough to read.
    .filter((e, i) => !same(lines.slice(i + 1).find((n) => n.field === e.field), e))
    .map((e) => {
      const parts = [
        text.source[e.source],
        ...(e.field === 'lt1Hr' ? [text.first] : e.method ? [thresholdText.methods[e.method].short] : []),
        ...(e.back ? [text.back] : []),
        ...(gone.includes(e) ? [text.gone] : []),
      ];
      return { value: e.value, origin: parts.join(', '), day: e.baseline ? text.unknownDay : e.measuredOn ? text.measured(formatDateNL(e.measuredOn)) : formatDateNL(e.changedOn) };
    })
    .reverse();
}
