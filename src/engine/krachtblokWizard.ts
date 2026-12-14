// ASCEND: de Krachtblok-pagina (Krachtblok-wizard fase 3, docs/ontwerp/Krachtblok wizard ontwerp en bouwplan
// 2026-12-05.md hoofdstuk 2, besluit 2026-12-05-krachtblok-fase-3-invulling.md). Wat de pagina weet zonder iets te
// tekenen: de stappen en hun adressen, het concept en zijn startstand, de rijen van stap 2, de keuzes van stap 4 en de
// regels eronder. Puur: geen klok, geen opslag, geen React. Het rekenen zelf staat in focusPlan.ts, weekFromRules.ts en
// krachtblokDraft.ts; dit bestand kiest alleen wat het scherm laat zien.

import type { Program } from '../models/program';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { muscleVolumeOfLog } from './muscleVolume';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../models/goalEngineConfig';
import { addDays, isoWeekday, mondayOfWeek, resolveProgramWeek } from '../utils/dates';
import { DAY_KINDS, asBlockLayout, layoutOfKinds, regionDays, type DayKind } from './blockLayout';
import type { MuscleGroup } from '../models/exercise';
import { slotValue, type Budget } from './muscleBudget';
import { groupOfFocus } from './focusAdvice';
import { focusDayKinds, focusPlaces, focusPlan, focusPlanInput, groupLevelsFor, oneDayText, type FocusPlan, type FocusPlanInput, type FocusRefusal } from './focusPlan';
import { blockMinutes } from './forgeSlim';
import { otherOfTemplate } from './legLoad';
import { isStrengthTemplate } from './strengthTraining';
import {
  DRAFT_MINUTES, DRAFT_WEEKS, draftPreview, draftWeekInput, keepAvailable, resolveLayout, type DraftContext, type DraftLayout, type KrachtblokDraft,
} from './krachtblokDraft';
import {
  FOCUS_LEVEL_GROUPS, FOCUS_LEVELS, cleanFocusLevels, readStrengthAim, resolveStrengthSettings,
  type FocusLevel, type FocusLevelGroup, type FocusLevels, type StrengthAim, type StrengthSettings,
} from './strengthSettings';
import { layoutsFor, legHeavyRunDays, resolvedKinds, type BlockLayout, type RunDay } from './weekFromRules';
import { prescribedSets, setsOf } from './prescribedSets';
import { rampSlots } from './strengthRamp';
import { countedBudget } from './timeBudget';

// --- de stappen ------------------------------------------------------------

export const WIZARD_STEPS = ['doel', 'trainingen', 'tijd', 'nadruk', 'overzicht', 'klaar'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];
export const FIRST_STEP: WizardStep = 'doel';
export const WIZARD_BASE = '/forge/krachtblok';
export const WIZARD_STEP_COUNT = 5;

export const isWizardStep = (value: unknown): value is WizardStep => (WIZARD_STEPS as readonly unknown[]).includes(value);
export const stepPath = (step: WizardStep): string => `${WIZARD_BASE}/${step}`;
export const stepNumber = (step: WizardStep): number => Math.min(WIZARD_STEP_COUNT, WIZARD_STEPS.indexOf(step) + 1);
export const stepBefore = (step: WizardStep): WizardStep | undefined => (step === 'klaar' ? undefined : WIZARD_STEPS[WIZARD_STEPS.indexOf(step) - 1]);
export const stepAfter = (step: WizardStep): WizardStep | undefined => (step === 'klaar' ? undefined : WIZARD_STEPS[WIZARD_STEPS.indexOf(step) + 1]);

export const STEP_TITLE: Record<WizardStep, string> = {
  doel: 'Waar train je voor?',
  trainingen: 'Hoe vaak train je kracht?',
  tijd: 'Hoeveel tijd heb je?',
  nadruk: 'Waar leg je de nadruk?',
  overzicht: 'Zo ziet je blok eruit',
  klaar: 'Je Krachtblok staat',
};
export const stepEyebrow = (step: WizardStep): string => `Krachtblok, stap ${stepNumber(step)} van ${WIZARD_STEP_COUNT}`;
export const stepProgressLabel = (step: WizardStep): string => `Stap ${stepNumber(step)} van ${WIZARD_STEP_COUNT}`;

// Elke stap heeft een Volgende; stap 4 laat geen keuze toe die niet past, dus daar is Volgende nooit uit (E3.12). Alleen
// terwijl de gegevens laden of als er geen krachttrainingen kunnen bestaan is er niets om verder mee te gaan.
export const canContinue = (_step: WizardStep, ready: boolean): boolean => ready;

// --- het concept -----------------------------------------------------------

// Wat de eigenaar invulde. Niets hiervan staat in de database tot Akkoord; het staat in het geheugen van de pagina en in
// sessionStorage (utils/krachtblokConcept.ts).
export interface WizardConcept {
  draft: KrachtblokDraft;
  // Een lopend blok: aanpassen (houdt de einddatum) of een nieuw blok starten. Zonder keuze: aanpassen (useWizard.ts).
  blockChoice?: 'adjust' | 'new';
  // Regels die de pagina zichtbaar zegt omdat een keuze vanzelf veranderde ("Bij 4 keer past Heel lichaam niet.").
  notes: string[];
  // Alleen in de startstand: de pagina stelde iets aan het blok van nu bij (het aantal valt buiten 2 tot 5, of de opzet
  // van het blok kiest Automatisch niet meer). Dan verandert Akkoord iets, ook zonder keuze (R18).
  adjusted?: true;
}

