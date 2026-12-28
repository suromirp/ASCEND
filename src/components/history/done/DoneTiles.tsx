// The blocks of the screen after a training. They draw what the engine says and calculate nothing.

import { useState, type ReactNode } from 'react';
import type { SubjectiveFeel } from '../../../models/training';
import { attemptWithin } from '../../../engine/running/afterRun';
import { haptics } from '../../../utils/haptics';
import { TextButton } from '../../core/TextButton';
import type { DoneBetter } from '../../../engine/history/done/doneBetter';
import type { DoneFigure, DoneRepeat, DoneScreen, DoneSetsRow, DoneVerdict, DoneZones, LinePhase } from '../../../engine/history/done/doneModel';
import type { DoneTomorrow } from '../../../engine/history/done/doneTomorrow';
import type { TestMeaning } from '../../../engine/running/racePaces';
import { coreText } from '../../../text/core';
import { doneText as text } from '../../../text/doneScreen';
import { EFFORT_COLOR } from '../../core/effortColor';
import { Icon, type IconName } from '../../core/icons';
import { Pictogram } from '../../core/pictograms';
import { Card, Eyebrow, ZoneBar } from '../../core/ui';
import { BODYWEIGHT_PICTOGRAM, SPORT_PICTOGRAM } from '../sportKind';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const amber = { color: 'var(--color-warning)' };
const rule = { borderColor: 'var(--color-card-border)' };

function Head({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <Eyebrow tone="var(--color-ink-dim)">{children}</Eyebrow>
      {right}
    </div>
  );
}

const VERDICT_LOOK: Record<DoneVerdict['tone'], { icon: IconName; color: string; ground: string }> = {
  good: { icon: 'vinkje', color: 'var(--color-action)', ground: 'var(--color-action-soft)' },
  plain: { icon: 'infoRond', color: 'var(--color-ink)', ground: 'var(--color-raised)' },
  warn: { icon: 'letOp', color: 'var(--color-warning)', ground: 'color-mix(in srgb, var(--color-warning) 18%, transparent)' },
  waiting: { icon: 'timer', color: 'var(--color-ink)', ground: 'var(--color-raised)' },
};

/** The tick is only for a training that went well. The height of two lines is there from the start, so nothing below moves
 * when the verdict comes. */
export function VerdictRow({ verdict }: { verdict: DoneVerdict }) {
  const look = VERDICT_LOOK[verdict.tone];
  return (
    <div className="flex items-center gap-3" role="status">
      <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: look.ground, color: look.color }}>
        <Icon name={look.icon} size={22} />
      </span>
      <div className="flex min-h-[66px] min-w-0 flex-col justify-center">
        <p className="text-xl font-semibold leading-tight" style={ink}>{verdict.title}</p>
        {verdict.text && <p className="mt-0.5 text-sm leading-snug" style={dim}>{verdict.text}</p>}
      </div>
    </div>
  );
}

const FIGURE_ICON: Partial<Record<DoneFigure['id'], IconName>> = { gain: 'omhoog', loss: 'gedaald', pack: 'rugzak', heart: 'hartslag' };
const FIGURE_NAME: Partial<Record<DoneFigure['id'], string>> = text.names;

export function Figures({ figures }: { figures: DoneScreen['figures'] }) {
  const { main, extra } = figures;
  if (main.length === 0 && extra.length === 0) return null;
  const row = (list: DoneFigure[], large: boolean) => list.length > 0 && (
    <div className={`flex flex-wrap items-baseline ${large ? 'gap-x-5 gap-y-1' : 'gap-x-4 gap-y-1'}`}>
      {list.map((f) => {
        const icon = FIGURE_ICON[f.id];
        return (
          <span key={f.id} className="flex items-baseline gap-1.5 whitespace-nowrap">
            {icon && <span aria-hidden="true" className="self-center" style={large ? ink : dim}><Icon name={icon} size={large ? 22 : 16} /></span>}
            {FIGURE_NAME[f.id] && <span className="sr-only">{FIGURE_NAME[f.id]}</span>}
            <span className={`${large ? 'text-[28px] leading-9' : 'text-base'} font-semibold tabular-nums`} style={ink}>{f.value}</span>
            <span className="text-sm" style={dim}>{f.unit}</span>
          </span>
        );
      })}
    </div>
  );
  return (
    <div className="flex flex-col gap-1.5">
      {row(main, true)}
      {row(extra, false)}
    </div>
  );
}

const FEELS: SubjectiveFeel[] = ['better', 'normal', 'worse'];

export interface FeelAsk {
  /** Absent: nothing to ask, only the way to the other questions. */
  value?: SubjectiveFeel;
  ask: boolean;
  /** Given earlier and nothing asks any more: one quiet line says the answer. */
  closed?: boolean;
  answer: (feel: SubjectiveFeel) => Promise<void>;
  /** Opens the other questions about this training. */
  more?: () => void;
}

