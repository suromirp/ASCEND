// The pages of the review below the sky, and the card on it. They only draw what blockStory.ts says; the screen around
// them is a Stage.
import type { DonePage, FocusPage, OthersPage, ReachedPage, StoryFigure, StoryRow, StoryTone } from '../../../engine/forge/program/blockStory';
import { blockReviewText as text } from '../../../text/blockReview';
import { formatDateNL, todayISO, weekdayLongNL } from '../../../utils/dates';
import { keepName, keepNumbers } from '../../../utils/keepTogether';
import type { IconName } from '../../core/icons';
import { HeroCard } from '../../core/stage/HeroCard';
import { LineChart } from '../../core/stage/LineChart';
import { FactRow, RowValue } from '../../core/stage/rows';
import { DataTile, HalfTiles, ListTile, NoteTile, ValueTile } from '../../core/stage/tiles';
import { StatusPill } from '../../core/ui';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const Notes = ({ lines }: { lines: readonly string[] }) => <>{lines.map((l) => <NoteTile key={l}>{keepNumbers(l)}</NoteTile>)}</>;

export const DoneHero = ({ page }: { page: DonePage }) => <HeroCard label={page.label} value={page.figure} caption={page.caption && keepNumbers(page.caption)} />;

export function DoneFacts({ page }: { page: DonePage }) {
  return (
    <>
      {page.bars && <DataTile title={text.done.chart} caption={text.done.chartKey}><SetBars bars={page.bars} /></DataTile>}
      {page.halves && <HalfTiles>{[<ValueTile key="sets" {...page.halves[0]} />, <ValueTile key="weeks" {...page.halves[1]} />]}</HalfTiles>}
      <Notes lines={page.notes} />
    </>
  );
}

// The box is what was planned, the bar what was done. A long block has narrower bars and a number under every other one.
function SetBars({ bars }: { bars: NonNullable<DonePage['bars']> }) {
  const max = Math.max(1, ...bars.flatMap((b) => [b.done, b.planned]));
  const share = (n: number) => `${(n / max) * 100}%`;
  const [narrow, sparse] = [bars.length > 10, bars.length > 14];
  return (
    <div role="img" aria-label={bars.map((b) => b.aria).join('. ')}>
      <div aria-hidden="true" className={`mx-chart-in flex ${narrow ? 'gap-1' : 'gap-2'}`}>
        {bars.map((b, i) => (
          <span key={b.label} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <span className="relative h-20 w-full min-[390px]:h-24">
              {[{ n: b.planned, color: 'var(--color-track)' }, { n: b.done, color: 'var(--color-chart-strength)' }].map((s) => (
                <span key={s.color} className={`absolute inset-x-0 bottom-0 ${narrow ? 'rounded-sm' : 'rounded-md'}`} style={{ height: share(s.n), background: s.color }} />
              ))}
            </span>
            <span className="whitespace-nowrap text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{sparse && i % 2 === 1 ? '\u00a0' : b.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export const FocusHero = ({ page }: { page: FocusPage }) => <HeroCard {...(page.name ? { label: page.name } : {})} value={page.figure} caption={keepNumbers(page.line)} />;

export function FocusFacts({ page }: { page: FocusPage }) {
  const { chart } = page;
  return (
    <>
      {chart && (
        <DataTile title={chart.title} caption={chart.caption && keepNumbers(chart.caption)}>
          <LineChart label={chart.aria} sport="strength" values={chart.values} startLabel={keepNumbers(chart.from)} endLabel={keepNumbers(chart.to)} axis={{ start: chart.start, end: chart.end }} />
        </DataTile>
      )}
      {page.tally && <ListTile><FactRow {...(page.allUp ? { icon: 'vinkje' as const } : {})} title={keepNumbers(page.tally)} /></ListTile>}
      <Notes lines={[...page.notes, text.honest]} />
    </>
  );
}

export const OthersHero = ({ page }: { page: OthersPage }) => <HeroCard value={page.counts ? { counts: page.counts } : { state: text.others.unmeasured }} caption={keepNumbers(page.caption)} />;

const DIRECTION: Record<StoryTone, IconName | undefined> = { up: 'omhoog', same: 'min', down: 'gedaald', none: undefined };

function Figure({ figure, tone }: { figure: StoryFigure; tone: StoryTone }) {
  if ('state' in figure) return <StatusPill tone="neutral">{figure.state}</StatusPill>;
  const look = { icon: DIRECTION[tone], warn: tone === 'down' };
  return 'word' in figure ? <RowValue word={figure.word} {...look} /> : <RowValue value={figure.number} unit={figure.unit} {...look} />;
}

// Without a result the line is about the measuring, so the exercise says nothing.
const rowLine = (r: StoryRow) => keepNumbers(r.name && r.tone !== 'none' ? `${keepName(r.name)}: ${lowerFirst(r.line)}` : r.line);

export function OtherFacts({ page }: { page: OthersPage }) {
  return (
    <>
      <ListTile>{page.rows.map((r) => <FactRow key={r.group} title={r.label} sub={rowLine(r)} end={<Figure figure={r.figure} tone={r.tone} />} />)}</ListTile>
      <Notes lines={[...page.notes, text.honest]} />
    </>
  );
}

export const ReachedHero = ({ page: { first } }: { page: ReachedPage }) => <HeroCard label={keepNumbers(first.date)} value={{ sentence: first.words }} {...(first.detail ? { caption: keepNumbers(first.detail) } : {})} />;

export function ReachedFacts({ page }: { page: ReachedPage }) {
  if (page.rest.length === 0) return null;
  return <ListTile>{page.rest.map((r) => <FactRow key={r.words} icon="vinkje" tone="reached" title={keepNumbers(r.words)} sub={keepNumbers(r.date)} />)}</ListTile>;
}

/** What stands after Akkoord. `from` only when the block starts later than today, `light` the switch that was on: a light week, or the calm return after
 * a pause. */
export interface ReadyBlock { weeks: number; until: string; from?: string; focus?: string; light?: { from: string; weeks: number; restart: boolean } }

export function ReadyHero({ block }: { block: ReadyBlock }) {
  const t = text.ready;
  const until = formatDateNL(block.until);
  const caption = `${block.from ? t.between(formatDateNL(block.from), until) : t.until(until)} ${block.focus ? t.focus(block.focus) : t.noFocus}`;
  return <HeroCard label={t.label} value={{ number: block.weeks, unit: t.weeks(block.weeks) }} caption={keepNumbers(caption)} />;
}

export function ReadyFacts({ block, first }: { block: ReadyBlock; first?: string }) {
  const t = text.ready;
  const day = (iso: string) => keepNumbers(`${weekdayLongNL(iso)} ${formatDateNL(iso)}`);
  return (
    <>
      {(first || block.light) && (
        <ListTile>
          {first && <FactRow title={t.first} sub={upperFirst(day(first))} />}
          {block.light && <FactRow title={block.light.restart ? t.restart : t.light} sub={block.light.from <= todayISO() ? t.lightNow(block.light.weeks) : keepNumbers(t.lightFrom(block.light.weeks, day(block.light.from)))} />}
        </ListTile>
      )}
      <NoteTile>{t.old}</NoteTile>
    </>
  );
}
