// ASCEND: pijn stuurt de planning bij, altijd als voorstel met Akkoord (I-243, regel PAIN-SPOT).
//
// Een open klacht (pijn, geen spierpijn of stijf) op Matig of Ernstig, uit Lichaam of uit een log
// (engine/painComplaint.ts), kijkt naar de trainingen van de komende 7 dagen die die plek belasten. Richtlijn G13
// (docs/onderzoek/Forge diepteonderzoek 2026-12-01.md) en het pijnmodel (engine/pain.ts):
// - 0 tot 2 (Licht): blijft, geen voorstel. Behalve op het bot of erger tijdens het doorgaan: dat is Ernstig.
// - 3 tot 5 (Matig): een lichtere variant. Een harde loop wordt een rustige duurloop, een lange loop of tocht korter.
// - Boven 5 (Ernstig): de eerste 2 dagen na de pijn niet lopen of springen op die plek (de stopregel die de reactie na
//   het afvinken al noemt, engine/coach.ts#painReaction): die trainingen vallen weg, rust. Een krachttraining voor
//   die plek valt de komende week weg. Wat daarna in de week staat wordt lichter, zoals bij Matig.
// Niets verandert stil: zonder Akkoord blijft alles staan. Een gelogde training verandert nooit (historie).
//
// Puur: geen React, geen opslag.

import type { InjuryNote } from '../models/injury';
import type { PlanChangeItem } from '../models/planChange';
import type { PlannedSession, SessionTemplate } from '../models/training';
import { addDays, daysBetween, formatWeekdayDateNL } from '../utils/dates';
import { joinNL } from '../utils/joinNL';
import { proposal, type Advice, type AdviceInputs } from './adviceShared';
import { mayPropose } from './dayRules';
import { painReports } from './pain';
import { complaintPart, painSeverity, sameSpot } from './painComplaint';
import { isOpenOn, isSoreness } from './injuryKind';
import { isLegSpot } from './legSpots';
import { isHardRun } from './scheduler';
import { templateSport } from './sports';
import { resolveEffectiveStressProfile } from './stressProfile';
import { plannedMinutesOf } from './substitutions';
import { hasRole, isTestOrRace } from './templateRoles';

export const PAIN_SPOT_RULE = 'PAIN-SPOT';
// Zo ver kijkt het voorstel vooruit.
const LOOK_AHEAD_DAYS = 6;
// Bij Ernstig zoveel dagen na de pijn niets op die plek (engine/coach.ts: "de komende 2 dagen").
const STOP_DAYS = 2;
// Zo lang telt een klacht als vers genoeg voor een voorstel; daarna blijft hij open, maar het voorstel komt niet meer.
const FRESH_DAYS = 14;
// Korter: zoveel van de lengte, nooit korter dan een rustige loop van 20 minuten.
const SHORTER_FACTOR = 0.6;
const SHORTER_MIN = 20;
const EASY_RUN_ID = 'tpl_easy_run';

const UPPER_PARTS = ['schouder', 'elleboog', 'pols', 'onderarm', 'nek', 'bovenrug', 'borst'];
const BACK_PARTS = ['onderrug', 'buik'];

type SpotKind = 'been' | 'boven' | 'rug';

export function spotKind(bodyPart: string): SpotKind | undefined {
  const name = bodyPart.toLowerCase();
  if (UPPER_PARTS.some((p) => name.includes(p))) return 'boven';
  if (BACK_PARTS.some((p) => name.includes(p))) return 'rug';
  if (isLegSpot(bodyPart)) return 'been';
  return undefined;
}

const loadOf = (l: string | undefined) => l === 'moderate' || l === 'heavy';

// Belast deze training die plek? Een rustige wandeling of herstel nooit; fietsen telt niet voor de benen (geen
// klappen, en de stopregel zegt al dat fietsen mag).
export function loadsSpot(t: SessionTemplate, kind: SpotKind): boolean {
  if (t.type === 'recovery') return false;
  const p = resolveEffectiveStressProfile(t);
  const sport = templateSport(t);
  if (kind === 'been') {
    if (t.type === 'strength') return loadOf(p.lowerBodyLoad);
    return sport === 'running' || sport === 'hiking' || t.type === 'hiking';
  }
  if (kind === 'boven') return t.type === 'strength' && (loadOf(p.upperBodyLoad) || (!p.upperBodyLoad && !loadOf(p.lowerBodyLoad)));
  // Onderrug: zware kracht en een tocht met rugzak.
  return (t.type === 'strength' && (p.lowerBodyLoad === 'heavy' || p.upperBodyLoad === 'heavy')) || t.type === 'hiking';
}

