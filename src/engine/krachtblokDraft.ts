// ASCEND: het concept van een Krachtblok (Krachtblok-wizard, docs/ontwerp/Krachtblok wizard ontwerp en bouwplan
// 2026-12-05.md, fase 2 en 5.3). Uit je keuzes (doel, aantal, opzet, minuten, lengte, niveaus per groep) maakt dit
// drie dingen, alle drie puur:
// 1. het voorbeeld: de week uit de regel (weekFromRules.ts) en per groep wat er werkelijk gepland is;
// 2. de trainingen: per dag een SessionTemplate, met een id die uniek is per blok en nooit een bestaande overschrijft;
// 3. het blok: een StrengthProgramStrategy, en de instellingen (doel en niveaus) die erbij horen.
// Opslaan gebeurt pas na Akkoord, alles of niets (storage/krachtblokAccept.ts). Hier staat geen klok, geen toeval en
// geen opslag: dezelfde invoer geeft dezelfde uitkomst, ook de ids (E2.4).

import { COOLDOWN_LOWER, COOLDOWN_UPPER, DYNAMIC_WARMUP } from '../data/stretches';
import type { Exercise, MuscleGroup } from '../models/exercise';
import type { SessionStressProfile } from '../models/prescription';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { SessionTemplate, Stretch } from '../models/training';
import { addDays } from '../utils/dates';
import { focusVerdict, type FocusVerdictId } from './focusPlan';
import { setsText } from './forgeReasons';
import type { FocusLevelGroup, FocusLevels, FocusPlaces, ForgePlanEntry, StrengthAim, StrengthSettings } from './strengthSettings';
import { FOCUS_LEVEL_GROUPS, cleanFocusLevels } from './strengthSettings';
import { layoutOfKinds } from './blockLayout';
import { groupMuscles, layoutsFor, resolvedKinds, weekFromRules, type BlockLayout, type DayKind, type RunDay, type WeekFromRules, type WeekRulesInput } from './weekFromRules';

// "Je huidige trainingen houden" (2.3): geen nieuwe trainingen, het blok houdt zijn lijst.
export type DraftLayout = BlockLayout | 'keep';
export const DRAFT_MINUTES = [45, 60, 75] as const;
export const DRAFT_WEEKS = [4, 6, 8] as const;

export interface KrachtblokDraft {
  aim: StrengthAim;
  // 2 tot 5 keer per week.
  days: number;
  layout: DraftLayout;
  // 45, 60 of 75 minuten per training.
  minutes: number;
  // 4, 6 of 8 weken.
  weeks: number;
  levels: FocusLevels;
}

// Wat het concept van buiten nodig heeft: je loopdagen, de fase van je doel, het materiaal en de instellingen. Zonder
// een instelling geldt het advies.
export interface DraftContext {
  runs?: readonly RunDay[];
  // Dagen waar de planner geen krachttraining bij zet (krachtblokWizard.ts#busyDaysOfWeek, I-362).
  busyDays?: readonly number[];
  phaseId?: string;
  allowed?: (exercise: Exercise) => boolean;
  focusPlaces?: FocusPlaces;
  setsPerSession?: number;
  spareLegs?: boolean;
  fewerPlacesWhenRunning?: boolean;
  // "Herhalingen volgen je doel": zonder waarde het advies (aan), zoals resolveStrengthSettings.
  repsFollowAim?: boolean;
  // Je eigen doel per spier (focusPlan.ts#ownTargets).
  own?: Partial<Record<MuscleGroup, number>>;
}

// De invoer van de regel. "Houden" rekent het voorbeeld met Automatisch; het maakt geen trainingen.
export function draftWeekInput(draft: KrachtblokDraft, ctx: DraftContext = {}): WeekRulesInput {
  return {
    days: draft.days,
    minutes: draft.minutes,
    aim: draft.aim,
    levels: draft.levels,
    runs: ctx.runs ?? [],
    ...(ctx.busyDays && ctx.busyDays.length > 0 ? { busyDays: ctx.busyDays } : {}),
    layout: draft.layout === 'keep' ? 'auto' : draft.layout,
    repsFollowAim: ctx.repsFollowAim ?? true,
    ...(ctx.allowed ? { allowed: ctx.allowed } : {}),
    ...(ctx.phaseId ? { phaseId: ctx.phaseId } : {}),
    ...(ctx.focusPlaces !== undefined ? { places: ctx.focusPlaces } : {}),
    ...(ctx.setsPerSession !== undefined ? { setsPerSession: ctx.setsPerSession } : {}),
    ...(ctx.spareLegs !== undefined ? { spareLegs: ctx.spareLegs } : {}),
    ...(ctx.fewerPlacesWhenRunning !== undefined ? { fewerPlacesWhenRunning: ctx.fewerPlacesWhenRunning } : {}),
    ...(ctx.own ? { own: ctx.own } : {}),
  };
}

