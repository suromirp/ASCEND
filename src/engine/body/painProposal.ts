// An open pain complaint looks at the trainings of the coming 7 days that load that spot (rule PAIN-SPOT). It is
// always a proposal: without Akkoord everything stays, and a logged training never changes. Matig (3 to 5) gives a
// lighter variant. Ernstig (above 5, on the bone, or worse while going on) first takes away what loads the spot for 2
// days, and strength for that spot all week; the rest of the week gets lighter.

import type { InjuryNote } from '../../models/injury';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, formatWeekdayDateNL } from '../../utils/dates';
import { joinNL } from '../../utils/joinNL';
import { proposal, type Advice, type AdviceInputs } from '../today/adviceShared';
import { mayPropose } from '../week/dayRules';
import { painReports } from './pain';
import { complaintPart, painSeverity, sameSpot } from './painComplaint';
import { isOpenOn, isSoreness } from './injuryKind';
import { isLegSpot } from './legSpots';
import { isHardRun } from '../planning/scheduler';
import { templateSport } from '../history/sports';
import { resolveEffectiveStressProfile } from './stressProfile';
import { plannedMinutesOf } from '../planning/substitutions';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { PROPOSAL_LINE } from '../../data/proposalLine';

export const PAIN_SPOT_RULE = 'PAIN-SPOT';
// How far the proposal looks ahead.
const LOOK_AHEAD_DAYS = 6;
// With Ernstig this many days after the pain nothing on that spot, the same as coach.ts#painReaction says.
const STOP_DAYS = 2;
// After this the complaint stays open, but the proposal no longer comes.
const FRESH_DAYS = 14;
// This share of the length, but never shorter than an easy run of 20 minutes.
const SHORTER_FACTOR = 0.6;
const SHORTER_MIN = 20;
const EASY_RUN_ID = 'tpl_easy_run';

const UPPER_PARTS = ['schouder', 'elleboog', 'pols', 'onderarm', 'nek', 'bovenrug', 'borst'];
const BACK_PARTS = ['onderrug', 'buik'];

type SpotKind = 'been' | 'boven' | 'rug';

function spotKind(bodyPart: string): SpotKind | undefined {
  const name = bodyPart.toLowerCase();
  if (UPPER_PARTS.some((p) => name.includes(p))) return 'boven';
  if (BACK_PARTS.some((p) => name.includes(p))) return 'rug';
  if (isLegSpot(bodyPart)) return 'been';
  return undefined;
}

const loadOf = (l: string | undefined) => l === 'moderate' || l === 'heavy';

// An easy walk or recovery never loads a spot. Cycling does not count for the legs: it has no impact, and the stop
// rule allows it.
function loadsSpot(t: SessionTemplate, kind: SpotKind): boolean {
  if (t.type === 'recovery') return false;
  const p = resolveEffectiveStressProfile(t);
  const sport = templateSport(t);
  if (kind === 'been') {
    if (t.type === 'strength') return loadOf(p.lowerBodyLoad);
    return sport === 'running' || sport === 'hiking' || t.type === 'hiking';
  }
  if (kind === 'boven') return t.type === 'strength' && (loadOf(p.upperBodyLoad) || (!p.upperBodyLoad && !loadOf(p.lowerBodyLoad)));
  // Lower back: heavy strength and a trek with a pack.
  return (t.type === 'strength' && (p.lowerBodyLoad === 'heavy' || p.upperBodyLoad === 'heavy')) || t.type === 'hiking';
}

const round5 = (n: number) => Math.max(SHORTER_MIN, Math.round(n / 5) * 5);

const PAIN_PREFIX = 'pain:';
export const painProposalId = (note: Pick<InjuryNote, 'id' | 'severity'>) => `${PAIN_PREFIX}${note.id}:${note.severity}`;
/** The complaint behind a PAIN-SPOT proposal: the id without prefix and severity. */
export const painNoteIdOf = (adviceId: string): string | undefined =>
  adviceId.startsWith(PAIN_PREFIX) ? adviceId.slice(PAIN_PREFIX.length, adviceId.lastIndexOf(':')) : undefined;

