import type { StrengthProgramStrategy } from '../../../../models/strengthProgram';
import type { SessionLog } from '../../../../models/training';
import { muscleVolumeOfLog } from '../../muscles/muscleVolume';
import { addDays, mondayOfWeek } from '../../../../utils/dates';
import { legMomentText } from '../../../../text/legMoment';
import { strengthBlockText } from '../../../../text/strengthBlock';
import { DAY_KINDS, halfDays, layoutOfKinds, regionDays, type DayKind } from '../blockLayout';
import { draftKinds, keepAvailable, type DraftContext, type DraftLayout, type StrengthBlockDraft } from '../strengthBlockDraft';
import { layoutsFor, legHeavyRunDays, type BlockLayout, type RunDay } from '../weekFromRules';

/** The least the page advises; a block is once a week only when a second training has no day. */
export const MIN_DAYS = 2;
export const MAX_DAYS = 5;

export const FIVE_DAYS_LINE = 'Vijf keer kracht naast je lopen is veel. Vier is het advies.';

/** Five trainings are only a lot when the week also has at least one running day that is heavy for the legs. */
export const fiveDaysAdvice = (days: number, runs: readonly RunDay[]): string | undefined => (days >= 5 && legHeavyRunDays(runs) >= 1 ? FIVE_DAYS_LINE : undefined);

/** What two or more heavy running days do to the leg days of this week, read from the days the rule really made. */
export const runLoadLine = (runs: readonly RunDay[], kinds: readonly DayKind[]): string | undefined => {
  const n = legHeavyRunDays(runs);
  if (n < 2) return undefined;
  const legs = kinds.map((k) => DAY_KINDS[k].legs).filter((l) => l !== 'geen');
  if (legs.length === 1) return legMomentText.oneLegDay(n);
  return legs.includes('licht') ? legMomentText.lightLegDay(n) : undefined;
};

const LAYOUT_TITLE: Record<BlockLayout, (days: number) => string> = {
  auto: () => 'Automatisch',
  full_body: (n) => `Full body, ${n} keer`,
  upper_lower: (n) => (n >= 5 ? 'Upper/lower, 2 keer, plus een dag zonder benen' : 'Upper/lower, 2 keer'),
  upper_lower_upper: () => 'Upper, lower, upper',
  upper_heavy: () => 'Upper, lower, upper, zonder benen',
  push_pull_lower: (n) => (n >= 5 ? strengthBlockText.layout.upperLowerPushPullLower : strengthBlockText.layout.pushPullLower),
};
// The result in plain words, for the sentence "Nu: ..." below Automatisch.
const LAYOUT_NOW: Record<BlockLayout, (days: number) => string> = {
  auto: () => '',
  full_body: (n) => `full body, ${n} keer`,
  upper_lower: (n) => (n >= 5 ? 'upper/lower, plus een dag zonder benen' : 'upper/lower, 2 keer'),
  upper_lower_upper: () => 'upper, lower, upper',
  upper_heavy: () => 'upper, lower, upper, zonder benen',
  push_pull_lower: (n) => LAYOUT_TITLE.push_pull_lower(n).toLowerCase(),
};

/**
 * How often a layout trains your upper body and your legs, so you can compare the rows. With push and pull days the
 * upper body counts per half, because chest and back then each have days of their own.
 */
function layoutFrequency(kinds: readonly DayKind[]): string {
  const upper = halfDays(kinds, 'both');
  const legs = regionDays(kinds).lower;
  return upper === legs ? strengthBlockText.layout.even(upper) : strengthBlockText.layout.uneven(upper, legs);
}

export interface LayoutRow {
  value: DraftLayout;
  title: string;
  sub: string;
  disabled?: boolean;
}

// Read from the rule itself (focusDayKinds) and not from dayKindsFor, which does not know the levels.
export function automaticLayout(draft: StrengthBlockDraft, ctx: DraftContext): BlockLayout {
  return layoutOfKinds(draftKinds({ ...draft, layout: 'auto' }, ctx));
}

export function layoutRows(args: {
  draft: StrengthBlockDraft;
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
    sub: value === 'auto'
      ? `Het advies. Nu: ${LAYOUT_NOW[automaticLayout(draft, ctx)](draft.days)}.`
      : layoutFrequency(draftKinds({ ...draft, layout: value }, ctx)),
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

/** Another number can make the chosen row disappear: then it jumps to Automatisch, with one line about it. */
export function settleLayout(draft: StrengthBlockDraft, available: readonly DraftLayout[]): { layout: DraftLayout; note?: string } {
  if (available.includes(draft.layout)) return { layout: draft.layout };
  const named = draft.layout === 'keep' ? '' : LAYOUT_TITLE[draft.layout](draft.days).replace(/, \d keer$/, '');
  const note = draft.layout === 'keep'
    ? `Bij ${draft.days} keer passen je eigen trainingen niet. De app maakt nieuwe trainingen.`
    : `Bij ${draft.days} keer past ${named} niet. Automatisch gekozen.`;
  return { layout: 'auto', note };
}

/**
 * How often you really trained strength: the trainings with hard sets per week, and the median over the weeks with
 * such a training within the last four calendar weeks before this week. Undefined without such a week, and then there
 * is no advice.
 */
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

/** Only when you trained less than you choose. Only text: the number stays what you choose. */
export function attendanceAdvice(days: number, attendance: number | undefined): string | undefined {
  if (attendance === undefined || attendance >= days) return undefined;
  const n = Math.round(attendance);
  const did = `Je trainde de laatste weken ${String(attendance).replace('.', ',')} keer per week kracht.`;
  if (n >= days) return undefined;
  return n < MIN_DAYS ? `${did} Advies: ${MIN_DAYS} keer, het minimum voor een blok dat werkt.` : `${did} Advies: ${n} keer. Meer kan in een volgend blok.`;
}

/**
 * The line below the minutes: how many exercises, and when the week is full sooner than the chosen minutes also how
 * long the longest training really takes, so more minutes do not promise more than the rule makes.
 */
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