/** How it felt, inside the screen. Answering is never needed to read on. */
export function FeelTile({ feel }: { feel: FeelAsk }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<'slow' | 'failed'>();
  async function pick(value: SubjectiveFeel) {
    if (busy || value === feel.value) return;
    haptics.tap();
    setBusy(true);
    setNote(undefined);
    const ok = await attemptWithin(() => feel.answer(value), () => setNote('slow'));
    setBusy(false);
    setNote(ok ? undefined : 'failed');
  }
  const more = feel.more && <TextButton tone="ink" icon="verder" onClick={feel.more}>{text.feel.more}</TextButton>;
  if (!feel.ask) return more ? <div className="flex justify-end">{more}</div> : null;
  if (feel.closed) return feel.value ? <p className="text-sm leading-snug" style={dim}>{text.feel.was[feel.value]}</p> : null;
  return (
    <Card>
      <p id="done-feel" className="text-base font-semibold leading-snug" style={ink}>{text.feel.question}</p>
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-labelledby="done-feel">
        {FEELS.map((value) => {
          const on = feel.value === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              disabled={busy}
              onClick={() => void pick(value)}
              className={`min-h-[44px] rounded-xl border px-1 text-sm ${on ? 'font-semibold' : 'font-medium'}`}
              style={{ borderColor: on ? 'var(--color-ink)' : 'var(--color-control-border)', background: on ? 'var(--color-track)' : 'transparent', color: feel.value && !on ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}
            >
              {coreText.feel[value]}
            </button>
          );
        })}
      </div>
      {note && <p role="status" className="mt-2 text-xs leading-snug" style={note === 'failed' ? amber : dim}>{text.feel[note]}</p>}
      {/* The button is taller than its words; the pull up leaves as much under them as above the question. */}
      {more && <div className="-mb-3 mt-1 flex justify-end">{more}</div>}
    </Card>
  );
}

/** Two quiet lines in the place of what is still being read. */
function Waiting() {
  return (
    <div aria-hidden="true" className="flex h-9 flex-col justify-between">
      <span className="h-3 w-full rounded" style={{ background: 'var(--color-raised)' }} />
      <span className="h-3 w-3/5 rounded" style={{ background: 'var(--color-raised)' }} />
    </div>
  );
}

export function ZonesTile({ zones, phase }: { zones?: DoneZones; phase: LinePhase }) {
  if (!zones && (phase === 'none' || phase === 'ready')) return null;
  return (
    <Card>
      <Head right={zones?.target !== undefined && <span className="text-sm" style={ink}>{text.zones.target(zones.target)}</span>}>{text.zones.title}</Head>
      <div className="mt-3">
        {zones ? (
          <>
            <ZoneBar bare grow share={([1, 2, 3, 4, 5] as const).map((z) => zones.parts.find((p) => p.zone === z)?.share ?? 0)} label={zones.label} />
            <div className="mt-2 flex flex-wrap justify-between gap-x-1.5 gap-y-1 text-xs" style={dim} aria-hidden="true">
              {zones.parts.map((p, i) => (
                <span key={p.zone} className="flex items-center gap-1 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full" style={{ background: EFFORT_COLOR[p.zone] }} />
                  Z{p.zone}
                  {/* With all five the unit stands once, or the row does not fit. */}
                  <span className="font-semibold tabular-nums" style={ink}>{zones.parts.length < 5 || i === 4 ? coreText.minutes(p.minutes) : p.minutes}</span>
                </span>
              ))}
            </div>
          </>
        ) : phase === 'loading' ? <Waiting /> : <p className="min-h-9 text-sm leading-snug" style={dim}>{text.zones.failed}</p>}
      </div>
    </Card>
  );
}