// Op het blad en onder de rij op Forge, zolang er een concept van dit blok is.
export const BUSY_LINE = 'Je was bezig met je Krachtblok.';

export const MIN_DAYS = 2;
export const MAX_DAYS = 5;
export const ADVICE_DAYS = 3;
export const ADVICE_MINUTES = 60;
export const ADVICE_WEEKS = 8;

const clampDays = (n: number): number => Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(n)));
const nearest = <T extends number>(options: readonly T[], value: number, fallback: T): T =>
  Number.isFinite(value) && value > 0 ? options.reduce((best, o) => (Math.abs(o - value) < Math.abs(best - value) ? o : best), options[0]) : fallback;

// De startstand. Zonder blok: het advies. Met een lopend blok: wat het blok nu is, zodat Akkoord uit blijft tot er iets
// verandert. De niveaus komen uit het blok; een oud blok met alleen een focus op één groep staat als voorstel op Meer
// (R24a), en er verandert niets tot Akkoord. Een opgeslagen opzet die Automatisch nu ook kiest, staat als Automatisch:
// Akkoord slaat de opgeloste opzet op, dus zo opent het blok zoals het gemaakt werd (Warden fase 3).
export function initialConcept(args: {
  strategy: StrengthProgramStrategy | undefined;
  over: boolean;
  aim: StrengthAim;
  templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[];
  model: StrengthSettings | undefined;
  ctx?: DraftContext;
}): WizardConcept {
  const { strategy, over, aim, templates, model } = args;
  const ctx = args.ctx ?? {};
  const running = strategy && !over ? strategy : undefined;
  const notes: string[] = [];
  const existingIds = templates.map((t) => t.id);
  const have = running ? Math.round(running.sessionsPerWeek) : 0;
  const days = running && have > 0 ? clampDays(have) : ADVICE_DAYS;
  if (running && have > 0 && have < MIN_DAYS) notes.push(`Je traint nu ${have} keer. Twee is het minimum voor een blok dat werkt.`);
  if (running && have > MAX_DAYS) notes.push(`Je traint nu ${have} keer. Vijf is het meeste voor een blok.`);

  const minutes = nearest(DRAFT_MINUTES, blockMinutes(running) ?? averageMinutes(running, templates) ?? ADVICE_MINUTES, ADVICE_MINUTES);
  const weeks = running && (DRAFT_WEEKS as readonly number[]).includes(running.plannedBlockWeeks ?? 0) ? (running.plannedBlockWeeks as number) : ADVICE_WEEKS;

  const kept = running ? model?.forgePlan?.[running.id]?.focus : undefined;
  let levels: FocusLevels = cleanFocusLevels(kept?.levels) ?? {};
  if (running && kept && !kept.levels) {
    const old = groupOfFocus(kept.muscles);
    if (old) levels = { [old]: 'meer' };
  }

  let layout: DraftLayout = 'auto';
  if (running) {
    const own = (running.sessionTemplateIds ?? []).filter((id) => existingIds.includes(id));
    if (running.generated) {
      const stored = asBlockLayout(running.splitType);
      const auto = automaticLayout({ aim, days, layout: 'auto', minutes, weeks, levels }, ctx);
      if (!stored || stored === 'auto' || stored === auto) layout = 'auto';
      else if (layoutsFor(days).includes(stored)) layout = stored;
      else if (stored === 'upper_heavy' && days === 4) {
        // Automatisch kiest de dag zonder benen nu niet meer (andere niveaus of loopdagen): boven en onder, zichtbaar.
        layout = 'upper_lower';
        notes.push(UPPER_HEAVY_GONE_LINE);
      }
    } else if (own.length > 0 && keepAvailable(running, existingIds, days).ok) layout = 'keep';
  }
  const adjusted = (running && have > 0 && have !== days) || notes.includes(UPPER_HEAVY_GONE_LINE);
  return { draft: { aim, days, layout, minutes, weeks, levels }, notes, ...(adjusted ? { adjusted: true as const } : {}) };
}

// De regels van de startstand die bij het aantal of de opzet horen ("Je traint nu 6 keer", de zware bovenweek die weg
// is), voor een volgende keuze: ze blijven zolang aantal en opzet nog die van de startstand zijn, want zolang verandert
// Akkoord dat nog (Warden hercontrole fase 3).
export function startNotes(initial: WizardConcept, next: KrachtblokDraft): string[] {
  if (!initial.adjusted) return [];
  if (next.days !== initial.draft.days || next.layout !== initial.draft.layout) return [];
  return layoutNotes(initial.notes);
}

export const UPPER_HEAVY_GONE_LINE ='Bij 4 keer staat nu Upper/lower klaar. De dag zonder benen van je blok kiest Automatisch nu niet.';

function averageMinutes(strategy: StrengthProgramStrategy | undefined, templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[]): number | undefined {
  if (!strategy) return undefined;
  const byId = new Map(templates.map((t) => [t.id, t.durationVariants.full]));
  const values = (strategy.sessionTemplateIds ?? []).slice(0, Math.max(0, Math.round(strategy.sessionsPerWeek))).map((id) => byId.get(id)).filter((m): m is number => typeof m === 'number' && m > 0);
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}

