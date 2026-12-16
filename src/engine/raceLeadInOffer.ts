// ASCEND: het voorstel voor de aanloop naar het wedstrijdblok (I-450 stap 3, engine/raceLeadIn.ts). De tekst belooft
// niet wat het plan niet kan: de weken en datums komen uit dezelfde berekening als de ronde (applyRaceBlocks met het
// register erop), dus "twee weken drempel" staat er alleen als ze er echt komen. Een training die jij vastzette en
// die een drempelweek blokkeert krijgt één regel: Staat vast, daarom later.
//
// Puur: geen React, geen IndexedDB.

import type { Advice } from './adviceShared';
import { applyRaceBlocks, type RaceBlock } from './raceBlock';
import { RACE_LEAD_IN_MIN_RUNS, currentRaceLeadIn, isRunTemplate, leadInKindOn, setRaceLeadIn, type RaceLeadIn, type RaceLeadInMode } from './raceLeadIn';
import type { PlannedSession, SessionTemplate } from '../models/training';
import type { PlanChangeItem } from '../models/planChange';
import { addDays, formatWeekdayDayMonthNL, mondayOfWeek } from '../utils/dates';

// Minstens twee weken tussen vandaag en het blok, anders valt er niets te doen.
const MIN_DAYS_BEFORE_BLOCK = 14;
export const RACE_LEAD_IN_RULE = 'RACE-LEAD-IN';
export const RACE_LEAD_IN_TITLE = 'Aanloop naar je wedstrijd';
export const raceLeadInOfferId = (goalId: string, raceDate: string): string => `aanloop:${goalId}:${raceDate}`;

export const RACE_LEAD_IN_EXPLANATION =
  'In de weken voor je wedstrijdblok wisselt je stevige training tussen drempel en heuvels. Eerst een voorstel, pas na Akkoord verandert er iets. Wat je al deed en wat je zelf vastzette blijft staan.';

const TEMPO = 'tpl_tempo_run';
const RUN_SLOT = ['tpl_easy_run', TEMPO];

// Wat de ronde met dit register in de weken voor het blok van het plan maakt: de rijen die van soort veranderen, geteld
// per soort, en of een training van jou een drempelweek blokkeert. Dezelfde berekening als het voorbeeld, voor de kaart.
interface Placed { tempo: number; strides: number; hills: number; held: boolean }
function placesFor(entry: RaceLeadIn, blocks: readonly RaceBlock[], planned: readonly PlannedSession[], templates: readonly SessionTemplate[], today: string): Placed {
  const saved = currentRaceLeadIn();
  setRaceLeadIn(entry);
  try {
    let n = 0;
    let current = [...planned];
    for (let round = 0; round < 4; round++) {
      const open = current.filter((s) => s.scheduledDate >= today && s.status === 'planned');
      const c = applyRaceBlocks(open, [...blocks], [...templates], () => `sim${++n}`, null, current);
      if (c.update.length + c.add.length + c.remove.length === 0) break;
      const upd = new Map(c.update.map((u) => [u.id, u]));
      const gone = new Set(c.remove.map((r) => r.id));
      current = [...current.filter((s) => !gone.has(s.id)).map((s) => upd.get(s.id) ?? s), ...c.add];
    }
    const was = new Map(planned.map((s) => [s.id, s]));
    const changed = current.filter((s) => s.status === 'planned' && s.scheduledDate >= today && leadInKindOn(s.scheduledDate, blocks, entry) !== undefined && was.get(s.id) && was.get(s.id)!.templateId !== s.templateId);
    const count = (ids: string[]) => changed.filter((s) => ids.includes(s.templateId)).length;
    const held = current.some((s) => s.status === 'planned' && !!s.lock && RUN_SLOT.includes(s.templateId) && leadInKindOn(s.scheduledDate, blocks, entry) === 'drempel'
      && !current.some((x) => x.templateId === TEMPO && x.status === 'planned' && mondayOfWeek(x.scheduledDate) === mondayOfWeek(s.scheduledDate)));
    return { tempo: count([TEMPO]), strides: count(['tpl_strides_run']), hills: count(['tpl_hill_intervals', 'tpl_hills_descent']), held };
  } finally {
    setRaceLeadIn(saved);
  }
}