const round5 = (n: number) => Math.max(SHORTER_MIN, Math.round(n / 5) * 5);

const PAIN_PREFIX = 'pain:';
export const painProposalId = (note: Pick<InjuryNote, 'id' | 'severity'>) => `${PAIN_PREFIX}${note.id}:${note.severity}`;
// De klacht achter een PAIN-SPOT-voorstel (het id zonder voorvoegsel en ernst).
export const painNoteIdOf = (adviceId: string): string | undefined =>
  adviceId.startsWith(PAIN_PREFIX) ? adviceId.slice(PAIN_PREFIX.length, adviceId.lastIndexOf(':')) : undefined;

// Waar de pijn telt: het nieuwste log tot vandaag met pijn op die plek en die ernst. Een klacht die ernstiger werd
// houdt zijn oude datum (engine/painComplaint.ts), maar de pijn is van dat log. Zonder log: de datum van de klacht.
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

export function painSpotAdvice(inputs: AdviceInputs): Advice[] {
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
    // Ernstig eerst, dan de nieuwste.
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
    const why = `Je meldde pijn aan je ${where} (${bandText}). Bij 0 tot 2 train je gewoon door; bij 3 tot 5 helpt een lichtere variant, en boven 5 rust of iets anders voor die plek (het pijnmodel van Silbernagel, en G13 in het onderzoek naar Forge). Eerst een voorstel, pas na Akkoord verandert er iets. Doet het 's nachts pijn of wordt het erger, laat het dan onderzoeken.`;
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
      // Eén stem per log (engine/oneVoice.ts): pijn uit een log gaat voor wat een andere regel over dat log zegt.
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
  // Rust: binnen de stopdagen, of kracht voor die plek bij Ernstig ("de spier valt die dag weg").
  if (ctx.stop || (ctx.serious && t.type === 'strength')) {
    return {
      items: [{ plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: `Pijn aan je ${ctx.where}: ${t.name} vervalt, rust voor die plek.`, generatedBy }],
      line: `${t.name} (${day}) vervalt`,
    };
  }
  // Kracht bij Matig: de planning heeft geen lichtere krachtvariant per plek. Geen wijziging; de tip zegt het.
  if (t.type === 'strength') return undefined;
  // Een harde loop of test wordt een rustige duurloop op dezelfde dag.
  if ((isHardRun(t) || isTestOrRace(t)) && ctx.easy && ctx.easy.id !== t.id) {
    return {
      items: [
        { plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: `Pijn aan je ${ctx.where}: ${t.name} wordt een ${lower(ctx.easy.name)}.`, generatedBy },
        { action: 'add', newSessionDraft: { templateId: ctx.easy.id, scheduledDate: s.scheduledDate, weekStartDate: s.weekStartDate }, replacesSessionId: s.id, reason: `Pijn aan je ${ctx.where}: een ${lower(ctx.easy.name)} in plaats van ${t.name}.`, generatedBy },
      ],
      line: `${t.name} (${day}) wordt een ${lower(ctx.easy.name)}`,
    };
  }
  // Anders korter, op dezelfde dag.
  const from = Math.round(plannedMinutesOf(s, t, ctx.program));
  const to = round5(from * SHORTER_FACTOR);
  if (!(to < from)) return undefined;
  return {
    items: [{ plannedSessionId: s.id, action: 'keep', fromDate: s.scheduledDate, toDate: s.scheduledDate, plannedMinutes: to, fromMinutes: from, toMinutes: to, reason: `Pijn aan je ${ctx.where}: ${t.name} korter, ${from} naar ${to} minuten.`, generatedBy }],
    line: `${t.name} (${day}) korter: ${to} in plaats van ${from} minuten`,
  };
}