const sortedLevels = (levels: FocusLevels): [string, FocusLevel][] =>
  Object.entries(cleanFocusLevels(levels) ?? {}).filter((e): e is [string, FocusLevel] => e[1] !== 'normaal').sort(([x], [y]) => x.localeCompare(y));

// Gelijk als de keuzes gelijk zijn; Normaal is hetzelfde als niets kiezen.
// De regels van het concept per stap: wat bij het aantal hoort staat op stap 2, wat bij de niveaus hoort op stap 4.
const isLayoutNote = (n: string): boolean => n.startsWith('Bij ') || n.startsWith('Je traint nu');
export const layoutNotes = (notes: readonly string[]): string[] => notes.filter(isLayoutNote);
export const levelNotes = (notes: readonly string[]): string[] => notes.filter((n) => !isLayoutNote(n));

// Automatisch telt als de opzet die het nu oplost (`resolveLayout`): een blok bewaart nooit Automatisch, dus een concept
// met Automatisch is gelijk aan een blok met de opzet die Automatisch kiest (Warden fase 3).
const layoutKey = (d: KrachtblokDraft, ctx: DraftContext): DraftLayout => (d.layout === 'auto' ? resolveLayout(d, ctx) ?? 'auto' : d.layout);

export const sameDraft = (a: KrachtblokDraft, b: KrachtblokDraft, ctx: DraftContext = {}): boolean =>
  a.aim === b.aim && a.days === b.days && a.minutes === b.minutes && a.weeks === b.weeks
  && JSON.stringify(sortedLevels(a.levels)) === JSON.stringify(sortedLevels(b.levels))
  && (a.layout === b.layout || layoutKey(a, ctx) === layoutKey(b, ctx));

// Verandert het concept iets aan het blok van nu? Ook als de startstand iets bijstelde: een blok van 1 of 6 keer opent
// op 2 of 5, en Akkoord slaat dat aantal op (R18).
export function conceptDiffers(args: { concept: WizardConcept; initial: WizardConcept; ctx?: DraftContext }): boolean {
  const { concept, initial, ctx } = args;
  return !sameDraft(concept.draft, initial.draft, ctx) || concept.blockChoice === 'new' || initial.adjusted === true;
}

// Staat Akkoord aan (E3.6)? Zonder lopend blok is het altijd een nieuw blok; met een lopend blok alleen als het concept
// iets verandert. "Dit blok aanpassen" kiezen zonder iets aan te passen verandert niets.
export const acceptOn = (args: { concept: WizardConcept | undefined; initial: WizardConcept; ctx?: DraftContext; running: boolean }): boolean =>
  Boolean(args.concept) && (!args.running || conceptDiffers({ concept: args.concept as WizardConcept, initial: args.initial, ...(args.ctx ? { ctx: args.ctx } : {}) }));

// Het concept in het geheugen, met het blok waar het bij hoort (`conceptBase`).
export interface HeldConcept { concept: WizardConcept; base: string }

// Wat er met het concept in sessionStorage gebeurt. Alleen een concept van het blok van nu wordt bewaard: na Akkoord is
// er een ander blok (of hetzelfde blok met een andere opzet), en een concept van daarvoor hoort daar niet bij.
export function conceptStore(held: HeldConcept | undefined, base: string, differs: boolean): 'save' | 'clear' | 'none' {
  if (!held || held.base !== base) return 'none';
  return differs ? 'save' : 'clear';
}

// Het concept uit sessionStorage. Alleen een bekende vorm telt; al het andere is "geen concept".
export function parseConcept(raw: string | null | undefined): WizardConcept | undefined {
  if (!raw) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as Record<string, unknown>;
  const d = v.draft as Record<string, unknown> | undefined;
  if (!d || typeof d !== 'object') return undefined;
  const aim = readStrengthAim(d.aim);
  if (!aim) return undefined;
  if (typeof d.days !== 'number' || d.days < MIN_DAYS || d.days > MAX_DAYS || !Number.isInteger(d.days)) return undefined;
  if (!(DRAFT_MINUTES as readonly unknown[]).includes(d.minutes) || !(DRAFT_WEEKS as readonly unknown[]).includes(d.weeks)) return undefined;
  const layout = d.layout === 'keep' ? 'keep' : asBlockLayout(d.layout);
  if (!layout) return undefined;
  const levels = cleanFocusLevels(d.levels) ?? {};
  const notes = Array.isArray(v.notes) ? v.notes.filter((n): n is string => typeof n === 'string').slice(0, 6) : [];
  const blockChoice = v.blockChoice === 'adjust' || v.blockChoice === 'new' ? v.blockChoice : undefined;
  return { draft: { aim, days: d.days, layout, minutes: d.minutes as number, weeks: d.weeks as number, levels }, notes, ...(blockChoice ? { blockChoice } : {}) };
}

// --- wat de regel van buiten nodig heeft -----------------------------------