// De kaarttekst: alleen soorten die echt veranderen, met het aantal uit de berekening.
export function raceLeadInCardText(blockStart: string, p: Placed): string {
  const parts: string[] = [];
  if (p.tempo > 0) parts.push(p.tempo === 1 ? 'één drempelloop' : `${p.tempo} drempelloopjes`);
  if (p.hills > 0) parts.push(p.hills === 1 ? 'één keer heuvelintervallen' : `${p.hills} keer heuvelintervallen`);
  if (p.strides > 0) parts.push(p.strides === 1 ? 'één duurloop met versnellingen' : `${p.strides} duurlopen met versnellingen`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}` : parts[0];
  return `Tot je wedstrijdblok op ${formatWeekdayDayMonthNL(blockStart)}: ${list}.${p.held ? ' Staat vast, daarom later: een loop van jou blokkeert een drempelweek.' : ''}`;
}

const dayOf = (iso: string) => formatWeekdayDayMonthNL(iso);
const MAX_LINES = 4;

// Wat het voorstel echt verandert, in gewone woorden, uit hetzelfde verschil als de wijzigingenlijst die Akkoord schrijft
// (`items` met de rijen van vóór en na de gesettelde ronde). Elke gewijzigde rij komt erin voor: een training die een
// andere soort of dag krijgt, een rij die erbij komt en een rij die vervalt. Hoogstens een paar regels, de rest achter
// "En nog N". Een vastgezette training die een drempelweek blokkeert krijgt: Staat vast, daarom later.
export function raceLeadInChangeLines(ctx: { entry: RaceLeadIn; blockStart: string }, items: readonly PlanChangeItem[], before: readonly PlannedSession[], after: readonly PlannedSession[], templates: readonly SessionTemplate[]): string[] {
  const name = (id: string) => templates.find((t) => t.id === id)?.name ?? 'Training';
  const was = new Map(before.map((s) => [s.id, s]));
  const now = new Map(after.map((s) => [s.id, s]));
  type Row = { name: string; date: string; how: '' | ' erbij' | ' vervalt' };
  const rows: Row[] = [];
  const seen = new Set<string>();
  for (const i of items) {
    if (i.action === 'keep') continue;
    if (i.action === 'add') {
      const row = i.plannedSessionId ? now.get(i.plannedSessionId) : undefined;
      const templateId = row?.templateId ?? i.newSessionDraft?.templateId ?? i.templateId;
      const date = row?.scheduledDate ?? i.newSessionDraft?.scheduledDate ?? i.toDate;
      if (templateId && date) rows.push({ name: name(templateId), date, how: ' erbij' });
      continue;
    }
    const id = i.plannedSessionId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const row = now.get(id);
    if (i.action === 'remove' || !row || row.status === 'skipped') {
      const old = was.get(id);
      if (old) rows.push({ name: name(old.templateId), date: old.scheduledDate, how: ' vervalt' });
      continue;
    }
    rows.push({ name: name(row.templateId), date: row.scheduledDate, how: '' });
  }
  const groups = new Map<string, string[]>();
  for (const r of rows.sort((a, b) => a.date.localeCompare(b.date))) groups.set(`${r.name}|${r.how}`, [...(groups.get(`${r.name}|${r.how}`) ?? []), r.date]);
  const sentences = [...groups].map(([key, dates]) => {
    const [n, how] = key.split('|');
    const days = dates.map(dayOf);
    return { text: `${n} ${days.length > 1 ? `${days.slice(0, -1).join(', ')} en ${days[days.length - 1]}` : days[0]}${how}`, count: dates.length };
  });
  const held = new Set<string>();
  for (const s of after) {
    const kind = s.status === 'planned' && !!s.lock && RUN_SLOT.includes(s.templateId) ? leadInKindOn(s.scheduledDate, [{ goalId: ctx.entry.goalId, raceDate: ctx.entry.raceDate, blockStart: ctx.blockStart }], ctx.entry) : undefined;
    if (kind === 'drempel' && !after.some((x) => x.templateId === TEMPO && mondayOfWeek(x.scheduledDate) === mondayOfWeek(s.scheduledDate) && x.status === 'planned')) held.add(s.scheduledDate);
  }
  const lines = sentences.length <= MAX_LINES ? sentences.map((x) => x.text) : [...sentences.slice(0, MAX_LINES - 1).map((x) => x.text), `En nog ${sentences.slice(MAX_LINES - 1).reduce((n, x) => n + x.count, 0)}`];
  return [
    ...lines.map((l) => (l.startsWith('En nog') ? `${l} wijzigingen.` : `${l}.`)),
    ...(held.size > 0 ? [`Staat vast, daarom later: je eigen training op ${[...held].sort().map(dayOf).join(' en ')}.`] : []),
  ];
}

// Het voorstel op Vandaag. `blocks` zijn de wedstrijdblokken van de planning (raceBlocks), `anchor` de dag van het doel
// dat het plan stuurt: is dat een tocht, dan is de aanloop van de tocht en komt dit niet. `responded`: de ids met een
// antwoord (Liever niet); dan komt het niet terug.
export function raceLeadInAdvice(input: {
  blocks: readonly RaceBlock[];
  anchor?: string;
  today: string;
  mode: RaceLeadInMode;
  register: RaceLeadIn | undefined;
  planned: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  responded?: (id: string) => boolean;
}): Advice[] {
  if (input.mode === 'plan' || input.anchor) return [];
  const block = input.blocks
    .filter((b) => b.priority !== 'verkenning' && b.targetMinutes !== undefined && b.blockStart >= addDays(input.today, MIN_DAYS_BEFORE_BLOCK))
    .sort((a, b) => a.raceDate.localeCompare(b.raceDate))[0];
  if (!block) return [];
  if (input.register && input.register.goalId === block.goalId && input.register.raceDate === block.raceDate) return [];
  const id = raceLeadInOfferId(block.goalId, block.raceDate);
  if (input.responded?.(id)) return [];
  // Drie loopjes of meer in een week van de aanloop.
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const monday = mondayOfWeek(input.today);
  const runsIn = (week: string) => input.planned.filter((s) => s.status !== 'skipped' && mondayOfWeek(s.scheduledDate) === week && isRunTemplate(byId.get(s.templateId))).length;
  const next = addDays(monday, 7);
  const week = next < block.blockStart && runsIn(next) > 0 ? next : monday;
  if (runsIn(week) < RACE_LEAD_IN_MIN_RUNS) return [];
  const entry: RaceLeadIn = { goalId: block.goalId, raceDate: block.raceDate, from: monday, choice: 'drempel' };
  const placed = placesFor(entry, input.blocks, input.planned, input.templates, input.today);
  if (placed.tempo === 0) return [];
  const brief = raceLeadInCardText(block.blockStart, placed);
  return [{
    id,
    trigger: 'plan_update',
    ruleId: RACE_LEAD_IN_RULE,
    title: RACE_LEAD_IN_TITLE,
    brief,
    effect: `${brief} Eén stevige training per week, je rustige en je lange loop blijven. Wat er precies verandert zie je eerst in het voorstel. Je doel en je doeltijd blijven zoals ze zijn. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.`,
    why: 'Wie naar een wedstrijd traint, heeft meer aan stevig werk in de weken ervoor dan aan alleen rustige kilometers. Eén stevige training per week, nooit twee, en de lichte week houdt de benen fris. De tempo\'s komen uit je testloop. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    priority: 2,
    raceLeadIn: entry,
    raceLeadInBlockStart: block.blockStart,
  }];
}
