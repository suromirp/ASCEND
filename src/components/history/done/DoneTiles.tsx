// The blocks of the screen after a training. They draw what the engine says and calculate nothing.

import type { ReactNode } from 'react';
import type { DoneBetter } from '../../../engine/history/done/doneBetter';
import type { DoneFigure, DoneRepeat, DoneScreen, DoneSetsRow, DoneVerdict, DoneZones, LinePhase } from '../../../engine/history/done/doneModel';
import type { DoneTomorrow } from '../../../engine/history/done/doneTomorrow';
import type { TestMeaning } from '../../../engine/running/racePaces';
import { INSIGHT_FAILED_TEXT } from '../../../engine/running/meaningCard';
import { coreText } from '../../../text/core';
import { doneText as text } from '../../../text/doneScreen';
import { guideText } from '../../../text/guide';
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
  plain: { icon: 'vinkje', color: 'var(--color-ink)', ground: 'var(--color-raised)' },
  warn: { icon: 'letOp', color: 'var(--color-warning)', ground: 'color-mix(in srgb, var(--color-warning) 18%, transparent)' },
  waiting: { icon: 'timer', color: 'var(--color-ink)', ground: 'var(--color-raised)' },
};

export function VerdictRow({ verdict }: { verdict: DoneVerdict }) {
  const look = VERDICT_LOOK[verdict.tone];
  return (
    <div className="flex items-center gap-3" role="status">
      <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: look.ground, color: look.color }}>
        <Icon name={look.icon} size={22} />
      </span>
      <div className="min-w-0">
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
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm" style={dim} aria-hidden="true">
              {zones.parts.map((p) => (
                <span key={p.zone} className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full" style={{ background: EFFORT_COLOR[p.zone] }} />
                  {guideText.zone(p.zone)}
                  <span className="font-semibold tabular-nums" style={ink}>{coreText.minutes(p.minutes)}</span>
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
  return (
    <Card>
      <Head>{text.repeats.title}</Head>
      <p className="mt-1 text-sm leading-snug" style={dim}>{!paced ? text.repeats.howDrop : drops ? text.repeats.how : text.repeats.howPace}</p>
      <ul className="mt-1 text-sm">
        {repeats.map((r, i) => (
          <li key={r.index} className={`flex min-h-11 items-center gap-4 ${i > 0 ? 'border-t' : ''}`} style={{ ...rule, ...dim }}>
            <span className="w-4 font-semibold tabular-nums" style={ink}>{r.index}</span>
            <span className="flex-1"><span className="font-semibold tabular-nums" style={ink}>{r.pace ?? r.time}</span> {r.pace ? text.repeats.perKm : text.repeats.minutes}</span>
            {r.drop !== undefined && <span className="tabular-nums">{text.repeats.lower(r.drop)}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function SetsTile({ sets }: { sets: DoneSetsRow[] }) {
  const arrow = <span style={{ color: 'var(--color-status)' }}><Icon name="omhoog" size={16} /></span>;
  return (
    <Card>
      <Head right={sets.some((s) => s.heavier) && <span className="flex items-center gap-1 text-xs" style={ink} aria-hidden="true">{arrow}{text.sets.heavier}</span>}>{text.sets.title}</Head>
      <ul className="mt-1">
        {sets.map((s, i) => (
          <li key={i} className={`flex min-h-[52px] items-center gap-3 py-2 ${i > 0 ? 'border-t' : ''}`} style={rule}>
            <span className="min-w-0 flex-1">
              <span className="block hyphens-auto break-words text-sm font-semibold leading-snug" style={ink}>{s.name}</span>
              {s.asked && <span className="block text-xs tabular-nums" style={dim}>{s.asked}</span>}
            </span>
            <span className="max-w-[38%] text-right text-sm tabular-nums" style={dim}>{s.reps}</span>
            {s.weight && (
              <span className="flex min-w-[76px] items-center justify-end gap-1 whitespace-nowrap text-sm font-semibold tabular-nums" style={ink}>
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

export function NextTile({ next }: { next: NonNullable<DoneScreen['next']> }) {
  return (
    <div className="rounded-2xl border p-4" style={{ background: 'var(--color-card)', borderColor: 'color-mix(in srgb, var(--color-warning) 60%, transparent)' }}>
      <Eyebrow warn>{next.title}</Eyebrow>
      <p className="mt-1.5 text-base font-semibold leading-snug" style={ink}>{next.headline}</p>
      <p className="mt-1 text-sm leading-snug" style={dim}>{next.text}</p>
    </div>
  );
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
    </div>
  );
}

/** `better` opens the sheet "Waarom". Without it the tile keeps its place while the insight is read, and says so after. */
export function BetterTile({ better, title, phase, note, onOpen }: { better?: DoneBetter; title?: string; phase: 'loading' | 'ready' | 'failed'; note?: string; onOpen: () => void }) {
  const head = <Eyebrow tone="var(--color-status)" as="span">{text.better.title}</Eyebrow>;
  if (!better) {
    return (
      <Card>
        {phase === 'loading' ? head : null}
        <div className={phase === 'loading' ? 'mt-3' : ''} role="status">
          {phase === 'loading' ? <Waiting /> : <p className="flex min-h-[64px] items-center text-sm leading-snug" style={dim}>{phase === 'failed' ? INSIGHT_FAILED_TEXT : note ?? text.better.nothing}</p>}
        </div>
      </Card>
    );
  }
  return (
    <button type="button" onClick={onOpen} data-sheet-from="" aria-label={`${text.better.title}. ${better.headline}. ${text.better.why(title ?? '')}`} className="flex w-full items-center gap-4 rounded-2xl border p-4 text-left active:opacity-80" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      <span className="min-w-0 flex-1">
        {head}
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

const TOMORROW_LOOK: Record<'go' | 'easy' | 'rest', { icon: IconName; style: { color: string } }> = {
  go: { icon: 'vinkje', style: ink },
  easy: { icon: 'infoRond', style: amber },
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
