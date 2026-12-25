import { focusDayKinds, focusPlaces, focusPlan, focusPlanInput, groupLevelsFor, oneDayText, type FocusPlan, type FocusPlanInput, type FocusRefusal } from '../focusPlan';
import { draftPreview, draftWeekInput, type DraftContext, type StrengthBlockDraft } from '../strengthBlockDraft';
import { FOCUS_LEVEL_GROUPS, FOCUS_LEVELS, cleanFocusLevels, type FocusLevel, type FocusLevelGroup, type FocusLevels } from '../strengthSettings/focusLevels';
import { legHeavyRunDays } from '../weekFromRules';
import { MAX_DAYS } from './wizardTrainings';

const GROUP_LABEL: Record<FocusLevelGroup, string> = { rug: 'Rug', borst: 'Borst', schouders: 'Schouders', armen: 'Armen', benen: 'Benen', bil: 'Bil', kuit: 'Kuit', romp: 'Romp' };
export const groupLabel = (g: FocusLevelGroup): string => GROUP_LABEL[g];
const LEVEL_LABEL: Record<FocusLevel, string> = { onderhouden: 'Onderhouden', normaal: 'Normaal', meer: 'Meer' };

function planInput(draft: StrengthBlockDraft, ctx: DraftContext, levels: FocusLevels = draft.levels): FocusPlanInput {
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

export const draftFocusPlan = (draft: StrengthBlockDraft, ctx: DraftContext, levels: FocusLevels = draft.levels): FocusPlan => focusPlan(planInput(draft, ctx, levels));

// The text with a choice that is not possible.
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

/**
 * The three choices per group; one that the rule would refuse is off, with the reason. The rule itself decides
 * (focusPlan with that one group added), so the screen never shows a choice that does not fit.
 */
export function levelOptions(draft: StrengthBlockDraft, ctx: DraftContext, group: FocusLevelGroup): LevelOption[] {
  const runs = legHeavyRunDays(ctx.runs ?? []);
  const current = draft.levels[group] ?? 'normaal';
  return FOCUS_LEVELS.map((value) => {
    const option: LevelOption = { value, label: LEVEL_LABEL[value], disabled: false };
    if (value === current || value === 'normaal') return option;
    const plan = draftFocusPlan(draft, ctx, { ...draft.levels, [group]: value });
    const own = plan.refused.find((r) => r.group === group);
    const lost = FOCUS_LEVEL_GROUPS.some((g) => g !== group && draft.levels[g] === 'meer' && plan.levels[g] !== 'meer');
    if (own) return { ...option, disabled: true, reason: refusalText(own.reason, group, runs) };
    if (lost) return { ...option, disabled: true, reason: 'Geen plek meer.' };
    return option;
  });
}

/** A choice that no longer fits (a shorter training, another number) goes to Normaal, with a line about it. */
export function settleLevels(draft: StrengthBlockDraft, ctx: DraftContext): { levels: FocusLevels; notes: string[] } {
  const plan = draftFocusPlan(draft, ctx);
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
  /** "Met 3 trainingen van 75 minuten is er ruimte voor nadruk op 2 spiergroepen." */
  line: string;
  /** "1 van 2 plekken gebruikt"; empty without places. */
  usedText: string;
  full: boolean;
  /** The lines below it, only when they hold. */
  fullLine?: string;
  moreDays: boolean;
  gainLine?: string;
  threeLine?: string;
  aimLine?: string;
}

export const THREE_MORE_LINE = 'Drie groepen op Meer is veel. De meeste mensen kiezen er twee.';
export const TEN_SETS_LINE = '6 sets houdt je spieren vast en laat ze langzaam groeien. Rond 10 sets haal je het meeste uit je tijd.';

/** `more`: whether one training more fits in the week. Without it no line asks for one. */
export function placesView(draft: StrengthBlockDraft, ctx: DraftContext, more = true): PlacesView {
  const plan = draftFocusPlan(draft, ctx);
  const { places, used } = plan;
  const where = `${word(draft.days, 'training', 'trainingen')} van ${draft.minutes} minuten`;
  const line = places > 0
    ? `Met ${where} is er ruimte voor nadruk op ${word(places, 'spiergroep', 'spiergroepen')}.`
    : `Bij ${where} is er geen ruimte voor extra nadruk. Train ${more ? 'langer of vaker' : 'langer'}, of zet een groep op Onderhouden.`;
  const full = places > 0 && used >= places;
  // A group on Onderhouden makes room: without those choices there was a place less.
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
    ...(full ? { fullLine: more ? 'Geen plek meer. Zet een groep op Onderhouden of train een keer vaker.' : 'Geen plek meer. Zet een groep op Onderhouden.' } : {}),
    moreDays: more && full && draft.days < MAX_DAYS,
    ...(gainLine ? { gainLine } : {}),
    ...(used >= 3 && draft.days === 4 ? { threeLine: THREE_MORE_LINE } : {}),
    ...(aimLine ? { aimLine } : {}),
  };
}

export const FOCUS_EXPLAIN = 'Meer zet die oefeningen vooraan en geeft ze anderhalf keer zoveel sets. Onderhouden maakt ruimte voor nadruk ergens anders. Er komt geen training bij.';
export const FOCUS_HONEST = 'Dit is een gangbare verdeling, geen bewezen drempel.';
export const FOCUS_EXACT = 'Liever exact per spier? Dat doe je na Akkoord in Week per spier.';

/** One training more: Automatisch, so the layout fits the new number. */
export const moreDaysDraft = (draft: StrengthBlockDraft): StrengthBlockDraft => ({ ...draft, days: Math.min(MAX_DAYS, draft.days + 1), layout: 'auto' });
