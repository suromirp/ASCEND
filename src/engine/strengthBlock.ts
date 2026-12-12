// ASCEND: het leesmodel van het Krachtblok (docs/beslissingen/2026-12-03-krachtblok-een-plek.md, stap 1 van de
// inventaris). Eén beeld uit de actieve strategie, de focus in forgePlan, slim of vast en het doel: dagen, trainingen,
// doel, focus, het einde van het blok en sinds wanneer het blok voorbij is. De rij op Ascend en het blad Krachtblok lezen
// dezelfde feitregel hieruit, zodat ze nooit uit elkaar lopen.
// Puur: geen React, geen opslag. Leest alleen; niets hier plant of schrijft. Een oude back-up zonder forgePlan,
// forgeMode of strengthAim geeft de adviezen (vast, hypertrofie, geen focus).

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { SessionTemplate } from '../models/training';
import { addDays, daysBetween } from '../utils/dates';
import { FOCUS_LABEL, FOCUS_ORDER, focusBlock, groupOfFocus, type FocusGroupId } from './focusAdvice';
import { capForTemplate, resolveTimeCap } from './forgeTimeCap';
import { activeStrengthStrategy } from './strengthProgram';
import { FOCUS_LEVEL_GROUPS, FORGE_MODE_ADVICE, STRENGTH_AIM_ADVICE, normalizeStrengthSettings, type FocusLevelGroup, type ForgeMode, type StrengthAim } from './strengthSettings';

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