// De beenzware loop- en tochtdagen van de week van vandaag, als dagen van de week (0 is maandag): wat nog gepland staat.
// Een gemiste of optionele sessie telt niet. Het is de week van nu, niet een voorspelling.
export function runDaysOfWeek(args: {
  planned: readonly Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'status'>[];
  templates: readonly SessionTemplate[];
  today: string;
}): RunDay[] {
  const monday = mondayOfWeek(args.today);
  const end = addDays(monday, 6);
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const out = new Map<number, RunDay>();
  for (const s of args.planned) {
    if (s.scheduledDate < monday || s.scheduledDate > end || s.status === 'skipped' || s.status === 'optional') continue;
    const template = byId.get(s.templateId);
    const other = template ? otherOfTemplate(template, false) : undefined;
    if (!other || (other.kind !== 'loop' && other.kind !== 'tocht') || other.legLoad !== 1) continue;
    const weekday = isoWeekday(s.scheduledDate) - 1;
    if (!out.has(weekday)) out.set(weekday, { weekday, kind: other.kind === 'tocht' ? 'tocht' : 'lang' });
  }
  return [...out.values()].sort((a, b) => a.weekday - b.weekday);
}

// De dagen van de eerste voorspelde week (0 is maandag) waar de planner geen krachttraining bij zet: er staat al een andere training
// en die dag heeft geen dagbudget, of je wilt nooit twee trainingen op een dag. Dezelfde toets als
// scheduler.ts#dayHasRoomFor, zodat de wizard geen week belooft die de planner niet kan plaatsen (I-362: een derde
// Full body kwam nooit in de planning). Een blok bereikt de planning vanaf week +2 (startDate is vandaag), dus die
// week telt, niet de week van vandaag (I-379). Staat er in week +2 nog niets, dan blijft de week van vandaag de
// beste gok.
const WEEKDAY_KEYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export function busyDaysOfWeek(args: {
  planned: readonly Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'status'>[];
  templates: readonly SessionTemplate[];
  today: string;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
}): number[] {
  const ahead = addDays(mondayOfWeek(args.today), 14);
  const aheadEnd = addDays(ahead, 6);
  const hasAhead = args.planned.some((s) => s.scheduledDate >= ahead && s.scheduledDate <= aheadEnd && s.status !== 'skipped' && s.status !== 'optional');
  const monday = hasAhead ? ahead : mondayOfWeek(args.today);
  const end = addDays(monday, 6);
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const out = new Set<number>();
  for (const s of args.planned) {
    if (s.scheduledDate < monday || s.scheduledDate > end || s.status === 'skipped' || s.status === 'optional') continue;
    const template = byId.get(s.templateId);
    if (!template || isStrengthTemplate(template)) continue;
    const weekday = isoWeekday(s.scheduledDate) - 1;
    if (args.sameDayPairingPreference !== 'never' && countedBudget(args.dailyTimeBudget, WEEKDAY_KEYS[weekday])) continue;
    out.add(weekday);
  }
  return [...out].sort((a, b) => a - b);
}

// De context van het concept: loopdagen, fase van je doel en de instellingen (zonder: het advies).
export function wizardContext(args: { model: StrengthSettings | undefined; runs: readonly RunDay[]; busyDays?: readonly number[]; program?: Program | null; today: string }): DraftContext {
  const s = resolveStrengthSettings(args.model);
  const phaseId = args.program ? resolveProgramWeek(args.program, args.today)?.phase.id : undefined;
  return {
    runs: args.runs,
    ...(args.busyDays && args.busyDays.length > 0 ? { busyDays: args.busyDays } : {}),
    ...(phaseId ? { phaseId } : {}),
    focusPlaces: s.focusPlaces,
    setsPerSession: s.setsPerSession,
    spareLegs: s.spareLegs,
    fewerPlacesWhenRunning: s.fewerPlacesWhenRunning,
    repsFollowAim: s.repsFollowAim,
  };
}

// --- stap 1: het doel ------------------------------------------------------

export const AIM_BOTH_LINE = 'Wil je spieren én kracht? Kies Hypertrofie. De zware grote oefeningen zitten erin, op 6 tot 10 herhalingen.';

// Per doel een regel "Past bij jou als ..." en wat het doel doet met herhalingen en sets. De getallen komen uit
// aimPrescription.ts (herhalingen per soort oefening, AIM_MAX_SETS) en focusPlan.ts#LEVEL_SETS (Normaal, sets per week
// voor rug, borst en benen). Met "Herhalingen volgen je doel" uit blijven de herhalingen zoals nu; de sets blijven.
export const AIM_HELP: Record<StrengthAim, { fits: string; effect: string }> = {
  hypertrofie: {
    fits: 'Past bij jou als je spieren wilt opbouwen.',
    effect: 'Grote oefeningen, ook de zware, op 6 tot 10 herhalingen, kleine op 10 tot 15. Tot 5 sets per oefening, standaard 10 per week voor rug, borst en benen.',
  },
  kracht: {
    fits: 'Past bij jou als je sterker wilt worden op de zware lifts.',
    effect: 'De eerste grote oefening op 3 tot 6 herhalingen, de andere grote op 5 tot 8, kleine op 8 tot 12. Tot 5 sets per oefening, standaard 8 per week voor rug, borst en benen.',
  },
  lopen_bergen: {
    fits: 'Past bij jou als je veel loopt en sterk de berg op wilt.',
    effect: 'Benen, kuiten en romp voorop, kuit op 12 tot 20 herhalingen, grote oefeningen op 8 tot 12. Tot 5 sets per oefening. Borst blijft op peil.',
  },
  fitheid: {
    fits: 'Past bij jou als je kort wilt trainen en overal fit wilt blijven.',
    effect: 'Alles op 8 tot 12 herhalingen. Hoogstens 3 sets per oefening, standaard 6 per week voor rug, borst en benen.',
  },
};