// De opzet die Akkoord opslaat (Warden fase 3): Automatisch is nooit de waarde in het blok. Automatisch bij 4
// trainingen met zwaar bovenlichaam kiest boven, onder, boven, zonder benen (focusPlan.ts#focusDayKinds), en dat hangt
// af van de niveaus en de beenzware loopdagen van dat moment; zonder de opgeloste opzet rekent `aimTargets` later
// opnieuw en kan het blok een andere week krijgen dan de trainingen die er al staan. Bij "houden" geen opzet.
export function resolveLayout(draft: KrachtblokDraft, ctx: DraftContext = {}): BlockLayout | undefined {
  if (draft.layout === 'keep') return undefined;
  return layoutOfKinds(resolvedKinds(draftWeekInput(draft, ctx)));
}

// De eigen spieren van een groep voor het getal op het scherm. De achterkant van de schouder hoort bij rug en
// schouders allebei en telt hier niet; de bil deelt de bilspier met de benen.
const OWN_MUSCLES: Record<FocusLevelGroup, readonly MuscleGroup[]> = {
  rug: ['lats', 'upper_back'], borst: ['chest'], schouders: ['side_delts'], armen: ['biceps', 'triceps'],
  benen: ['quadriceps', 'hamstrings'], bil: ['glutes'], kuit: ['calves'], romp: ['core'],
};

export interface DraftGroupLine {
  group: FocusLevelGroup;
  // Wat er werkelijk gepland is, in directe sets per week (afgerond op een halve set).
  sets: number;
  // Het plan vroeg zoveel.
  asked: number;
  verdict: FocusVerdictId;
  // Een spier van de groep haalt zijn doel niet: "meer past niet" (amber).
  short: boolean;
  warn: boolean;
  // "15 sets per week, ruim" of "6 sets per week, meer past niet".
  text: string;
}

export interface DraftPreview {
  week: WeekFromRules;
  lines: DraftGroupLine[];
}

export const MORE_DOES_NOT_FIT = 'meer past niet';

// Per groep: het plan plus de kleinste afwijking van zijn eigen spieren (wat de week werkelijk plant min wat het
// plan vroeg; de armen dragen in hun doel de halve sets van grote oefeningen, die vallen zo tegen elkaar weg).
export function draftPreview(draft: KrachtblokDraft, ctx: DraftContext = {}): DraftPreview {
  const week = weekFromRules(draftWeekInput(draft, ctx));
  const groups = week.plan?.groups ?? {};
  const shortSet = new Set(week.short);
  const lines: DraftGroupLine[] = FOCUS_LEVEL_GROUPS.filter((g) => groups[g] !== undefined).map((g) => {
    const asked = groups[g] as number;
    const own = OWN_MUSCLES[g].filter((m) => week.targets[m] > 0);
    const diff = own.length > 0 ? Math.min(...own.map((m) => week.week[m] - week.targets[m])) : 0;
    const sets = Math.max(0, Math.round((asked + diff) * 2) / 2);
    const short = own.some((m) => shortSet.has(m));
    const v = focusVerdict(sets);
    const text = `${setsText(sets)} sets per week, ${short ? MORE_DOES_NOT_FIT : v.text}`;
    return { group: g, sets, asked, verdict: v.id, short, warn: short || v.warn, text };
  });
  return { week, lines };
}

// --- de trainingen ---------------------------------------------------------

// De naam per familie: "Full body A", "Upper B".
const FAMILY: Record<DayKind, string> = {
  heel_zwaar: 'Full body',
  heel_licht: 'Full body',
  heel_zonder_benen: 'Full body',
  boven: 'Upper',
  onder: 'Lower',
  onder_licht: 'Lower',
  zonder_benen: 'Zonder benen',
};

