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
import { addDays, formatWeekdayDayMonthNL, mondayOfWeek } from '../utils/dates';

// Minstens twee weken tussen vandaag en het blok, anders valt er niets te doen.
const MIN_DAYS_BEFORE_BLOCK = 14;
export const RACE_LEAD_IN_RULE = 'RACE-LEAD-IN';
export const RACE_LEAD_IN_TITLE = 'Aanloop naar je wedstrijd';
export const raceLeadInOfferId = (goalId: string, raceDate: string): string => `aanloop:${goalId}:${raceDate}`;

export const RACE_LEAD_IN_EXPLANATION =
  'In de weken voor je wedstrijdblok wisselt je stevige training tussen drempel en heuvels. Eerst een voorstel, pas na Akkoord verandert er iets. Wat je al deed en wat je zelf vastzette blijft staan.';

const TEMPO = 'tpl_tempo_run';
const HILLS = ['tpl_hill_intervals', 'tpl_hills_descent'];
const RUN_SLOT = ['tpl_easy_run', TEMPO];

interface Outcome { tempo: string[]; hills: number; light: number; blocked: string[] }

// Wat de ronde met dit register in de weken voor het blok echt van het plan maakt.
function simulate(entry: RaceLeadIn, block: RaceBlock, blocks: readonly RaceBlock[], planned: readonly PlannedSession[], templates: readonly SessionTemplate[], today: string): Outcome {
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
    const inWindow = (s: PlannedSession) => s.status === 'planned' && s.scheduledDate >= today && leadInKindOn(s.scheduledDate, blocks, entry) !== undefined;
    const tempo = current.filter((s) => inWindow(s) && s.templateId === TEMPO && was.get(s.id)?.templateId !== TEMPO).map((s) => s.scheduledDate).sort();
    const weeks = new Map<string, PlannedSession[]>();
    for (const s of current.filter(inWindow)) weeks.set(mondayOfWeek(s.scheduledDate), [...(weeks.get(mondayOfWeek(s.scheduledDate)) ?? []), s]);
    let hills = 0;
    let light = 0;
    const blocked: string[] = [];
    for (const [monday, rows] of weeks) {
      const kind = leadInKindOn(monday, blocks, entry);
      if (kind === 'heuvels' && rows.some((s) => HILLS.includes(s.templateId))) hills++;
      if (kind === 'licht' && rows.some((s) => s.templateId === 'tpl_strides_run')) light++;
      if (kind === 'drempel' && !rows.some((s) => s.templateId === TEMPO)) {
        const held = rows.find((s) => !!s.lock && RUN_SLOT.includes(s.templateId));
        if (held) blocked.push(held.scheduledDate);
      }
    }
    void block;
    return { tempo, hills, light, blocked };
  } finally {
    setRaceLeadIn(saved);
  }
}

const dayOf = (iso: string) => formatWeekdayDayMonthNL(iso);

// De regels van het voorstel, uit wat de ronde echt doet. Zonder één drempelloop is er geen voorstel.
export function raceLeadInLines(block: Pick<RaceBlock, 'blockStart'>, o: Outcome): string[] {
  const parts: string[] = [];
  parts.push(o.tempo.length === 1 ? `één drempelloop (${dayOf(o.tempo[0])})` : `${o.tempo.length} drempelloopjes, de eerste ${dayOf(o.tempo[0])}`);
  if (o.hills > 0) parts.push(o.hills === 1 ? 'één week heuvels' : `${o.hills} weken heuvels`);
  if (o.light > 0) parts.push(o.light === 1 ? 'een lichte week' : `${o.light} lichte weken`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}` : parts[0];
  return [
    `Tot je wedstrijdblok op ${dayOf(block.blockStart)}: ${list}.`,
    ...(o.blocked.length > 0 ? [`Staat vast, daarom later: je eigen training op ${o.blocked.map(dayOf).join(' en ')}.`] : []),
    'Je rustige en je lange loop blijven. Eén stevige training per week. Je doel en je doeltijd blijven zoals ze zijn.',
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
  const outcome = simulate(entry, block, input.blocks, input.planned, input.templates, input.today);
  if (outcome.tempo.length === 0) return [];
  const lines = raceLeadInLines(block, outcome);
  return [{
    id,
    trigger: 'plan_update',
    ruleId: RACE_LEAD_IN_RULE,
    title: RACE_LEAD_IN_TITLE,
    brief: lines[0],
    effect: `${lines.join(' ')} Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.`,
    why: 'Wie naar een wedstrijd traint, heeft meer aan stevig werk in de weken ervoor dan aan alleen rustige kilometers. Eén stevige training per week, nooit twee, en de lichte week houdt de benen fris. De tempo\'s komen uit je testloop. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    priority: 2,
    raceLeadIn: entry,
    raceLeadInLines: lines,
  }];
}