// --- stap 2: trainingen ----------------------------------------------------

export const FIVE_DAYS_LINE = 'Vijf keer kracht naast je lopen is veel. Vier is het advies.';

// Vijf trainingen is alleen veel als de week ook zwaar loopt: met minstens één beenzware loopdag.
export const fiveDaysAdvice = (days: number, runs: readonly RunDay[]): string | undefined => (days >= 5 && legHeavyRunDays(runs) >= 1 ? FIVE_DAYS_LINE : undefined);

export const runLoadLine = (runs: readonly RunDay[], days: number): string | undefined => {
  const n = legHeavyRunDays(runs);
  return n >= 2 && days >= 2 ? `Je loopt ${n} keer zwaar. Eén beentraining wordt daarom licht.` : undefined;
};

const LAYOUT_TITLE: Record<BlockLayout, (days: number) => string> = {
  auto: () => 'Automatisch',
  full_body: (n) => `Full body, ${n} keer`,
  upper_lower: (n) => (n >= 5 ? 'Upper/lower, 2 keer, plus een dag zonder benen' : 'Upper/lower, 2 keer'),
  upper_lower_upper: () => 'Upper, lower, upper',
  upper_heavy: () => 'Upper, lower, upper, zonder benen',
};
// De uitkomst in gewone woorden, voor de zin "Nu: ..." onder Automatisch.
const LAYOUT_NOW: Record<BlockLayout, (days: number) => string> = {
  auto: () => '',
  full_body: (n) => `full body, ${n} keer`,
  upper_lower: (n) => (n >= 5 ? 'upper/lower, plus een dag zonder benen' : 'upper/lower, 2 keer'),
  upper_lower_upper: () => 'upper, lower, upper',
  upper_heavy: () => 'upper, lower, upper, zonder benen',
};

export interface LayoutRow {
  value: DraftLayout;
  title: string;
  sub: string;
  disabled?: boolean;
}

// De opzet die Automatisch nu kiest, gelezen uit de rekenregel (focusDayKinds), niet uit dayKindsFor (Warden fase 3).
export function automaticLayout(draft: KrachtblokDraft, ctx: DraftContext): BlockLayout {
  return layoutOfKinds(resolvedKinds(draftWeekInput({ ...draft, layout: 'auto' }, ctx)));
}

export function layoutRows(args: {
  draft: KrachtblokDraft;
  ctx: DraftContext;
  current: StrengthProgramStrategy | undefined;
  over: boolean;
  names: ReadonlyMap<string, string>;
}): LayoutRow[] {
  const { draft, ctx, names } = args;
  const running = args.current && !args.over ? args.current : undefined;
  const rows: LayoutRow[] = layoutsFor(draft.days).map((value) => ({
    value,
    title: LAYOUT_TITLE[value](draft.days),
    sub: value === 'auto' ? `Het advies. Nu: ${LAYOUT_NOW[automaticLayout(draft, ctx)](draft.days)}.` : '',
  }));
  if (running && !running.generated) {
    const ids = (running.sessionTemplateIds ?? []).filter((id) => names.has(id));
    const keep = keepAvailable(running, [...names.keys()], draft.days);
    rows.push({
      value: 'keep',
      title: 'Je huidige trainingen houden',
      sub: keep.ok ? ids.map((id) => names.get(id)).join(', ') : keep.reason,
      ...(keep.ok ? {} : { disabled: true }),
    });
  }
  return rows;
}

// Een ander aantal kan de gekozen rij laten vervallen: dan springt hij naar Automatisch, met één regel erbij.
export function settleLayout(draft: KrachtblokDraft, available: readonly DraftLayout[]): { layout: DraftLayout; note?: string } {
  if (available.includes(draft.layout)) return { layout: draft.layout };
  const was = draft.layout === 'keep' ? 'Je huidige trainingen houden' : LAYOUT_TITLE[draft.layout](draft.days);
  const named = draft.layout === 'keep' ? was : was.replace(/, \d keer$/, '');
  return { layout: 'auto', note: `Bij ${draft.days} keer past ${named} niet. Automatisch gekozen.` };
}

// --- stap 4: nadruk --------------------------------------------------------

const GROUP_LABEL: Record<FocusLevelGroup, string> = { rug: 'Rug', borst: 'Borst', schouders: 'Schouders', armen: 'Armen', benen: 'Benen', bil: 'Bil', kuit: 'Kuit', romp: 'Romp' };
export const groupLabel = (g: FocusLevelGroup): string => GROUP_LABEL[g];
export const LEVEL_LABEL: Record<FocusLevel, string> = { onderhouden: 'Onderhouden', normaal: 'Normaal', meer: 'Meer' };

