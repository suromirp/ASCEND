import { effectiveGoalKind } from '../../../engine/goals/journeyAccess';
import { forwardRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CountUp } from '../../core/CountUp';
import { Icon } from '../../core/icons';
import { Eyebrow, Meter, Ring } from '../../core/ui';
import { formatShortDateNL, formatShortDayNL } from '../../../utils/dates';
import { changeLabel } from '../../../engine/goals/goalReadiness';
import type { NextKeySession } from '../../../engine/planning/keySession';
import { LabelPill } from './GoalLabel';
import type { GoalView } from './useGoalViews';
import { JourneyRows } from './JourneyRows';
import { isTrekGoal, whenText, wishLine } from './goalText';
import { useAppData } from '../../../state/AppDataContext';
import type { RaceFacts } from '../../../engine/goals/raceReadiness';
import { GOAL_CLOSING_TEXT } from '../../../engine/goals/goalClosing';
import { TextButton } from '../../core/TextButton';

/**
 * First the plain fact (expected now, the goal, the gap), then the outlook as a fact. Without a test there is one
 * line. The basis is only shown in the sheet (`withBasis`).
 */
export function RaceFactsBlock({ race, withBasis = false }: { race: RaceFacts; withBasis?: boolean }) {
  const dim = { color: 'var(--color-ink-dim)' };
  if (race.status === 'no-target') return null;
  if (!race.nowLine) return race.statusLine ? <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{race.statusLine}</p> : null;
  return (
    <div className="flex flex-col gap-1 tabular-nums">
      <p className="text-sm font-semibold leading-snug" style={{ color: 'var(--color-ink)' }}>{race.nowLine}</p>
      {race.bandLine && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{race.bandLine}</p>}
      {withBasis && race.helpLine && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{race.helpLine}</p>}
      {withBasis && (race.restsOnLine || race.basisLine) && <p className="text-xs leading-snug" style={dim}>{[race.restsOnLine, race.basisLine].filter(Boolean).join(' ')}</p>}
    </div>
  );
}

// The first goal is the main card, the others are rows in the list card. The handle is only for dragging, also with
// the keyboard.

export interface HandleProps {
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  active: boolean;
}

