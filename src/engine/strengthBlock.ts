// ASCEND: het leesmodel van het Krachtblok (docs/beslissingen/2026-12-03-krachtblok-een-plek.md, stap 1 van de
// inventaris). Eén beeld uit de actieve strategie, de focus in forgePlan, slim of vast en het doel: dagen, trainingen,
// doel, focus, week n van m en sinds wanneer het blok voorbij is. De rij op Ascend en het blad Krachtblok lezen
// dezelfde feitregel hieruit, zodat ze nooit uit elkaar lopen.
// Puur: geen React, geen opslag. Leest alleen; niets hier plant of schrijft. Een oude back-up zonder forgePlan,
// forgeMode of strengthAim geeft de adviezen (vast, uiterlijk, geen focus).

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { SessionTemplate } from '../models/training';
import { addDays, daysBetween } from '../utils/dates';
import { FOCUS_LABEL, focusBlock, groupOfFocus, type FocusGroupId } from './focusAdvice';
import { activeStrengthStrategy } from './strengthProgram';
import { FORGE_MODE_ADVICE, STRENGTH_AIM_ADVICE, normalizeStrengthSettings, type ForgeMode, type StrengthAim } from './strengthSettings';

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

// "21 november", met het jaar alleen als dat een ander jaar is dan dat van `today`.
function dayMonth(iso: string, today: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${String(y) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

export interface StrengthBlockFocus {
  group?: FocusGroupId;
  // Het woord op het scherm: "rug", of "eigen spieren" bij een keuze die geen groep is.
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
  // De week van het blok (1 is de eerste) en de lengte; `weeks` ontbreekt bij een open blok.
  week?: number;
  weeks?: number;
  // De laatste dag van het blok, als die er is.
  endDate?: string;
  // Sinds wanneer het blok voorbij is. Op de einddag zelf loopt het blok nog.
  overSince?: string;
  // "3 keer per week, focus rug, week 3 van 8"; zonder blok ontbreekt hij.
  factLine?: string;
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
  templates: readonly Pick<SessionTemplate, 'id' | 'name'>[];
  // De ruwe instelling (`settings.strengthModel`), ook uit een oude back-up.
  strengthModel: unknown;
  today: string;
}): StrengthBlockView {
  const stored = normalizeStrengthSettings(args.strengthModel) ?? {};
  const aim = stored.strengthAim ?? STRENGTH_AIM_ADVICE;
  const mode = stored.forgeMode ?? FORGE_MODE_ADVICE;
  const strategy = activeStrengthStrategy([...args.strategies]);
  if (!strategy) return { hasBlock: false, perWeek: 0, trainings: [], aim, mode };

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
  if ((block.state === 'loopt' || block.state === 'bijna_klaar') && storedFocus && block.endsOn) {
    const group = groupOfFocus(storedFocus.muscles);
    focus = { ...(group ? { group } : {}), label: group ? FOCUS_LABEL[group].toLowerCase() : 'eigen spieren', week: block.week, weeks: block.weeks, endsOn: block.endsOn };
  }

  const parts: string[] = [];
  if (perWeek > 0) parts.push(`${perWeek} keer per week`);
  if (focus) parts.push(`focus ${focus.label}`);
  if (overSince) parts.push(`blok voorbij sinds ${dayMonth(overSince, args.today)}`);
  else if (week) parts.push(weeks ? `week ${week} van ${weeks}` : `week ${week}`);

  return {
    hasBlock: true,
    strategyId: strategy.id,
    perWeek,
    trainings,
    aim,
    mode,
    ...(focus ? { focus } : {}),
    ...(week ? { week } : {}),
    ...(weeks ? { weeks } : {}),
    ...(endDate ? { endDate } : {}),
    ...(overSince ? { overSince } : {}),
    ...(parts.length > 0 ? { factLine: parts.join(', ') } : {}),
  };
}

// Een nieuw blok loopt 8 weken (het advies, gelijk aan de focus en het blokeinde van Forge slim).
export const BLOCK_WEEKS = 8;
// Wie nog geen blok had, krijgt boven en onder: de indeling volgt uit de dagen en de trainingen en wordt niet meer
// gevraagd.
const DEFAULT_SPLIT = 'upper_lower';

// Het blok na het kiezen van dagen en trainingen. Een lopend blok houdt zijn id, begin en einde (de week blijft
// tellen); zonder blok of met een voorbij blok begint een nieuw blok vandaag. Bepaalt alleen de vorm: pas Akkoord
// laat `activateStrengthProgram` het opslaan.
export function blockWithDays(args: {
  current: StrengthProgramStrategy | undefined;
  over: boolean;
  perWeek: number;
  templateIds: readonly string[];
  today: string;
  id: string;
  now: string;
}): StrengthProgramStrategy {
  const { current, over, perWeek, templateIds, today, id, now } = args;
  if (current && !over) return { ...current, sessionsPerWeek: perWeek, sessionTemplateIds: [...templateIds], updatedAt: now };
  return {
    id,
    source: 'manual',
    startDate: today,
    plannedBlockWeeks: BLOCK_WEEKS,
    plannedEndDate: addDays(today, BLOCK_WEEKS * 7),
    sessionsPerWeek: perWeek,
    splitType: current?.splitType || DEFAULT_SPLIT,
    sessionTemplateIds: [...templateIds],
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}