export function planInput(draft: KrachtblokDraft, ctx: DraftContext, levels: FocusLevels = draft.levels): FocusPlanInput {
  const input = draftWeekInput({ ...draft, levels }, ctx);
  const r = legHeavyRunDays(ctx.runs ?? []);
  const base = focusPlanInput({
    aim: draft.aim,
    days: draft.days,
    minutes: draft.minutes,
    levels,
    legHeavyDays: r,
    phaseId: ctx.phaseId,
    places: ctx.focusPlaces,
    setsPerSession: ctx.setsPerSession,
    spareLegs: ctx.spareLegs,
    fewerPlacesWhenRunning: ctx.fewerPlacesWhenRunning,
    own: ctx.own,
    groupLevels: ctx.blockLevel ? groupLevelsFor(ctx.blockLevel) : undefined,
  });
  return { ...base, dayKinds: focusDayKinds({ ...base, ...(input.layout ? { layout: input.layout } : {}) }, r) };
}

export const nadrukPlan = (draft: KrachtblokDraft, ctx: DraftContext, levels: FocusLevels = draft.levels): FocusPlan => focusPlan(planInput(draft, ctx, levels));

// De tekst bij een keuze die niet kan.
function refusalText(reason: FocusRefusal, group: FocusLevelGroup, runs: number): string {
  switch (reason) {
    case 'lopen': return `Je loopt ${Math.max(2, runs)} keer zwaar. Je benen krijgen daar al genoeg van.`;
    case 'fase': return 'Niet in deze fase van je bergdoel.';
    case 'geen_meer': return group === 'kuit' ? 'Kuit heeft hier geen Meer.' : `Bij dit doel blijft ${GROUP_LABEL[group].toLowerCase()} op peil.`;
    case 'geen_onderhouden': return `${GROUP_LABEL[group]} staat al op het minimum.`;
    case 'een_dag': return oneDayText(group);
    default: return 'Geen plek meer.';
  }
}

export interface LevelOption { value: FocusLevel; label: string; disabled: boolean; reason?: string }

// Per groep de drie keuzes; een keuze die de rekenregel zou weigeren staat uit, met de reden. De rekenregel zelf beslist
// (focusPlan met die ene groep erbij), zodat het scherm nooit een keuze toont die niet past (E3.10).
export function levelOptions(draft: KrachtblokDraft, ctx: DraftContext, group: FocusLevelGroup): LevelOption[] {
  const runs = legHeavyRunDays(ctx.runs ?? []);
  const current = draft.levels[group] ?? 'normaal';
  return FOCUS_LEVELS.map((value) => {
    const option: LevelOption = { value, label: LEVEL_LABEL[value], disabled: false };
    if (value === current || value === 'normaal') return option;
    const plan = nadrukPlan(draft, ctx, { ...draft.levels, [group]: value });
    const own = plan.refused.find((r) => r.group === group);
    const lost = FOCUS_LEVEL_GROUPS.some((g) => g !== group && draft.levels[g] === 'meer' && plan.levels[g] !== 'meer');
    if (own) return { ...option, disabled: true, reason: refusalText(own.reason, group, runs) };
    if (lost) return { ...option, disabled: true, reason: 'Geen plek meer.' };
    return option;
  });
}

// Een keuze die niet meer past (een kortere training, een ander aantal) gaat zichtbaar naar Normaal, met een regel.
export function settleLevels(draft: KrachtblokDraft, ctx: DraftContext): { levels: FocusLevels; notes: string[] } {
  const plan = nadrukPlan(draft, ctx);
  const runs = legHeavyRunDays(ctx.runs ?? []);
  const levels: FocusLevels = { ...draft.levels };
  const notes: string[] = [];
  for (const g of FOCUS_LEVEL_GROUPS) {
    if (draft.levels[g] === 'meer' && plan.levels[g] !== 'meer') {
      const why = plan.refused.find((r) => r.group === g);
      levels[g] = 'normaal';
      notes.push(`${GROUP_LABEL[g]} past niet meer op Meer en staat op Normaal. ${why ? refusalText(why.reason, g, runs) : ''}`.trim());
    }
    if (draft.levels[g] === 'onderhouden' && plan.levels[g] !== 'onderhouden') {
      levels[g] = 'normaal';
      notes.push(`${GROUP_LABEL[g]} heeft bij dit doel geen Onderhouden en staat op Normaal.`);
    }
  }
  return { levels: cleanFocusLevels(levels) ?? {}, notes };
}

const word = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface PlacesView {
  places: number;
  used: number;
  // "Met 3 trainingen van 75 minuten is er ruimte voor nadruk op 2 spiergroepen."
  line: string;
  // "1 van 2 plekken gebruikt"; leeg zonder plekken.
  usedText: string;
  full: boolean;
  // De drie regels eronder, alleen als ze gelden.
  fullLine?: string;
  moreDays: boolean;
  gainLine?: string;
  threeLine?: string;
  aimLine?: string;
}

export const THREE_MORE_LINE = 'Drie groepen op Meer is veel. De meeste mensen kiezen er twee.';
export const TEN_SETS_LINE = '6 sets houdt je spieren vast en laat ze langzaam groeien. Rond 10 sets haal je het meeste uit je tijd.';