// "21 november", met het jaar alleen als dat een ander jaar is dan dat van `today`.
export function dayMonth(iso: string, today: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${String(y) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

export interface StrengthBlockFocus {
  group?: FocusGroupId;
  // Het woord op het scherm: "rug", "rug en armen" (niveaus, de groepen op Meer), of "eigen spieren" bij een keuze
  // die geen groep is.
  label: string;
  week: number;
  weeks: number;
  // De eerste dag na de focus.
  endsOn: string;
}

export interface StrengthBlockView {
  hasBlock: boolean;
  strategyId?: string;
  perWeek: number;
  // De trainingen van het blok, in de volgorde van het blok; een training die er niet meer is valt weg.
  trainings: { id: string; name: string }[];
  aim: StrengthAim;
  mode: ForgeMode;
  focus?: StrengthBlockFocus;
  // De nadruk in woorden, "Meer: rug en armen. Onderhouden: borst." Alleen met niveaus en zolang de nadruk loopt;
  // Normaal staat er niet bij. Het blad toont hem, het kiezen gaat via de Krachtblok-pagina.
  emphasisLine?: string;
  // De week van het blok (1 is de eerste) en de lengte; `weeks` ontbreekt bij een open blok.
  week?: number;
  weeks?: number;
  // De laatste dag van het blok, als die er is.
  endDate?: string;
  // Sinds wanneer het blok voorbij is. Op de einddag zelf loopt het blok nog.
  overSince?: string;
  // "3 keer per week, focus rug, blok tot 29 januari 2027"; zonder blok ontbreekt hij.
  factLine?: string;
  // Is er voor minstens één krachttraining van het blok een tijdsgrens? Zonder grens doet Slim of vast niets.
  capActive: boolean;
  // Wat Slim of vast nu doet, één regel onder de keuze (de teksten staan hieronder, niet in het blad).
  modeLine: string;
}

// De regel onder Slim of vast: eerlijk over of de schakelaar iets doet.
export const MODE_NO_CAP_LINE = 'Je hebt geen tijdsgrens. Forge kort nu niets in.';
export const MODE_VAST_LINE = 'Eerst gaan sets van bijwerk en extra weg. De kern blijft.';
export const MODE_SLIM_LINE = 'Eerst gaan sets weg bij spieren die deze week al genoeg kregen.';

// De woorden van de groepen op het scherm (de romp heet hier romp, zoals in de wizard).
const EMPHASIS_WORD: Record<FocusLevelGroup, string> = { rug: 'rug', borst: 'borst', schouders: 'schouders', armen: 'armen', benen: 'benen', bil: 'bil', kuit: 'kuit', romp: 'romp' };

// "rug", "rug en armen", "rug, armen en kuit".
function listOf(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} en ${words[words.length - 1]}`;
}

function blockWeeks(strategy: StrengthProgramStrategy): number | undefined {
  const planned = strategy.plannedBlockWeeks;
  if (typeof planned === 'number' && Number.isFinite(planned) && planned > 0) return Math.round(planned);
  if (strategy.plannedEndDate) {
    const weeks = Math.round(daysBetween(strategy.startDate, strategy.plannedEndDate) / 7);
    return weeks > 0 ? weeks : undefined;
  }
  return undefined;
}

export function strengthBlockView(args: {
  strategies: readonly StrengthProgramStrategy[];
  // Met `type` (en de rest van het sjabloon) rekent het ook uit of er een tijdsgrens is.
  templates: readonly (Pick<SessionTemplate, 'id' | 'name'> & Partial<SessionTemplate>)[];
  // De ruwe tijdsgrenzen uit de instellingen (`settings.forgeCapStrength`, `forgeCapLegs`).
  caps?: { forgeCapStrength?: unknown; forgeCapLegs?: unknown };
  // De ruwe instelling (`settings.strengthModel`), ook uit een oude back-up.
  strengthModel: unknown;
  today: string;
}): StrengthBlockView {
  const stored = normalizeStrengthSettings(args.strengthModel) ?? {};
  const aim = stored.strengthAim ?? STRENGTH_AIM_ADVICE;
  const mode = stored.forgeMode ?? FORGE_MODE_ADVICE;
  const strategy = activeStrengthStrategy([...args.strategies]);
  const capSetting = resolveTimeCap(args.caps);
  const capActiveFor = (ids: readonly string[] | undefined) => args.templates.some((t) => (!ids || ids.includes(t.id)) && t.type === 'strength' && capForTemplate(t as SessionTemplate, capSetting, undefined, args.today) > 0);
  const modeLineFor = (capActive: boolean) => (!capActive ? MODE_NO_CAP_LINE : mode === 'slim' ? MODE_SLIM_LINE : MODE_VAST_LINE);
  if (!strategy) {
    const capActive = capActiveFor(undefined);
    return { hasBlock: false, perWeek: 0, trainings: [], aim, mode, capActive, modeLine: modeLineFor(capActive) };
  }

  const names = new Map(args.templates.map((t) => [t.id, t.name]));
  const trainings = (strategy.sessionTemplateIds ?? []).flatMap((id) => (names.has(id) ? [{ id, name: names.get(id) as string }] : []));
  const perWeek = Number.isFinite(strategy.sessionsPerWeek) && strategy.sessionsPerWeek > 0 ? Math.round(strategy.sessionsPerWeek) : 0;

  const weeks = blockWeeks(strategy);
  const endDate = strategy.plannedEndDate ?? (weeks ? addDays(strategy.startDate, weeks * 7) : undefined);
  const overSince = endDate && args.today > endDate ? endDate : undefined;
  const elapsed = Math.max(0, Math.floor(daysBetween(strategy.startDate, args.today) / 7)) + 1;
  const week = overSince ? undefined : weeks ? Math.min(elapsed, weeks) : elapsed;

  const storedFocus = stored.forgePlan?.[strategy.id]?.focus;
  const block = focusBlock({ focus: storedFocus ? { muscles: storedFocus.muscles, from: storedFocus.from } : undefined, date: args.today });
  let focus: StrengthBlockFocus | undefined;
  let emphasisLine: string | undefined;
  if ((block.state === 'loopt' || block.state === 'bijna_klaar') && storedFocus && block.endsOn) {
    // Met niveaus (E1.12): de groepen op Meer, in de vaste volgorde. Zonder: de oude focus van één groep, onveranderd.
    const more = storedFocus.levels ? FOCUS_ORDER.filter((g) => storedFocus.levels?.[g] === 'meer') : [];
    const group = more.length === 1 ? more[0] : more.length === 0 ? groupOfFocus(storedFocus.muscles) : undefined;
    const label = more.length > 0 ? listOf(more.map((g) => FOCUS_LABEL[g].toLowerCase())) : group ? FOCUS_LABEL[group].toLowerCase() : 'eigen spieren';
    focus = { ...(group ? { group } : {}), label, week: block.week, weeks: block.weeks, endsOn: block.endsOn };
  }
  if ((block.state === 'loopt' || block.state === 'bijna_klaar') && storedFocus?.levels) {
    const levels = storedFocus.levels;
    const named = (level: string) => FOCUS_LEVEL_GROUPS.filter((g) => levels[g] === level).map((g) => EMPHASIS_WORD[g]);
    const more = named('meer');
    const keep = named('onderhouden');
    const text = [more.length > 0 ? `Meer: ${listOf(more)}.` : '', keep.length > 0 ? `Onderhouden: ${listOf(keep)}.` : ''].filter(Boolean).join(' ');
    emphasisLine = text || undefined;
  }

  const parts: string[] = [];
  if (perWeek > 0) parts.push(`${perWeek} keer per week`);
  if (focus) parts.push(`focus ${focus.label}`);
  if (overSince) parts.push(`blok voorbij sinds ${dayMonth(overSince, args.today)}`);
  else if (endDate) parts.push(`blok tot ${dayMonth(endDate, args.today)}`);
  const capActive = capActiveFor(trainings.map((t) => t.id));

  return {
    hasBlock: true,
    strategyId: strategy.id,
    perWeek,
    trainings,
    aim,
    mode,
    ...(focus ? { focus } : {}),
    ...(emphasisLine ? { emphasisLine } : {}),
    ...(week ? { week } : {}),
    ...(weeks ? { weeks } : {}),
    ...(endDate ? { endDate } : {}),
    ...(overSince ? { overSince } : {}),
    ...(parts.length > 0 ? { factLine: parts.join(', ') } : {}),
    capActive,
    modeLine: modeLineFor(capActive),
  };
}

// Een nieuw blok loopt 8 weken (het advies, gelijk aan de focus en het blokeinde van Forge slim).
export const BLOCK_WEEKS = 8;
// Wie nog geen blok had, krijgt boven en onder: de indeling volgt uit de trainingen en wordt niet meer gevraagd.
const DEFAULT_SPLIT = 'upper_lower';

// Het blok na het kiezen van trainingen. Het aantal per week is het aantal trainingen: nooit een los getal. Een lopend
// blok houdt zijn id, begin en einde (de eerste dag blijft); zonder blok of met een voorbij blok begint een nieuw blok
// vandaag. Bepaalt alleen de vorm: pas Akkoord laat `activateStrengthProgram` het opslaan.
export function blockWithDays(args: {
  current: StrengthProgramStrategy | undefined;
  over: boolean;
  templateIds: readonly string[];
  today: string;
  id: string;
  now: string;
}): StrengthProgramStrategy {
  const { current, over, templateIds, today, id, now } = args;
  if (current && !over) return { ...current, sessionsPerWeek: templateIds.length, sessionTemplateIds: [...templateIds], updatedAt: now };
  return {
    id,
    source: 'manual',
    startDate: today,
    plannedBlockWeeks: BLOCK_WEEKS,
    plannedEndDate: addDays(today, BLOCK_WEEKS * 7),
    sessionsPerWeek: templateIds.length,
    splitType: current?.splitType || DEFAULT_SPLIT,
    sessionTemplateIds: [...templateIds],
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}

// De trainingen die de planner nu echt gebruikt: de eerste `sessionsPerWeek` van de opgeslagen lijst (zoals
// strengthScheduling.ts ze neemt), zonder wat er niet meer is. Zonder blok niets. Een voorbij blok geeft dezelfde keuze:
// je ziet wat je had, en Akkoord start dan een nieuw blok.
export function initialPicks(current: StrengthProgramStrategy | undefined, existingIds: readonly string[]): string[] {
  if (!current) return [];
  const n = Number.isFinite(current.sessionsPerWeek) && current.sessionsPerWeek > 0 ? Math.round(current.sessionsPerWeek) : 0;
  return (current.sessionTemplateIds ?? []).slice(0, n).filter((id) => existingIds.includes(id));
}

export interface DaysChange {
  // Er valt iets op te slaan: een andere keuze (als verzameling, volgorde telt niet) of een nieuw blok.
  changed: boolean;
  // Een nieuw blok (geen blok of een voorbij blok): nieuw id, begin vandaag.
  newBlock: boolean;
  // Het blok dat Akkoord opslaat; zonder wijziging het blok zoals het is.
  block: StrengthProgramStrategy | undefined;
  added: string[];
  removed: string[];
}

// Wat de keuze van trainingen verandert. `existingIds` zijn de krachttrainingen in de volgorde van de lijst. Een lopend
// blok houdt de opgeslagen volgorde, nieuwe trainingen komen achteraan in de volgorde van de lijst.
export function daysChange(args: {
  current: StrengthProgramStrategy | undefined;
  over: boolean;
  pickedIds: readonly string[];
  existingIds: readonly string[];
  today: string;
  id: string;
  now: string;
}): DaysChange {
  const { current, over, pickedIds, existingIds, today, id, now } = args;
  const newBlock = !current || over;
  const initial = initialPicks(current, existingIds);
  const picked = new Set(pickedIds.filter((x) => existingIds.includes(x)));
  const added = existingIds.filter((x) => picked.has(x) && !initial.includes(x));
  const removed = initial.filter((x) => !picked.has(x));
  // Alles uit is nooit een wijziging: een blok zonder trainingen bestaat niet, dus geen Akkoord en geen gevolg.
  const changed = picked.size > 0 && (newBlock || added.length > 0 || removed.length > 0);
  if (!changed) return { changed: false, newBlock, block: current, added, removed };
  const stored = (current?.sessionTemplateIds ?? []).filter((x) => picked.has(x));
  const templateIds = [...stored, ...existingIds.filter((x) => picked.has(x) && !stored.includes(x))];
  return { changed, newBlock, block: blockWithDays({ current, over, templateIds, today, id, now }), added, removed };
}
