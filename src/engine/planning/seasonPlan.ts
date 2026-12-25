// Only describes the planning that is there; nothing here plans anything.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { addDays, formatDayMonthNL, mondayOfWeek, resolveProgramWeek, weekdayLongNL } from '../../utils/dates';
import { PHASE_TAPER, waveWeek } from './programLayout';
import { progressionTarget } from './programProgression';
import { lengthKnown } from './passedLengths';
import { resolveEffectiveFullDuration } from './substitutions';
import { hasRole } from './templateRoles';
import { countsAsTraining, weekExecutionShift } from '../week/weekLogs';
import { isBuildUpWeek } from '../week/weekLoadChange';
import { plannedByIdOf } from '../history/logDay';
import { mergeSameName } from './phaseNames';
import { phasesText } from '../../text/phases';
import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';

interface SeasonWeekItem {
  label: string;
  kind: 'race' | 'test' | 'long' | 'quality' | 'extra';
}

export interface SeasonWeek {
  weekStart: string;
  // In the program.
  number: number;
  weekInPhase: number;
  waveLabel: string;
  totalMinutes: number;
  items: SeasonWeekItem[];
  current: boolean;
  past: boolean;
  // Past weeks only.
  done?: { done: number; planned: number };
}

export interface SeasonPhase {
  id: string;
  name: string;
  description: string;
  from: string;
  until: string;
  changes: string[];
  weeks: SeasonWeek[];
  current: boolean;
}

const WAVE_LABEL: Record<number, string> = { 1: 'Wennen', 2: 'Opbouwweek', 3: 'Zwaarste week', 4: 'Rustweek' };
const HARD_DAY = ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals', 'tpl_hike_day_one'];
const QUALITY = ['tpl_tempo_run', 'tpl_intervals', 'tpl_hills_descent'];

function range(values: number[], unit: string): string | undefined {
  if (values.length === 0) return undefined;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return lo === hi ? `${lo} ${unit}` : `${lo} tot ${hi} ${unit}`;
}