export const GoalCard = forwardRef<HTMLDivElement, {
  view: GoalView;
  first: boolean;
  next?: NextKeySession;
  dragging: boolean;
  dragStyle?: CSSProperties;
  handle: HandleProps;
  onDetails: () => void;
  onLabel: () => void;
  /** Present when the goal is past and waits for closing. */
  onClosing?: () => void;
}>(function GoalCard({ view, first, next, dragging, dragStyle, handle, onDetails, onLabel, onClosing }, ref) {
  const navigate = useNavigate();
  const { item, readiness, timing } = view;
  const goal = item.goal;
  const kind = effectiveGoalKind(goal, item.isMain);
  const when = whenText(view);
  const { settings } = useAppData();
  const wish = wishLine(goal, settings);
  // Past and not closed yet: only the state and the button, without meters and without a key session.
  const awaiting = timing.state === 'past' && !!onClosing;
  // A wish steers nothing (wishGoal.ts), so it shows only its sentence.
  const percent = awaiting || wish ? undefined : readiness?.percent;
  const change = readiness ? changeLabel(readiness.change) : undefined;
  const sentence = readiness?.sentence ?? (kind
    ? 'Nog niets te meten. Dat komt met trainingen die meetellen.'
    : 'Nog geen soort, dus niets te meten. Kies er een via Doel aanpassen.');

  // The explanations and the sentences are in the sheet of the goal.
  if (first) {
    const meters = wish ? [] : readiness?.meters ?? [];
    // Without meters the one sentence says why nothing can be measured yet.
    const emptyLine = !wish && meters.length === 0 && !(readiness?.race?.statusLine && readiness.race.status !== 'no-target') ? sentence : undefined;
    return (
      <div
        ref={ref}
        data-goal-id={goal.id}
        className="relative flex flex-col gap-4 rounded-2xl border p-4"
        style={{
          background: 'var(--color-card)',
          borderColor: dragging ? 'var(--color-action)' : 'var(--color-card-border)',
          boxShadow: dragging ? '0 8px 24px color-mix(in srgb, var(--color-shadow) 55%, transparent)' : undefined,
          zIndex: dragging ? 20 : undefined,
          ...dragStyle,
        }}
      >
        <div className="flex items-start gap-3">
          {/* Past: no ring, because the percentage says nothing any more. */}
          {!awaiting && <button type="button" onClick={onDetails} data-sheet-from className="shrink-0 text-left" aria-label={`${goal.name || 'Doel'}, alles over dit doel`}>
            <Ring value={percent === undefined ? 0 : percent / 100} label={percent === undefined ? 'Nog niet te meten' : `Klaar voor je doel: ${percent}%`} size={72} stroke={7}>
              {percent === undefined ? (
                <span className="font-sans text-base tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>-</span>
              ) : (
                <span className="font-sans font-semibold leading-none tabular-nums" style={{ color: 'var(--color-ink)', fontSize: 22 }}>
                  <CountUp value={percent} /><span className="ml-px text-xs font-medium">%</span>
                </span>
              )}
            </Ring>
          </button>}
          <div className="min-w-0 flex-1">
            <button type="button" onClick={onDetails} data-sheet-from className="block w-full min-h-[44px] text-left">
              {/* The arrow stands in the line after the last word, so that a long name does not run under it at 360
                  px. */}
              <span className="line-clamp-3 break-words font-display text-[clamp(1.125rem,5vw,1.25rem)] leading-snug" style={{ color: 'var(--color-ink)' }}>
                {goal.name || 'Naamloos doel'}
                <span className="ml-1 inline-block align-middle" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
              </span>
              <span className="mt-0.5 block text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
                {goal.targetDate && <>{formatShortDateNL(goal.targetDate)} · </>}
                <span className={timing.state === 'ahead' ? 'whitespace-nowrap' : ''} style={{ color: when.tone === 'status' ? 'var(--color-status)' : 'var(--color-ink-dim)' }}>{when.text}</span>
              </span>
              {wish && <span className="mt-0.5 block text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{wish}</span>}
            </button>
            <div className="mt-1 flex">
              <LabelPill priority={item.priority} onClick={onLabel} strong={item.priority === 'top'} />
            </div>
          </div>
          <DragHandle name={goal.name} handle={handle} className="-mr-2 -mt-1" />
        </div>

        {awaiting && (
          <div className="flex flex-col gap-1">
            <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{GOAL_CLOSING_TEXT.waitLine}</p>
            <TextButton icon="verder" onClick={onClosing} className="self-start">{GOAL_CLOSING_TEXT.cardButton}</TextButton>
          </div>
        )}

        {!awaiting && !kind && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>Kies een soort, dan telt dit doel mee.</p>}

        {!awaiting && <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <Eyebrow as="span">Klaar voor je doel</Eyebrow>
            {change && <span className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{change}</span>}
          </div>
          {meters.map((m) => (
            <div key={m.key} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>
                  {m.label}
                  {/* A meter without weight never becomes the weakest one (goalGap.ts). */}
                  {readiness?.weakest?.key === m.key && <span className="ml-2 text-xs">meeste winst</span>}
                </span>
                <span className="ml-auto text-sm font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{m.text}</span>
              </div>
              <Meter value={m.share} label={m.label} />
            </div>
          ))}
          {/* One plain line for a race with a goal time; the rest is in the sheet. */}
          {!wish && readiness?.race?.cardLine && <p className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{readiness.race.cardLine}</p>}
          {!wish && readiness?.race?.statusLine && readiness.race.status !== 'no-target' && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{readiness.race.statusLine}</p>}
          {emptyLine && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{emptyLine}</p>}
        </div>}

        {!awaiting && kind && isTrekGoal(kind) && <JourneyRows goalId={goal.id} compact onNavigate={navigate} />}

        {timing.state === 'underway' && (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>Tijdens het doel staat er geen training. Het doel is je training.</p>
        )}

        {/* The last row, which runs to the edge of the card. */}
        {next && !awaiting && !wish && <KeySessionRow next={next} onOpen={onDetails} />}
      </div>
    );
  }

  // Another goal is a row. Its label, meters and explanation are in the sheet that a tap opens.
  return (
    <div
      ref={ref}
      data-goal-id={goal.id}
      className="relative flex items-center gap-1 border-t pl-4 pr-2 first:border-t-0"
      style={{
        borderColor: 'var(--color-card-border)',
        ...(dragging ? {
          background: 'var(--color-card)',
          borderRadius: 16,
          outline: '1px solid var(--color-action)',
          boxShadow: '0 8px 24px color-mix(in srgb, var(--color-shadow) 55%, transparent)',
          zIndex: 20,
        } : {}),
        ...dragStyle,
      }}
    >
      <button type="button" onClick={onDetails} data-sheet-from className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2 text-left" aria-label={`${goal.name || 'Doel'}, ${when.text}${awaiting ? `. ${GOAL_CLOSING_TEXT.waitLine}` : ''}${percent === undefined ? '' : `, klaar voor je doel ${percent}%`}`}>
        {!awaiting && <Ring value={percent === undefined ? 0 : percent / 100} label={percent === undefined ? 'Nog niet te meten' : `Klaar voor je doel: ${percent}%`} size={40} stroke={4}>
          <span className="font-sans text-xs font-semibold leading-none tabular-nums" style={{ color: percent === undefined ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>{percent === undefined ? '-' : percent}</span>
        </Ring>}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-base leading-snug" style={{ color: 'var(--color-ink)' }}>{goal.name || 'Naamloos doel'}</span>
          <span className="block truncate text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
            {goal.targetDate && <>{formatShortDateNL(goal.targetDate)} · </>}
            <span style={{ color: when.tone === 'status' ? 'var(--color-status)' : 'var(--color-ink-dim)' }}>{when.text}</span>
          </span>
          {wish && <span className="block text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{wish}</span>}
          {awaiting && <span className="block text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{GOAL_CLOSING_TEXT.waitLine}</span>}
        </span>
      </button>
      {awaiting && <TextButton onClick={onClosing} className="shrink-0 px-1">{GOAL_CLOSING_TEXT.cardButton}</TextButton>}
      <DragHandle name={goal.name} handle={handle} />
    </div>
  );
});

// Space picks up, the arrows move, space lets go.
function DragHandle({ name, handle, className = '' }: { name: string; handle: HandleProps; className?: string }) {
  return (
    <button
      type="button"
      aria-label={`Verplaats ${name || 'doel'}. Spatie pakt op, pijltjes verplaatsen, spatie laat los.`}
      aria-pressed={handle.active}
      onPointerDown={handle.onPointerDown}
      onKeyDown={handle.onKeyDown}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${className}`}
      style={{ touchAction: 'none', color: handle.active ? 'var(--color-action)' : 'var(--color-ink-dim)', cursor: 'grab' }}
    >
      <Icon name="greep" size={22} />
    </button>
  );
}

// The day and the name, without the duration. The description is in the Briefing.
function KeySessionRow({ next, onOpen }: { next: NextKeySession; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} data-sheet-from className="-mx-4 -mb-4 flex min-h-[52px] items-center justify-between gap-3 border-t px-4 py-2 text-left" style={{ borderColor: 'var(--color-card-border)' }}>
      <span className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Sleuteltraining</span>
      <span className="flex min-w-0 items-center gap-2">
        <span className="line-clamp-2 min-w-0 break-words text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{formatShortDayNL(next.date)} · {next.name}</span>
        <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
      </span>
    </button>
  );
}

export function NextStep({ next }: { next: NextKeySession }) {
  return (
    <div className="flex items-start gap-3 rounded-xl p-3" style={{ background: 'var(--color-surface)' }}>
      <span className="mt-0.5 shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="vlag" size={18} /></span>
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
        <span className="font-semibold">Volgende sleuteltraining · {formatShortDayNL(next.date)}.</span> {next.name}{next.minutes > 0 ? `, ${next.minutes} minuten` : ''}.
      </p>
    </div>
  );
}