export function placesView(draft: KrachtblokDraft, ctx: DraftContext): PlacesView {
  const plan = nadrukPlan(draft, ctx);
  const { places, used } = plan;
  const where = `${word(draft.days, 'training', 'trainingen')} van ${draft.minutes} minuten`;
  const line = places > 0
    ? `Met ${where} is er ruimte voor nadruk op ${word(places, 'spiergroep', 'spiergroepen')}.`
    : `Bij ${where} is er geen ruimte voor extra nadruk. Train langer of vaker, of zet een groep op Onderhouden.`;
  const full = places > 0 && used >= places;
  // Een groep op Onderhouden maakt ruimte: zonder die keuzes was er een plek minder (R: "Borst op Onderhouden ...").
  const keepers = FOCUS_LEVEL_GROUPS.filter((g) => draft.levels[g] === 'onderhouden');
  const reset: FocusLevels = Object.fromEntries(Object.entries(draft.levels).map(([g, l]) => [g, l === 'onderhouden' ? 'normaal' : l]));
  const without = focusPlaces(planInput(draft, ctx, reset));
  const gainLine = keepers.length > 0 && places > without && places <= 3
    ? `${GROUP_LABEL[keepers[0]]} op Onderhouden maakt ruimte: je hebt nu ${word(places, 'plek', 'plekken')}.`
    : undefined;
  const preview = draftPreview(draft, ctx);
  const aimLine = draft.aim === 'hypertrofie' && preview.lines.some((l) => l.sets >= 6 && l.sets < 10) ? TEN_SETS_LINE : undefined;
  return {
    places,
    used,
    line,
    usedText: places > 0 ? `${used} van ${places} ${places === 1 ? 'plek' : 'plekken'} gebruikt` : '',
    full,
    ...(full ? { fullLine: 'Geen plek meer. Zet een groep op Onderhouden of train een keer vaker.' } : {}),
    moreDays: full && draft.days < MAX_DAYS,
    ...(gainLine ? { gainLine } : {}),
    ...(used >= 3 && draft.days === 4 ? { threeLine: THREE_MORE_LINE } : {}),
    ...(aimLine ? { aimLine } : {}),
  };
}

export const NADRUK_EXPLAIN = 'Meer zet die oefeningen vooraan en geeft ze anderhalf keer zoveel sets. Onderhouden maakt ruimte voor nadruk ergens anders. Er komt geen training bij.';
export const NADRUK_HONEST = 'Dit is een gangbare verdeling, geen bewezen drempel.';
export const NADRUK_EXACT = 'Liever exact per spier? Dat doe je na Akkoord in Week per spier.';

// Een training meer: Automatisch, zodat de opzet bij het nieuwe aantal past (R21).
export const moreDaysDraft = (draft: KrachtblokDraft): KrachtblokDraft => ({ ...draft, days: Math.min(MAX_DAYS, draft.days + 1), layout: 'auto' });

// --- de echte opkomst (I-385) ---------------------------------------------

// Hoe vaak je de laatste weken echt kracht trainde: per week het aantal trainingen met harde sets, de mediaan over de
// weken met zo'n training binnen de laatste vier kalenderweken voor deze week (dezelfde weken als muscleBudget.ts#
// currentLevel). Zonder zo'n week: undefined, en dan geen advies.
export function strengthAttendance(logs: readonly SessionLog[], today: string): number | undefined {
  const thisWeek = mondayOfWeek(today);
  const first = addDays(thisWeek, -28);
  const perWeek = new Map<string, number>();
  for (const log of logs) {
    if (!muscleVolumeOfLog(log).counted) continue;
    const w = mondayOfWeek(log.completedDate);
    if (w < first || w >= thisWeek) continue;
    perWeek.set(w, (perWeek.get(w) ?? 0) + 1);
  }
  const counts = [...perWeek.values()].sort((a, b) => a - b);
  if (counts.length === 0) return undefined;
  const mid = Math.floor(counts.length / 2);
  return counts.length % 2 === 1 ? counts[mid] : (counts[mid - 1] + counts[mid]) / 2;
}

// Het advies bij stap 2, alleen als je minder trainde dan je kiest. Alleen tekst: het aantal blijft wat jij kiest, en
// je doel blijft je doel.
export function attendanceAdvice(days: number, attendance: number | undefined): string | undefined {
  if (attendance === undefined || attendance >= days) return undefined;
  const n = Math.round(attendance);
  const did = `Je trainde de laatste weken ${String(attendance).replace('.', ',')} keer per week kracht.`;
  if (n >= days) return undefined;
  return n < MIN_DAYS ? `${did} Advies: ${MIN_DAYS} keer, het minste dat een blok kent.` : `${did} Advies: ${n} keer. Meer kan in een volgend blok.`;
}

// De regel onder de minuten (stap Tijd): hoeveel oefeningen, en als de week korter vol is dan de gekozen minuten ook
// hoe lang de langste training echt duurt, zodat meer minuten niet meer belooft dan de regel maakt (I-343).
export function minutesLine(days: readonly { slots: readonly unknown[]; minutes: number }[], minutes: number): string {
  const counts = days.map((d) => d.slots.length);
  if (counts.length === 0) return '';
  const lo = Math.min(...counts);
  const hi = Math.max(...counts);
  const longest = Math.round(Math.max(...days.map((d) => d.minutes)));
  const first = `In ${minutes} minuten doe je ${lo === hi ? lo : `${lo} tot ${hi}`} ${hi === 1 ? 'oefening' : 'oefeningen'}.`;
  return longest < minutes - LONGEST_SLACK ? `${first} Je langste training duurt ongeveer ${longest} minuten.` : first;
}
const LONGEST_SLACK = 10;