// De belasting per dagsoort (engine/stressProfile.ts leest hem; de planner houdt zo een zware beendag weg van een
// zware loop). Een zware beendag is zwaar voor de benen, een lichte dag matig, een dag zonder benen niets.
const STRESS: Record<DayKind, SessionStressProfile> = {
  heel_zwaar: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'moderate', cardioLoad: 'none' },
  heel_licht: { lowerBodyLoad: 'moderate', impact: 'none', eccentricLoad: 'light', intensity: 'moderate', upperBodyLoad: 'moderate', cardioLoad: 'none' },
  heel_zonder_benen: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
  boven: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
  onder: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'none' },
  onder_licht: { lowerBodyLoad: 'moderate', impact: 'none', eccentricLoad: 'light', intensity: 'moderate', upperBodyLoad: 'none', cardioLoad: 'none' },
  zonder_benen: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
};

const cooldownFor = (k: DayKind): Stretch[] => {
  if (k === 'onder' || k === 'onder_licht') return COOLDOWN_LOWER;
  if (k === 'heel_zwaar' || k === 'heel_licht') return [...COOLDOWN_UPPER, ...COOLDOWN_LOWER];
  return COOLDOWN_UPPER;
};

const ID_PREFIX = 'tpl_kb_';
// De ids van de trainingen van een blok: `tpl_kb_<blok-id>_<versie>_<n>`. De versie is de eerste die nog niet
// bestaat, dus een aangepast blok krijgt nieuwe ids en een gemaakte training wordt nooit overschreven (5.3).
export function nextRevision(blockId: string, existingIds: readonly string[]): number {
  const head = `${ID_PREFIX}${blockId}_`;
  let max = 0;
  for (const id of existingIds) {
    if (!id.startsWith(head)) continue;
    const rev = Number(id.slice(head.length).split('_')[0]);
    if (Number.isInteger(rev) && rev > max) max = rev;
  }
  return max + 1;
}

export const isGeneratedTemplateId = (id: string): boolean => id.startsWith(ID_PREFIX);

// De korte versie: 75 procent van je minuten, afgerond op 5 (dezelfde regel als adviceShared.ts#shortOf voor een
// training zonder eigen korte versie). Zonder `short` sloegen de planner en het wedstrijdblok een gemaakte beendag
// stil over bij inkorten (weekValidator.ts, raceBlock.ts lezen `durationVariants.short`).
export const shortMinutesOf = (full: number): number => Math.max(15, Math.round((full * 0.75) / 5) * 5);
export const GENERATED_MINIMUM_MINUTES = 20;

// De trainingen uit het voorbeeld, in de volgorde van de week. Bij "houden" geen.
export function draftTemplates(args: { draft: KrachtblokDraft; week: WeekFromRules; blockId: string; existingIds: readonly string[] }): SessionTemplate[] {
  const { draft, week, blockId, existingIds } = args;
  if (draft.layout === 'keep') return [];
  const rev = nextRevision(blockId, existingIds);
  const seen: Partial<Record<string, number>> = {};
  return week.days.map((d, i) => {
    const family = FAMILY[d.kind];
    const n = seen[family] ?? 0;
    seen[family] = n + 1;
    const id = `${ID_PREFIX}${blockId}_${rev}_${i + 1}`;
    return {
      id,
      name: `${family} ${String.fromCharCode(65 + n)}`,
      type: 'strength',
      focus: d.label,
      durationVariants: { full: draft.minutes, short: shortMinutesOf(draft.minutes), minimum: GENERATED_MINIMUM_MINUTES },
      // Elke oefening een eigen id binnen de training; de oefening zelf blijft zoals de regel hem gaf.
      exercises: d.slots.map((s) => ({ ...s, id: `kb_${s.id.split(':').at(-1)}` })),
      warmup: DYNAMIC_WARMUP,
      cooldown: cooldownFor(d.kind),
      baseStressProfile: { ...STRESS[d.kind] },
    };
  });
}

// --- het blok --------------------------------------------------------------