export function RepeatsTile({ repeats }: { repeats: DoneRepeat[] }) {
  const drops = repeats.some((r) => r.drop !== undefined);
  const paced = repeats.some((r) => r.pace);
  const how = paced ? (drops ? text.repeats.how : text.repeats.howPace) : !drops ? text.repeats.howTop : repeats.some((r) => r.top !== undefined) ? text.repeats.howHeart : text.repeats.howDrop;
  return (
    <Card>
      <Head>{paced ? text.repeats.title : text.repeats.heartTitle}</Head>
      <p className="mt-1 text-sm leading-snug" style={dim}>{how}</p>
      <ul className="mt-1 text-sm">
        {repeats.map((r, i) => (
          <li key={r.index} className={`flex min-h-11 items-center gap-4 ${i > 0 ? 'border-t' : ''}`} style={{ ...rule, ...dim }}>
            <span className="w-4 font-semibold tabular-nums" style={ink}>{r.index}</span>
            <span className="flex-1"><span className="font-semibold tabular-nums" style={ink}>{r.pace ?? r.top}</span> {r.pace ? text.repeats.perKm : r.top !== undefined ? text.repeats.beats : ''}</span>
            {r.drop !== undefined && <span className="tabular-nums">{text.repeats.lower(r.drop)}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

// More columns than this do not fit beside each other at 360 px, so then the sets break into rows of the same length.
const PAIRS_IN_A_ROW = 6;

// One column per set, so that reps and kilos read as pairs, all columns as wide as the widest. The unit stands right
// after the last set. Beside a long name the block moves under it.
function SetPairs({ weights }: { weights: NonNullable<DoneSetsRow['weights']> }) {
  const count = weights.sets.length;
  const perRow = count <= PAIRS_IN_A_ROW ? count : Math.ceil(count / Math.ceil(count / PAIRS_IN_A_ROW));
  const lead = weights.lead ? 1 : 0;
  const column = (top: string, bottom: string, at: { gridColumn: number; gridRow: number }, key: number, align = 'items-end') => (
    <span key={key} className={`flex flex-col whitespace-nowrap ${align}`} style={at}>
      <span className="min-h-5 text-sm">{top}</span>
      <span className="min-h-4 text-xs" style={ink}>{bottom}</span>
    </span>
  );
  const at = (i: number) => ({ gridColumn: lead + (i % perRow) + 1, gridRow: Math.floor(i / perRow) + 1 });
  const last = at(count - 1);
  return (
    <span className="grid justify-end gap-x-2 gap-y-1 tabular-nums" style={{ ...dim, gridTemplateColumns: `${lead ? 'auto ' : ''}repeat(${perRow}, 1fr) auto` }}>
      {weights.lead && column('', weights.lead, { gridColumn: 1, gridRow: 1 }, -1)}
      {weights.sets.map((set, i) => column(set.reps, set.kg, at(i), i))}
      {column('', weights.unit, { ...last, gridColumn: last.gridColumn + 1 }, -2, 'items-start')}
    </span>
  );
}

export function SetsTile({ sets }: { sets: DoneSetsRow[] }) {
  const arrow = <span style={{ color: 'var(--color-status)' }}><Icon name="omhoog" size={16} /></span>;
  return (
    <Card>
      <Head right={sets.some((s) => s.heavier) && <span className="flex items-center gap-1 text-xs" style={ink} aria-hidden="true">{arrow}{text.sets.heavier}</span>}>{text.sets.title}</Head>
      <ul className="mt-1">
        {sets.map((s, i) => (
          <li key={i} className={`flex min-h-[52px] items-center gap-x-3 gap-y-1 py-2 ${s.weights ? 'flex-wrap' : ''} ${i > 0 ? 'border-t' : ''}`} style={rule}>
            <span className={`flex-1 ${s.weights ? 'min-w-[55%]' : 'min-w-0'}`}>
              <span className="line-clamp-2 hyphens-auto break-words text-sm font-semibold leading-snug" style={ink}>{s.name}</span>
              {s.asked && <span className="block text-xs tabular-nums" style={dim}>{s.asked}</span>}
            </span>
            {s.weights ? (
              <span className="ml-auto flex max-w-full items-center gap-2">
                {s.heavier && <>{arrow}<span className="sr-only">{text.sets.heavier}</span></>}
                <SetPairs weights={s.weights} />
              </span>
            ) : <span className="max-w-[38%] text-right text-sm tabular-nums" style={dim}>{s.reps}</span>}
            {s.weight && (
              <span className="flex min-w-[60px] items-center justify-end gap-1 whitespace-nowrap text-sm font-semibold tabular-nums" style={ink}>
                {s.heavier && <>{arrow}<span className="sr-only">{text.sets.heavier}</span></>}
                {s.weight}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function NextTile({ next }: { next: NonNullable<DoneScreen['next']> }) {
  return (
    <div className="rounded-2xl border p-4" style={{ background: 'var(--color-card)', borderColor: 'color-mix(in srgb, var(--color-warning) 60%, transparent)' }}>
      <Eyebrow warn>{next.title}</Eyebrow>
      <p className="mt-1.5 text-base font-semibold leading-snug" style={ink}>{next.headline}</p>
      <p className="mt-1 text-sm leading-snug" style={dim}>{next.text}</p>
    </div>
  );
}

/** The series can still bring this advice, so its place is held while it is on its way and folds away when none comes. */
export function NextPlace({ next, waits }: { next: DoneScreen['next']; waits: boolean }) {
  const [held, setHeld] = useState(waits);
  if (waits && !held) setHeld(true);
  const shown = next ? <NextTile next={next} /> : <div className="flex h-36 flex-col justify-center rounded-2xl border p-4" style={{ background: 'var(--color-card)', ...rule }}><Waiting /></div>;
  if (!held) return next ? <div className="completion-rise mt-3">{shown}</div> : null;
  return <div className="mx-unfold" data-shown={waits || !!next}><div><div className="mt-3" aria-hidden={next ? undefined : true}>{shown}</div></div></div>;
}

function Dots({ dots }: { dots: NonNullable<DoneBetter['dots']> }) {
  const place = ([x, y]: readonly [number, number]) => ({ left: `${4 + x * 92}%`, top: `${88 - y * 76}%` });
  return (
    <div className="w-[42%] shrink-0" aria-hidden="true">
      <div className="relative h-12">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <polyline points={dots.points.map(([x, y]) => `${4 + x * 92},${88 - y * 76}`).join(' ')} fill="none" stroke="var(--color-picture)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        {dots.points.map((p, i) => {
          const last = i === dots.points.length - 1;
          const size = last ? 10 : 6;
          return <span key={i} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ ...place(p), width: size, height: size, background: last ? 'var(--color-status)' : 'var(--color-control-border)' }} />;
        })}
      </div>
      <div className="mt-1 flex justify-between text-xs tabular-nums" style={dim}>
        <span>{dots.first}</span>
        <span style={ink}>{dots.last}</span>
      </div>
      {dots.caption && <p className="text-xs leading-snug" style={dim}>{dots.caption}</p>}
    </div>
  );
}

/** Opens the sheet "Waarom". Only there when a run really went better. */
export function BetterTile({ better, title, onOpen }: { better: DoneBetter; title?: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} data-sheet-from="" aria-label={`${text.better.title}. ${better.headline}. ${text.better.why(title ?? '')}`} className="flex w-full items-center gap-4 rounded-2xl border p-4 text-left active:opacity-80" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      <span className="min-w-0 flex-1">
        <Eyebrow tone="var(--color-status)" as="span">{text.better.title}</Eyebrow>
        <span className="mt-1.5 block text-base font-semibold leading-snug" style={ink}>{better.headline}</span>
        <span className="mt-1 block text-sm leading-snug" style={dim}>{better.note}</span>
      </span>
      {better.dots && <Dots dots={better.dots} />}
    </button>
  );
}

export function TestTile({ meaning }: { meaning: TestMeaning }) {
  return (
    <Card>
      <Head>{text.test.title}</Head>
      <p className="mt-1.5 text-base leading-snug" style={ink}>{[meaning.headline, meaning.gap].filter(Boolean).join(' ')}</p>
      <p className="mt-1 text-sm leading-snug" style={dim}>{meaning.note}</p>
      <ul className="mt-2">
        {meaning.rows.map((r) => (
          <li key={r.label} className="border-t py-2.5" style={rule}>
            <p className="flex items-baseline justify-between gap-3 text-sm" style={ink}>
              <span>{r.label}</span>
              <span className="font-semibold tabular-nums">{r.value}</span>
            </p>
            <p className="mt-0.5 text-xs leading-snug" style={dim}>{r.hint}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const TOMORROW_LOOK: Record<'go' | 'easy' | 'notFresh' | 'rest', { icon: IconName; style: { color: string } }> = {
  go: { icon: 'vinkje', style: ink },
  easy: { icon: 'infoRond', style: amber },
  notFresh: { icon: 'infoRond', style: amber },
  rest: { icon: 'weerMaan', style: dim },
};

export function TomorrowTile({ tomorrow }: { tomorrow: DoneTomorrow }) {
  const { sessions, verdict } = tomorrow;
  return (
    <Card>
      <Head>{tomorrow.title}</Head>
      {sessions.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5" style={{ background: 'var(--color-raised)' }}>
              <span aria-hidden="true" style={dim}><Pictogram name={s.bodyweight ? BODYWEIGHT_PICTOGRAM : SPORT_PICTOGRAM[s.sport]} size={22} /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-snug" style={ink}>{s.name}</span>
                <span className="block text-xs tabular-nums" style={dim}>{s.note}</span>
                {s.added && <span className="block text-xs leading-snug tabular-nums" style={ink}>{s.added}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {verdict && (
        <p className="mt-3 flex items-start gap-3 text-sm leading-snug" style={dim}>
          <span aria-hidden="true" className="shrink-0" style={TOMORROW_LOOK[verdict.kind].style}><Icon name={TOMORROW_LOOK[verdict.kind].icon} size={20} /></span>
          <span><span className="font-semibold" style={ink}>{verdict.title}</span> {verdict.text}</span>
        </p>
      )}
    </Card>
  );
}
