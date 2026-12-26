// One extra short session in Opbouw and Bergcapaciteit, earned by the weeks before it and only as a proposal. Volume
// grows with a session instead of longer runs: a run over 10% longer than the longest of the last 30 days raised the
// injury rate, growth of the week total did not (Frandsen et al. 2025). Novices did not clearly do worse up to about
// 30% more per two weeks (Nielsen et al. 2014).

import type { KeyFocus } from '../planning/keySession';
import { hasSignificantPain } from '../body/pain';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { PlanChangeProposal } from '../../models/planChange';
import type { IllnessEpisode } from '../../models/illness';
import type { Ambition } from '../goals/ambitionLevels';
import { addDays, isoWeekday, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import type { CapabilityDimension, Criticality, GapStatus } from '../../models/capability';
import type { GoalOverview } from '../goals/goalOverview';
import { PHASE_MOUNTAIN, PHASE_BUILD, waveWeek } from '../planning/programLayout';
import { plannedByIdOf } from './logDay';
import { buildWeekReview } from '../week/weekReview';
import { plannedRpeTop } from '../today/coach';
import { isLegHeavyTemplate, respectsHeavySpacing } from '../planning/scheduler';
import { templateSport } from './sports';
import { dayRules, mayPropose } from '../week/dayRules';
import { dayTakes } from '../week/openDays';
import type { LeavePeriod } from '../../models/leave';
import { idHasRole } from '../planning/templateRoles';
import { fullWithExtra } from '../week/fullWeek';
import { coachText } from '../../text/coach';
import { floorWeeks } from '../week/floorWeeks';

const LOOKBACK_WEEKS = 4;
const MIN_WEEKS = 2;
const MIN_DONE_SHARE = 0.8;
const MIN_KEY_SHARE = 0.75;
const SIGNAL_DAYS = 14;

export interface ExtraRunInputs {
  today: string;
  program: Program;
  // All of them, including what this sync is about to add.
  plannedSessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  planChangeLog: PlanChangeProposal[];
  illnessEpisodes?: IllnessEpisode[];
  ambition?: Ambition;
  // The date of the main goal: nothing on or after it.
  anchor?: string;
  raceDates?: string[];
  // 1 is Monday, 7 is Sunday.
  restDay?: number;
  // Holidays and treks: no extra training on those days.
  leave?: LeavePeriod[];
  // What the key session is. Without it: the long run or the mountain hike.
  keyFocus?: KeyFocus;
  // A planned session with a draft open in Forge is still going, not missed.
  openDraft?: string;
  newId?: () => string;
}

export interface ExtraRunVerdict {
  earned: boolean;
  reason: string;
}

// Whether the last weeks earn another run, with one sentence why (not).
export function extraRunEarned(inputs: Omit<ExtraRunInputs, 'newId' | 'anchor' | 'raceDates' | 'restDay'>, weekStart: string): ExtraRunVerdict {
  const { today, program, plannedSessions, logs, templates, planChangeLog, illnessEpisodes, ambition } = inputs;
  if (ambition === 'rustig') return { earned: false, reason: 'Je ambitie staat op Rustig.' };
  // Also closed during the build-up after an illness.
  if (!mayPropose(today, illnessEpisodes)) return { earned: false, reason: 'Je bent ziek gemeld of bouwt op na ziekte.' };

  const since = addDays(today, -SIGNAL_DAYS);
  const recent = logs.filter((l) => l.completedDate >= since && l.completedDate <= today);
  if (recent.some(hasSignificantPain)) return { earned: false, reason: 'Je gaf de afgelopen twee weken pijn aan na een training.' };
  const byId = new Map(templates.map((t) => [t.id, t]));
  const heavy = recent.filter((l) => {
    if (l.subjectiveFeel === 'worse') return true;
    const t = byId.get(l.templateId);
    const top = t && l.rpe !== undefined ? plannedRpeTop(t, l.completedDate, program) : undefined;
    return top !== undefined && l.rpe! >= top + 2;
  });
  if (heavy.length >= 2) return { earned: false, reason: 'Een paar trainingen voelden de afgelopen twee weken zwaarder dan gepland.' };

  // The finished weeks before the week being decided, never that week itself.
  const firstLooked = weekStart > mondayOfWeek(today) ? mondayOfWeek(today) : weekStart;
  // A week with only what matters most is no base to grow from, however well it went.
  const floors = floorWeeks(planChangeLog, plannedSessions);
  if (Array.from({ length: LOOKBACK_WEEKS }, (_, i) => addDays(firstLooked, -7 * (i + 1))).some((w) => floors.has(w))) return { earned: false, reason: coachText.floor.noExtraRun };
  let done = 0, planned = 0, keyDone = 0, keyPlanned = 0, weeks = 0;
  for (let i = 1; i <= LOOKBACK_WEEKS; i++) {
    // On purpose without leavePeriods: a week on holiday counts here as a week without training, so after a break the
    // gentler return comes first and no extra run. This count is never shown as a reproach.
    const review = buildWeekReview({ plannedById: plannedByIdOf(plannedSessions), weekStart: addDays(firstLooked, -7 * i), plannedSessions, logs, templates, program, planChangeLog, asOf: today, illnessEpisodes, openDraft: inputs.openDraft, keyFocus: inputs.keyFocus });
    // Counts what was planned in the week, as repeating the week does.
    if (!review || review.plannedWeek.planned === 0) continue;
    weeks++;
    done += review.plannedWeek.done; planned += review.plannedWeek.planned; keyDone += review.keyDone; keyPlanned += review.keyPlanned;
  }
  if (weeks < MIN_WEEKS) return { earned: false, reason: 'Na twee volle weken in je plan volgt de toets of er een loop bij kan.' };
  if (done / planned < MIN_DONE_SHARE) return { earned: false, reason: `De laatste weken deed je ${done} van de ${planned} trainingen. Bij 80% komt er een loop bij.` };
  if (keyPlanned > 0 && keyDone / keyPlanned < MIN_KEY_SHARE) return { earned: false, reason: 'De sleuteltraining viel de laatste weken een paar keer weg. Die gaat voor.' };
  return { earned: true, reason: `De laatste ${weeks} weken deed je ${done} van de ${planned} trainingen, zonder pijn.` };
}

function isRun(t: SessionTemplate | undefined): boolean {
  return !!t && t.type !== 'strength' && t.type !== 'recovery' && templateSport(t) === 'running';
}

function isHard(t: SessionTemplate | undefined): boolean {
  if (!t) return false;
  const intensity = t.baseStressProfile?.intensity;
  return isLegHeavyTemplate(t) || intensity === 'high' || intensity === 'moderate' && isRun(t);
}

// The best day in the week, or undefined when no day fits.
function extraRunDay(weekStart: string, weekSessions: PlannedSession[], byId: Map<string, SessionTemplate>, opts: { from: string; today: string; anchor?: string; restDay?: number; template?: SessionTemplate; leave?: LeavePeriod[] }): string | undefined {
  const active = weekSessions.filter((s) => s.status !== 'skipped');
  const on = (date: string) => active.filter((s) => s.scheduledDate === date).map((s) => byId.get(s.templateId));
  let best: { date: string; score: number } | undefined;
  // No holiday or trek day, nothing heavy on a light day around a trek, and nothing in a period without a gym.
  const rules = dayRules({ today: opts.today, leave: opts.leave });
  for (let d = 0; d < 7; d++) {
    const date = addDays(weekStart, d);
    if (date < opts.from || (opts.anchor && date >= opts.anchor)) continue;
    if (isoWeekday(date) === (opts.restDay ?? 1) || !dayTakes(date, opts.template)) continue;
    if (!rules.ok({ date, step: 'add', template: opts.template })) continue;
    const here = on(date);
    if (here.some((t) => !!t && (isRun(t) || t.type === 'hiking' || isLegHeavyTemplate(t)))) continue;
    // A hard extra never within 48 hours after heavy legs.
    if (opts.template && !respectsHeavySpacing(date, opts.template, active, byId)) continue;
    // Closer to a hard day costs more; the day before one costs most.
    let score = 0;
    if (on(addDays(date, 1)).some(isHard)) score += 2;
    if (on(addDays(date, -1)).some(isHard)) score += 1;
    if (!best || score < best.score) best = { date, score };
  }
  return best?.date;
}

const DIMENSION_LABEL: Record<CapabilityDimension, string> = {
  aerobic_engine: 'je conditie',
  sustainable_output: 'je tempo',
  endurance_duration: 'lang onderweg zijn',
  mechanical_tolerance: 'hoeveel je benen aankunnen',
  ascent_capacity: 'klimmen',
  descent_tolerance: 'dalen',
  load_carriage: 'een rugzak dragen',
  multi_day_durability: 'meerdere dagen achter elkaar',
  fatigue_resistance: 'volhouden als je moe bent',
  strength: 'kracht',
};

export interface FocusGap {
  dimension: CapabilityDimension;
  discipline?: string;
  goalName: string;
  score: number;
}

const SEVERITY: Partial<Record<GapStatus, number>> = { major_gap: 3, gap: 2, near: 1, unknown: 1 };
const CRITICALITY: Partial<Record<Criticality, number>> = { critical: 3, important: 2, supporting: 1 };

// Every open gap of every active goal, biggest first: how far off, how much the goal needs it and how much weight the
// goal has now. Strength is left out, because the strength program takes care of it.
export function rankFocusGaps(overviews: GoalOverview[]): FocusGap[] {
  const out: FocusGap[] = [];
  for (const o of overviews) {
    for (const g of o.gaps) {
      if (g.key.dimension === 'strength') continue;
      const score = (o.focus.normalizedPct / 100) * (SEVERITY[g.status] ?? 0) * (CRITICALITY[g.criticality] ?? 0);
      if (score > 0) out.push({ dimension: g.key.dimension, discipline: g.key.discipline, goalName: o.goal.name, score });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

export interface ExtraChoice {
  templateId: string;
  reason: string;
}

// In Opbouw a running gap gets a run and climbing the uphill walk. In Bergcapaciteit the weekend already has hills and
// a hike, so the extra is low-impact hiking work. With `mountain` false (a run goal) it is an easy run, never a
// backpack walk. With `raceAhead` the race of the week before has not been run yet, so the reason uses the future
// tense.
export function chooseExtraSession(ctx: { phaseId: string; wave: number; inRaceBlock: boolean; afterRace: boolean; raceAhead?: boolean; gaps: FocusGap[]; mountain?: boolean }): ExtraChoice {
  if (ctx.afterRace) return { templateId: 'tpl_recovery_run', reason: `${ctx.raceAhead ? 'Je wedstrijd is dan net achter de rug.' : 'Je wedstrijd is net achter de rug.'} Een heel rustige loop houdt het ritme erin. Sneller herstellen doe je er niet van, rust mag ook.` };
  if (ctx.inRaceBlock && ctx.phaseId === PHASE_BUILD) {
    return { templateId: 'tpl_strides_run', reason: 'Je wedstrijd komt eraan en de tempoloop staat er al. De extra loop blijft daarom rustig, met een paar versnellingen.' };
  }
  const top = ctx.gaps[0];
  const what = top ? `${DIMENSION_LABEL[top.dimension]} voor ${top.goalName}` : undefined;
  const lead = what ? `Je grootste tekort is nu ${what}. ` : '';
  const d = top?.dimension;
  if (ctx.phaseId === PHASE_BUILD) {
    if (d === 'sustainable_output') {
      return ctx.wave === 3
        ? { templateId: 'tpl_progression_run', reason: `${lead}Een loop met een steviger slot oefent tempo houden als je al even onderweg bent.` }
        : { templateId: 'tpl_fartlek', reason: `${lead}Korte stevige stukken in een rustige loop schuiven je tempo op, zonder zware training.` };
    }
    if (d === 'ascent_capacity' || d === 'descent_tolerance') {
      return { templateId: 'tpl_bergconditie', reason: `${lead}Bergop wandelen op een helling of trap bouwt dat op, zonder de klap van hardlopen.` };
    }
    // Feet, skin and shoulders adapt more slowly to a backpack than fitness does, so the pack starts light and in the
    // winter.
    if (d === 'load_carriage') {
      return { templateId: 'tpl_ruck_walk', reason: `${lead}Een rustige wandeling met een lichte rugzak, deze winter rond 5 tot 6 kilo, laat schouders, heupen en voeten wennen. Dat gaat het makkelijkst nu, ruim voor de zware weken.` };
    }
    return { templateId: 'tpl_strides_run', reason: `${lead}Een extra rustige loop maakt je week langer zonder dat één loop te veel groeit. Dat bouwt het veiligst op.` };
  }
  if (ctx.mountain === false) {
    return { templateId: 'tpl_strides_run', reason: 'Een extra rustige loop met een paar versnellingen maakt je week langer zonder dat één loop te veel groeit.' };
  }
  if (d === 'ascent_capacity' || d === 'descent_tolerance') {
    return { templateId: 'tpl_bergconditie', reason: `${lead}Bergop en bergaf wandelen op een helling of trap bouwt dat op, naast je bergtocht.` };
  }
  return { templateId: 'tpl_ruck_walk', reason: `${lead}Wandelen met een rugzak bouwt uren onderweg en draagkracht op, met weinig belasting voor je benen.` };
}

const EXTRA_PHASES = [PHASE_BUILD, PHASE_MOUNTAIN];

export interface ExtraAdviceInputs extends Omit<ExtraRunInputs, 'newId'> {
  gaps: FocusGap[];
  races?: { blockStart: string; raceDate: string }[];
  respondedIds: Set<string>;
  // Whether the plan has mountain hikes; false means no backpack walk as the extra.
  mountain?: boolean;
  // The first day something new may go on (engine/today/eveningBefore.ts). Absent: today.
  placeFrom?: string;
}

export interface ExtraProposal {
  // One id per week, so "Liever niet" holds for that week.
  id: string;
  weekStart: string;
  date: string;
  choice: ExtraChoice;
  earnedReason: string;
}

// This week, else next week. Never planned without your Akkoord.
export function proposeExtraSession(inputs: ExtraAdviceInputs): ExtraProposal | undefined {
  const { today, program, plannedSessions, templates, anchor, restDay, races = [], respondedIds, gaps } = inputs;
  const byId = new Map(templates.map((t) => [t.id, t]));
  for (const weekStart of [mondayOfWeek(today), addDays(mondayOfWeek(today), 7)]) {
    const id = `extra:${weekStart}`;
    if (respondedIds.has(id)) continue;
    const position = resolveProgramWeek(program, weekStart);
    if (!position || !EXTRA_PHASES.includes(position.phase.id)) continue;
    const wave = waveWeek(position);
    if (wave === 4) continue;
    const weekEnd = addDays(weekStart, 6);
    if (races.some((r) => r.raceDate >= weekStart && r.raceDate <= weekEnd)) continue;
    const week = plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd);
    // A quiet Saturday run of the race block replaces the Saturday session, so it is not the extra one.
    if (week.some((s) => idHasRole(s.templateId, 'extra', byId) && !s.blockQuiet)) continue;
    const verdict = extraRunEarned(inputs, weekStart);
    if (!verdict.earned) continue;
    const raceBefore = races.filter((r) => mondayOfWeek(r.raceDate) === addDays(weekStart, -7));
    const choice = chooseExtraSession({
      phaseId: position.phase.id,
      wave,
      inRaceBlock: races.some((r) => weekStart >= mondayOfWeek(r.blockStart) && weekStart < mondayOfWeek(r.raceDate)),
      afterRace: raceBefore.length > 0,
      // On race day it has not been run until there is a race log of that day.
      raceAhead: raceBefore.some((r) => r.raceDate > today || (r.raceDate === today && !inputs.logs.some((l) => l.completedDate === today && idHasRole(l.templateId, 'race', byId)))),
      gaps,
      mountain: inputs.mountain,
    });
    const template = byId.get(choice.templateId);
    if (!template) continue;
    const date = extraRunDay(weekStart, week, byId, { from: inputs.placeFrom ?? today, today, anchor, restDay, template, leave: inputs.leave });
    if (!date) continue;
    // No extra in a week that lost a training and whose rest is full, or would become full.
    if (fullWithExtra({ today, sessions: plannedSessions, logs: inputs.logs, templates, leave: inputs.leave, keyFocus: inputs.keyFocus, illnessEpisodes: inputs.illnessEpisodes, openDraft: inputs.openDraft, check: { restDay, program } }, { templateId: template.id, date })) continue;
    return { id, weekStart, date, choice, earnedReason: verdict.reason };
  }
  return undefined;
}