// Kan "Je huidige trainingen houden"? Alleen met een lopend blok dat precies zoveel trainingen heeft als je kiest.
export function keepAvailable(current: StrengthProgramStrategy | undefined, existingIds: readonly string[], days: number): { ok: true } | { ok: false; reason: string } {
  if (!current) return { ok: false, reason: 'Je hebt nog geen blok met eigen trainingen.' };
  const have = (current.sessionTemplateIds ?? []).filter((id) => existingIds.includes(id)).length;
  if (have === 0) return { ok: false, reason: 'Je hebt nog geen blok met eigen trainingen.' };
  if (have !== days) return { ok: false, reason: `Je hebt er ${have} en kiest ${days} keer.` };
  return { ok: true };
}

// De opzetten die je kunt kiezen bij een aantal, plus "houden" als dat kan.
export function draftLayouts(days: number, keep: boolean): DraftLayout[] {
  return [...layoutsFor(days), ...(keep ? (['keep'] as const) : [])];
}

// Het blok bij Akkoord. Een lopend blok houdt zijn id en begin; het einde schuift alleen als je een andere lengte
// koos. Zonder blok of met een voorbij blok begint een nieuw blok vandaag. Bij "houden": exact de huidige lijst, in
// dezelfde volgorde (E2.6).
export function draftStrategy(args: {
  draft: KrachtblokDraft;
  current: StrengthProgramStrategy | undefined;
  over: boolean;
  templateIds: readonly string[];
  today: string;
  id: string;
  now: string;
  // De opgeloste opzet (`resolveLayout`); zonder: wat het concept had.
  layout?: BlockLayout;
}): StrengthProgramStrategy {
  const { draft, current, over, templateIds, today, id, now } = args;
  const keep = draft.layout === 'keep';
  const ids = keep && current ? [...current.sessionTemplateIds] : [...templateIds];
  const shape = {
    sessionsPerWeek: keep ? Math.round(draft.days) : ids.length,
    sessionTemplateIds: ids,
    splitType: keep ? current?.splitType || 'auto' : args.layout ?? draft.layout,
    // Bij houden blijven de minuten van het blok (of geen): de trainingen veranderen niet, dus ook hun tijd niet.
    ...(keep ? (current?.minutesPerSession !== undefined ? { minutesPerSession: current.minutesPerSession } : {}) : { minutesPerSession: draft.minutes }),
    ...(keep ? (current?.generated !== undefined ? { generated: current.generated } : {}) : { generated: true }),
    updatedAt: now,
  };
  if (current && !over) {
    const sameWeeks = current.plannedBlockWeeks === draft.weeks;
    const end = sameWeeks ? {} : { plannedBlockWeeks: draft.weeks, plannedEndDate: addDays(current.startDate, draft.weeks * 7) };
    const base: StrengthProgramStrategy = { ...current, ...end, ...shape };
    if (keep && current.generated === undefined) delete base.generated;
    return base;
  }
  return {
    id,
    source: 'manual',
    startDate: today,
    plannedBlockWeeks: draft.weeks,
    plannedEndDate: addDays(today, draft.weeks * 7),
    status: 'active',
    createdAt: now,
    ...shape,
  };
}

// De instellingen bij Akkoord: je doel en de niveaus in forgePlan van dit blok. `muscles` blijft de spieren van de
// groepen op Meer, zodat wat `muscles` leest blijft werken (6.2). Zelfde niveaus als nu: de dag van kiezen blijft.
export function draftStrengthModel(model: StrengthSettings | undefined, draft: KrachtblokDraft, strategyId: string, today: string): StrengthSettings {
  const levels = cleanFocusLevels(draft.levels);
  const plan: Record<string, ForgePlanEntry> = { ...(model?.forgePlan ?? {}) };
  const entry: ForgePlanEntry = { ...(plan[strategyId] ?? {}) };
  if (!levels) delete entry.focus;
  else {
    const muscles = [...new Set(FOCUS_LEVEL_GROUPS.filter((g) => levels[g] === 'meer').flatMap((g) => groupMuscles(g)))];
    const before = entry.focus;
    const same = before?.levels && JSON.stringify(cleanFocusLevels(before.levels)) === JSON.stringify(levels);
    entry.focus = { muscles, from: same && before ? before.from : today, levels };
  }
  plan[strategyId] = entry;
  return { ...(model ?? {}), strengthAim: draft.aim, forgePlan: plan };
}