// The newest log up to today with pain of that severity on that spot. A complaint that became more severe keeps its
// old date, but the pain is from that log. Without a log it is the date of the complaint.
export function painDateOf(note: InjuryNote, logs: AdviceInputs['logs'], asOf: string): string {
  let date = note.date;
  for (const l of logs) {
    if (l.completedDate <= date || l.completedDate > asOf) continue;
    const hit = painReports(l).some((p) => painSeverity(p) === note.severity && sameSpot(note, complaintPart(p.area), p.side));
    if (hit) date = l.completedDate;
  }
  return date;
}

const lower = (s: string) => s.toLowerCase();

export function painSpotAdvice(inputs: Pick<AdviceInputs, 'asOf' | 'illnessEpisodes' | 'templates' | 'logs' | 'injuries' | 'respondedIds' | 'plannedSessions' | 'program'>): Advice[] {
  if (!mayPropose(inputs.asOf, inputs.illnessEpisodes)) return [];
  const byId = new Map(inputs.templates.map((t) => [t.id, t]));
  const logged = new Set(inputs.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const easy = byId.get(EASY_RUN_ID);
  const used = new Set<string>();
  const advice: Advice[] = [];
  const painDate = new Map(inputs.injuries.map((n) => [n.id, painDateOf(n, inputs.logs, inputs.asOf)]));
  const dateOf = (n: InjuryNote) => painDate.get(n.id) ?? n.date;
  const notes = inputs.injuries
    .filter((n) => isOpenOn(n, inputs.asOf) && !isSoreness(n) && n.severity !== 'licht' && daysBetween(dateOf(n), inputs.asOf) <= FRESH_DAYS && n.date <= inputs.asOf)
    // Ernstig first, then the newest.
    .sort((a, b) => Number(b.severity === 'ernstig') - Number(a.severity === 'ernstig') || dateOf(b).localeCompare(dateOf(a)) || a.id.localeCompare(b.id));
  for (const note of notes) {
    const id = painProposalId(note);
    if (inputs.respondedIds.has(id)) continue;
    const kind = spotKind(note.bodyPart);
    if (!kind) continue;
    const serious = note.severity === 'ernstig';
    const until = addDays(inputs.asOf, LOOK_AHEAD_DAYS);
    const stopUntil = addDays(dateOf(note), STOP_DAYS);
    const sessions = inputs.plannedSessions
      .filter((s) => s.status !== 'skipped' && !logged.has(s.id) && !used.has(s.id) && s.scheduledDate >= inputs.asOf && s.scheduledDate <= until)
      .filter((s) => { const t = byId.get(s.templateId); return !!t && !isRace(t) && loadsSpot(t, kind); })
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
    const items: PlanChangeItem[] = [];
    const lines: string[] = [];
    const where = lower(note.bodyPart);
    for (const s of sessions) {
      const t = byId.get(s.templateId)!;
      const change = changeFor(s, t, { serious, stop: serious && s.scheduledDate <= stopUntil, easy, program: inputs.program, where });
      if (!change) continue;
      items.push(...change.items);
      lines.push(change.line);
      used.add(s.id);
    }
    if (items.length === 0) continue;
    const bandText = serious ? 'boven 5 van 10, erger tijdens het doorgaan of op het bot' : '3 tot 5 van 10';
    const why = `Je meldde pijn aan je ${where} (${bandText}). Bij 0 tot 2 train je gewoon door; bij 3 tot 5 helpt een lichtere variant, en boven 5 rust of iets anders voor die plek (het pijnmodel van Silbernagel, en G13 in het onderzoek naar Forge). ${PROPOSAL_LINE} Doet het 's nachts pijn of wordt het erger, laat het dan onderzoeken.`;
    const effect = `${joinNL(lines)}.`;
    advice.push({
      id,
      trigger: 'injury_active',
      ruleId: PAIN_SPOT_RULE,
      title: serious ? `Pijn aan je ${where}: rust voor die plek` : `Pijn aan je ${where}: lichter`,
      lead: serious ? `Pijn aan je ${where} van meer dan 5. De komende ${STOP_DAYS} dagen niets op die plek.` : `Pijn aan je ${where}. Een paar trainingen lichter.`,
      effect: effect.charAt(0).toUpperCase() + effect.slice(1),
      why,
      tip: kind === 'been' ? 'Fietsen, zwemmen en bovenlichaam mogen, zolang het geen pijn doet.' : kind === 'boven' ? 'Lopen en benen mogen, zolang het geen pijn doet.' : 'Rustig wandelen mag, zolang het geen pijn doet.',
      priority: serious ? 7 : 5,
      // One voice per log (oneVoice.ts): pain from a log goes before what another rule says about that log.
      ...(note.fromLogId ? { relatedLogId: note.fromLogId } : {}),
      proposal: { ...proposal(`Pijn aan je ${where}`, items, serious ? 'Rust voor die plek, daarna lichter.' : 'Lichter tot de pijn weg is.', why), trigger: 'injury_added' },
    });
  }
  return advice;
}

const isRace = (t: SessionTemplate) => hasRole(t, 'race');

interface ChangeCtx {
  serious: boolean;
  stop: boolean;
  easy: SessionTemplate | undefined;
  program: AdviceInputs['program'];
  where: string;
}

function changeFor(s: PlannedSession, t: SessionTemplate, ctx: ChangeCtx): { items: PlanChangeItem[]; line: string } | undefined {
  const day = formatWeekdayDateNL(s.scheduledDate);
  const generatedBy = ['engine/painProposal.ts', PAIN_SPOT_RULE];
  // Rest: within the stop days, or strength for that spot with Ernstig.
  if (ctx.stop || (ctx.serious && t.type === 'strength')) {
    return {
      items: [{ plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: `Pijn aan je ${ctx.where}: ${t.name} vervalt, rust voor die plek.`, generatedBy }],
      line: `${t.name} (${day}) vervalt`,
    };
  }
  // Strength with Matig: the planning has no lighter strength variant per spot, so nothing changes.
  if (t.type === 'strength') return undefined;
  // A hard run or test becomes an easy run on the same day.
  if ((isHardRun(t) || isTestOrRace(t)) && ctx.easy && ctx.easy.id !== t.id) {
    return {
      items: [
        { plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: `Pijn aan je ${ctx.where}: ${t.name} wordt een ${lower(ctx.easy.name)}.`, generatedBy },
        { action: 'add', newSessionDraft: { templateId: ctx.easy.id, scheduledDate: s.scheduledDate, weekStartDate: s.weekStartDate }, replacesSessionId: s.id, reason: `Pijn aan je ${ctx.where}: een ${lower(ctx.easy.name)} in plaats van ${t.name}.`, generatedBy },
      ],
      line: `${t.name} (${day}) wordt een ${lower(ctx.easy.name)}`,
    };
  }
  // Otherwise shorter, on the same day.
  const from = Math.round(plannedMinutesOf(s, t, ctx.program));
  const to = round5(from * SHORTER_FACTOR);
  if (!(to < from)) return undefined;
  return {
    items: [{ plannedSessionId: s.id, action: 'keep', fromDate: s.scheduledDate, toDate: s.scheduledDate, plannedMinutes: to, fromMinutes: from, toMinutes: to, reason: `Pijn aan je ${ctx.where}: ${t.name} korter, ${from} naar ${to} minuten.`, generatedBy }],
    line: `${t.name} (${day}) korter: ${to} in plaats van ${from} minuten`,
  };
}