export function buildSeasonPlan(program: Program, plannedSessions: PlannedSession[], logs: SessionLog[], templates: SessionTemplate[], today: string, leftOut?: (id: string) => boolean, blockStarts: readonly string[] = []): SeasonPhase[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const thisMonday = mondayOfWeek(today);
  const start = mondayOfWeek(program.startDate);
  const minutesOf = (s: PlannedSession, t: SessionTemplate) => Math.round(s.plannedMinutes ?? resolveEffectiveFullDuration(t, s.scheduledDate, program));

  // A done training counts on the day it was done, also in the count per week, so what was done in another week
  // moves there.
  const plannedById = plannedByIdOf(plannedSessions);
  const counts = (s: PlannedSession) => { const t = byId.get(s.templateId); return !!t && countsAsTraining(s, t, leftOut); };
  const shiftDelta = (weekStart: string) => { const x = weekExecutionShift(plannedSessions, logs, weekStart, counts, plannedById); return x.in.length - x.out.length; };

  let weekNumber = 0;
  // Neighbouring phases with the same shown name (phaseNames.ts) are one card, with one line per kind of training.
  const groups = mergeSameName(program.phases.map((p) => ({ name: p.name, parts: [p] })), (a, b) => ({ name: a.name, parts: [...a.parts, ...b.parts] }));
  return groups.map(({ parts }) => {
    const phase = parts[0];
    const from = addDays(start, weekNumber * 7);
    const weeks: SeasonWeek[] = [];
    // In minutes, and without the rest week.
    const minutes = new Map<string, number[]>();
    const hikeSteps: { d: number[]; kg: number[] } = { d: [], kg: [] };
    const hardNames = new Set<string>();
    const hardDays = new Set<string>();
    const hikeDays = new Set<string>();
    const tests: string[] = [];
    const races: string[] = [];
    const phaseIds = parts.flatMap((p) => Array.from({ length: p.weekCount }, () => p.id));

    for (let w = 0; w < phaseIds.length; w++) {
      weekNumber++;
      const weekStart = addDays(start, (weekNumber - 1) * 7);
      const position = resolveProgramWeek(program, weekStart);
      const wave = position ? waveWeek(position) : 1;
      const restWeek = phaseIds[w] !== PHASE_TAPER && wave === 4;
      const sessions = plannedSessions
        .filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= addDays(weekStart, 6))
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
      const items: SeasonWeekItem[] = [];
      let total = 0;
      let counted = 0;
      let done = 0;

      for (const s of sessions) {
        const t = byId.get(s.templateId);
        if (!t || !countsAsTraining(s, t, leftOut)) continue;
        const min = minutesOf(s, t);
        const known = lengthKnown(s);
        const length = known ? ` ${min} min` : '';
        const skipped = s.status === 'skipped';
        counted++;
        if (logged.has(s.id)) done++;
        // A skipped session counts as planned and not done, as in Week, but no longer in the time or the list.
        if (skipped) continue;
        total += min;
        // Without a rest week or a fixed length, which would distort the range.
        if (!restWeek && known && s.plannedMinutes === undefined) minutes.set(t.id, [...(minutes.get(t.id) ?? []), min]);
        // What was missed in the past is no longer shown as coming.
        if (s.scheduledDate < today && !logged.has(s.id)) continue;

        if (hasRole(t, 'race')) {
          items.push({ label: `${t.name} op ${formatDayMonthNL(s.scheduledDate)}`, kind: 'race' });
          races.push(formatDayMonthNL(s.scheduledDate));
        } else if (hasRole(t, 'test')) {
          items.push({ label: `Testloop 5 km, ${formatDayMonthNL(s.scheduledDate)}`, kind: 'test' });
          tests.push(formatDayMonthNL(s.scheduledDate));
        } else if (hasRole(t, 'long')) {
          const step = progressionTarget(t, program, s.scheduledDate)?.step;
          const extra = t.id === 'tpl_mountain_hike' && step ? `, ${step.elevationGainM ?? 0} m omhoog, ${step.backpackKg ?? 0} kg` : '';
          if (t.id === 'tpl_mountain_hike' && step) {
            if (step.elevationGainM && !restWeek) hikeSteps.d.push(step.elevationGainM);
            if (step.backpackKg && !restWeek) hikeSteps.kg.push(step.backpackKg);
          }
          items.push({ label: `${t.name}${length}${extra}`, kind: 'long' });
        } else if (QUALITY.includes(t.id) || t.id === 'tpl_hike_day_one') {
          items.push({ label: `${t.name}${length}`, kind: 'quality' });
        } else if (hasRole(t, 'extra')) {
          items.push({ label: `Extra: ${t.name}`, kind: 'extra' });
        }
        const weekday = weekdayLongNL(s.scheduledDate);
        if (t.id === 'tpl_mountain_hike') hikeDays.add(weekday);
        if (HARD_DAY.includes(t.id)) {
          hardNames.add(t.name);
          hardDays.add(weekday);
        }
      }

      // Once per week, and only for a week that has passed.
      const delta = weekStart < thisMonday ? shiftDelta(weekStart) : 0;
      const shiftedDone = weekStart < thisMonday && counted + delta > 0 ? { done: done + delta, planned: counted + delta } : undefined;
      weeks.push({
        weekStart,
        number: weekNumber,
        weekInPhase: w + 1,
        waveLabel: phaseIds[w] === PHASE_TAPER ? 'Afbouwen' : isBuildUpWeek(position, weekStart) ? inDutch(() => ladderText.buildUpWeek) : WAVE_LABEL[wave],
        totalMinutes: total,
        items: [...items.filter((i) => i.kind === 'race' || i.kind === 'test'), ...items.filter((i) => i.kind !== 'race' && i.kind !== 'test')],
        current: weekStart === thisMonday,
        past: weekStart < thisMonday,
        done: shiftedDone,
      });
    }

    const changes: string[] = [];
    const name = (id: string) => byId.get(id)?.name ?? id;
    const longRun = range(minutes.get('tpl_long_run') ?? [], 'min');
    if (longRun) changes.push(`${name('tpl_long_run')}: ${longRun}`);
    const hike = range(minutes.get('tpl_mountain_hike') ?? [], 'min');
    if (hike) {
      const parts = [range(hikeSteps.d, 'm omhoog'), range(hikeSteps.kg, 'kg rugzak')].filter(Boolean);
      changes.push(`${name('tpl_mountain_hike')}${hikeDays.size === 1 ? ` op ${[...hikeDays][0]}` : ''}: ${hike}${parts.length ? `, ${parts.join(', ')}` : ''}`);
    }
    const easy = range(minutes.get('tpl_easy_run') ?? [], 'min');
    if (easy) changes.push(`${name('tpl_easy_run')}: ${easy}`);
    if (hardNames.size > 0) changes.push(phasesText.hard(hardDays.size === 1 ? [...hardDays][0] : undefined, [...hardNames].join(' · ').toLowerCase()));
    const until = addDays(from, phaseIds.length * 7 - 1);
    for (const b of blockStarts.filter((d) => d >= from && d <= until)) changes.push(`Wedstrijdblok vanaf ${formatDayMonthNL(b)}: tempoloop en intervallen (met drie loopjes per week één van de twee)`);
    if (tests.length) changes.push(`Testloop 5 km: ${tests.join(' en ')}`);
    if (races.length) changes.push(`Wedstrijd: ${races.join(', ')}`);

    return {
      id: phase.id,
      name: phase.name,
      description: phase.description ?? '',
      from,
      until,
      changes,
      weeks,
      current: thisMonday >= from && thisMonday <= until,
    };
  });
}