// --- het overzicht van stap 5 (I-431) --------------------------------------
// Het hele blok voor Akkoord, gelezen uit de trainingen van het voorstel: één plek, één telling. Een set is een set
// (besluit 2026-12-13-een-telwijze-voor-sets.md, `prescribedSets`), en de sets per spier zijn dezelfde `slotValue` waar
// `draftPreview` zijn regels uit optelt (de test legt ze naast elkaar). Alleen lezen: niets hier schrijft.

const UPPER_MUSCLES: ReadonlySet<MuscleGroup> = new Set<MuscleGroup>(['chest', 'lats', 'upper_back', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms', 'traps']);
const LOWER_MUSCLES: ReadonlySet<MuscleGroup> = new Set<MuscleGroup>(['quadriceps', 'hamstrings', 'glutes', 'calves', 'tibialis', 'hip_abductors', 'hip_adductors', 'lower_back']);

const setsText = (n: number): string => `${n} ${n === 1 ? 'set' : 'sets'}`;
const trainingsText = (n: number): string => `${n} ${n === 1 ? 'training' : 'trainingen'}`;

// Boven of onder: waar een oefening zijn werk doet (wat zwaarder weegt, `slotValue`). Romp telt in geen van beide.
function regionOfSlot(slot: ExercisePrescription): 'upper' | 'lower' | undefined {
  const value = slotValue(slot);
  let upper = 0;
  let lower = 0;
  for (const m of UPPER_MUSCLES) upper += value[m];
  for (const m of LOWER_MUSCLES) lower += value[m];
  if (upper <= 0 && lower <= 0) return undefined;
  return upper >= lower ? 'upper' : 'lower';
}

export interface OverviewExercise { id: string; name: string; sets: number; reps: string }

export interface OverviewTraining {
  id: string;
  name: string;
  // "Upper", "Lower licht": het woord van de dagsoort; leeg bij een blok dat je houdt (geen dagsoort bekend).
  kind?: string;
  minutes: number;
  sets: number;
  // Alleen bij opbouw: de sets van week 1, als dat minder is dan het volle blok.
  week1Sets?: number;
  // "13 sets, 58 min".
  totalLine: string;
  // "Week 1: 8 sets." Alleen bij opbouw; staat voor het volle blok.
  week1Line?: string;
  exercises: OverviewExercise[];
}

export interface OverviewRegions {
  upperDays: number;
  lowerDays: number;
  upperSets: number;
  lowerSets: number;
  daysLine: string;
  setsLine: string;
  // Alleen als een training zowel boven als onder telt.
  fullBodyLine?: string;
}

export interface OverviewView {
  trainings: OverviewTraining[];
  // Zonder: een blok dat je houdt kent zijn dagsoorten niet.
  regions?: OverviewRegions;
  totalSets: number;
}

export const FULL_BODY_LINE = 'Heel lichaam telt voor boven en onder.';

export function overviewView(args: {
  templates: readonly SessionTemplate[];
  // De dagsoorten van het voorstel in dezelfde volgorde als `templates` (preview.week.days); zonder bij "houden".
  kinds?: readonly DayKind[];
  // De verhouding per spier in week 1 van de opbouw (`rampWeek().ratio`); zonder: geen opbouw.
  ratio?: Budget;
  // I-430: de grens per training in week 1 (`rampWeek` met `rampTrainingCap`); zonder: alleen het deel per spier.
  cap?: number;
}): OverviewView {
  const { templates, kinds, ratio, cap } = args;
  const known = kinds && kinds.length === templates.length ? kinds : undefined;
  let upperSets = 0;
  let lowerSets = 0;
  const trainings = templates.map((t, i): OverviewTraining => {
    const slots = t.exercises ?? [];
    const sets = slots.reduce((n, s) => n + prescribedSets(s), 0);
    const minutes = t.durationVariants.full;
    const first = ratio ? setsOf(rampSlots(slots, ratio, cap)) : sets;
    for (const s of slots) {
      const region = regionOfSlot(s);
      if (region === 'upper') upperSets += prescribedSets(s);
      else if (region === 'lower') lowerSets += prescribedSets(s);
    }
    const week1 = first < sets ? first : undefined;
    return {
      id: t.id,
      name: t.name,
      ...(known ? { kind: DAY_KINDS[known[i]].label } : {}),
      minutes,
      sets,
      ...(week1 !== undefined ? { week1Sets: week1, week1Line: `Week 1: ${setsText(week1)}.` } : {}),
      totalLine: `${setsText(sets)}, ${minutes} min`,
      exercises: slots.map((s) => ({ id: s.id, name: s.exerciseName, sets: prescribedSets(s), reps: s.reps })),
    };
  });
  const totalSets = trainings.reduce((n, t) => n + t.sets, 0);
  if (!known) return { trainings, totalSets };
  const days = regionDays(known);
  const both = known.some((k) => DAY_KINDS[k].upper && DAY_KINDS[k].legs !== 'geen');
  return {
    trainings,
    totalSets,
    regions: {
      upperDays: days.upper,
      lowerDays: days.lower,
      upperSets,
      lowerSets,
      daysLine: `Boven ${trainingsText(days.upper)}, onder ${trainingsText(days.lower)}.`,
      setsLine: `Sets per week: ${upperSets} boven, ${lowerSets} onder.`,
      ...(both ? { fullBodyLine: FULL_BODY_LINE } : {}),
    },
  };
}
