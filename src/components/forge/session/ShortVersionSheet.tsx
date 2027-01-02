// "Verkorte versie": pick your time, see what every muscle still gets, and drag exercises between today and not today.
// What the version is comes from `engine/forge/session/shortVersion.ts`.

import { useRef, useState, type PointerEvent } from 'react';
import { exerciseById } from '../../../data/exercises';
import type { ShortVersion } from '../../../engine/forge/session/shortPlan';
import { LOW_SHARE, moveShort, proposeShort, SHORT_MINUTES, viewShort, type ShortChoice, type ShortInput, type ShortMuscle, type ShortSets } from '../../../engine/forge/session/shortVersion';
import { resolveExerciseArt, showsExerciseArt } from '../../../engine/settings/exerciseArtSettings';
import { useAppData } from '../../../state/AppDataContext';
import { shortText as text } from '../../../text/shortVersion';
import { haptics } from '../../../utils/haptics';
import { Icon } from '../../core/icons';
import { PrimaryButton, SecondaryButton, Toggle } from '../../core/ui';
import { useVerticalDrag } from '../../core/useVerticalDrag';
import { ExerciseArtThumb } from '../exercises/ExerciseArtButton';
import { ForgeSheet, SheetFoot } from './parts';

type Names = ReadonlyMap<string, { name: string; exerciseId: string }>;
type Side = 'today' | 'notToday';

export interface ShortSheetActions {
  current: ShortVersion | undefined;
  // You do fewer sets than the whole training.
  less: boolean;
  start: () => { input: ShortInput; now: ShortSets; names: Names };
  take: (input: ShortInput, choice: ShortChoice, sets: ShortSets) => void;
}

const FIRST_MINUTES = 30;
// As many bars as fit next to each other on a small phone.
const BARS_PER_ROW = 5;

export function ShortVersionSheet({ name, short, onClose }: { name: string; short: ShortSheetActions; onClose: () => void }) {
  const [{ input, now, names }] = useState(short.start);
  const [choice, setChoice] = useState<ShortChoice>(() => ({ minutes: short.current?.minutes ?? FIRST_MINUTES, turns: short.current?.turns ?? true }));
  const [sets, setSets] = useState<ShortSets>(() => (short.current ? now : proposeShort(input, choice)));
  const [said, setSaid] = useState('');
  const view = viewShort(input, sets, choice);
  const begun = input.exercises.some((x) => x.done > 0);
  const nameOf = (slot: string) => names.get(slot)?.name ?? '';

  const choose = (next: ShortChoice) => {
    setChoice(next);
    setSets(proposeShort(input, next));
  };
  const move = (slot: string, to: Side) => {
    const next = moveShort(input, sets, choice, slot, to);
    if (next === sets) return;
    haptics.tap();
    setSets(next);
    setSaid((to === 'today' ? text.movedIn : text.movedOut)(nameOf(slot)));
  };
  const over = view.minutes - choice.minutes;

  return (
    <ForgeSheet eyebrow={name} title={text.title} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col">
          <div className="flex gap-2" role="group" aria-label={begun ? text.timeLeftLabel : text.timeLabel}>
            {SHORT_MINUTES.map((m) => {
              const on = m === choice.minutes;
              return (
                <button key={m} type="button" aria-pressed={on} onClick={() => { haptics.tap(); choose({ ...choice, minutes: m }); }} className={`min-h-[48px] min-w-0 flex-1 rounded-xl border text-base ${on ? 'font-semibold' : ''}`} style={{ borderColor: on ? 'var(--color-ink)' : 'var(--color-card-border)', color: on ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
                  {text.minutes(m)}
                </button>
              );
            })}
          </div>

          <MuscleBars muscles={view.muscles} />

          <div className="mt-3 flex min-h-[56px] items-center gap-3 border-t py-2" style={{ borderColor: 'var(--color-card-border)' }}>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{text.turns}</span>
              <span className="block text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.turnsSub}</span>
            </span>
            <Toggle checked={choice.turns} onChange={(turns) => choose({ ...choice, turns })} label={text.turns} />
          </div>

          <ShortLists input={input} sets={sets} view={view} names={names} onMove={move} over={over > 1 ? text.over(over, text.minutes(choice.minutes)) : undefined} />
          <p className="sr-only" aria-live="polite">{said}</p>

          <SheetFoot>
            <div className="flex flex-col gap-2">
              <PrimaryButton onClick={() => { short.take(input, choice, sets); close(); }}>{text.accept}</PrimaryButton>
              {short.current && <SecondaryButton onClick={() => { short.take(input, { ...choice, turns: false }, {}); close(); }}>{text.whole}</SecondaryButton>}
            </div>
          </SheetFoot>
        </div>
      )}
    </ForgeSheet>
  );
}

function MuscleBars({ muscles }: { muscles: readonly ShortMuscle[] }) {
  if (muscles.length === 0) return null;
  const columns = muscles.length <= BARS_PER_ROW ? muscles.length : Math.ceil(muscles.length / 2);
  // With very large letters fewer fit in a row, so that the names stay readable.
  const share = `(100% - ${(columns - 1) * 0.5}rem - 1px) / ${columns}`;
  return (
    <div className="mt-4">
      <ul className="grid gap-x-2 gap-y-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(max(3.5rem, calc(${share})), 1fr))` }}>
        {muscles.map(({ id, share }) => (
          <li key={id} aria-label={text.share(text.muscles[id], Math.round(share * 100))}>
            <span className="flex h-11 items-end overflow-hidden rounded-md" style={{ background: 'var(--color-card-border)' }} aria-hidden="true">
              <span className="w-full" style={{ height: `${Math.max(4, share * 100)}%`, background: Math.round(share * 100) < LOW_SHARE * 100 ? 'var(--color-warning)' : 'var(--color-ink-dim)', transition: 'height 0.2s ease-out' }} />
            </span>
            <span className="-mx-1 mt-1 block text-center text-xs leading-tight" style={{ color: 'var(--color-ink-dim)' }} aria-hidden="true">{text.muscles[id]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.full}</p>
    </div>
  );
}

function ShortLists({ input, sets, view, names, over, onMove }: {
  input: ShortInput;
  sets: ShortSets;
  view: ReturnType<typeof viewShort>;
  names: Names;
  over: string | undefined;
  onMove: (slot: string, to: Side) => void;
}) {
  const { settings } = useAppData();
  const art = showsExerciseArt(resolveExerciseArt(settings));
  const dragger = useVerticalDrag();
  const [drag, setDrag] = useState<{ slot: string; dy: number; to: Side } | null>(null);
  const border = useRef<HTMLDivElement>(null);
  const lists = useRef<HTMLDivElement>(null);
  const begun = new Set(input.exercises.filter((x) => x.begun).map((x) => x.slot));

  const grab = (slot: string, from: Side, e: PointerEvent<HTMLButtonElement>) => {
    const other = from === 'today' ? 'notToday' : 'today';
    // The row stays inside the lists: below them it would make the sheet longer, and the sheet would keep scrolling.
    const box = lists.current?.getBoundingClientRect();
    const held = e.currentTarget.closest('[data-short-row]')?.getBoundingClientRect();
    const within = (dy: number) => (box && held ? Math.max(box.top - held.top, Math.min(box.bottom - held.bottom, dy)) : dy);
    dragger.start<Side>(e, {
      locate: (y) => (y < (border.current?.getBoundingClientRect().top ?? 0) ? 'today' : 'notToday'),
      onChange: (to, dy) => setDrag({ slot, dy: within(dy), to }),
      onDrop: (to) => { setDrag(null); onMove(slot, to); },
      onCancel: () => setDrag(null),
      onTap: () => onMove(slot, other),
      threshold: 6,
      scroller: border.current?.closest<HTMLElement>('.overflow-y-auto') ?? null,
    });
  };

  const row = (slot: string, side: Side) => {
    const ex = names.get(slot);
    if (!ex) return null;
    const held = drag?.slot === slot;
    const colour = side === 'today' ? 'var(--color-ink)' : 'var(--color-ink-dim)';
    return (
      <div
        key={slot}
        role="listitem"
        data-short-row={slot}
        className="relative flex min-h-[48px] flex-wrap items-center gap-x-2.5 rounded-xl pl-2"
        style={held ? { transform: `translateY(${drag.dy}px)`, zIndex: 20, background: 'var(--color-card)', boxShadow: '0 0 0 1px var(--color-ink)' } : undefined}
      >
        {art && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border" style={{ borderColor: 'var(--color-card-border)', opacity: side === 'today' ? 1 : 0.7 }}>
            {exerciseById(ex.exerciseId) && <ExerciseArtThumb exerciseId={ex.exerciseId} size={32} />}
          </span>
        )}
        <span className="min-w-0 flex-1 basis-28 break-words text-sm leading-snug" style={{ color: colour }}>{ex.name}</span>
        <span className="ml-auto flex shrink-0 items-center gap-2.5">
          {side === 'today' && <span className="shrink-0 text-sm tabular-nums" style={{ color: colour }}>{text.sets(sets[slot] ?? 0)}</span>}
          {begun.has(slot) ? (
            <span className="flex h-11 w-9 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}><Icon name="vinkje" size={18} /><span className="sr-only">{text.begun}</span></span>
          ) : (
            <button
              type="button"
              data-no-sheet-drag
              aria-label={(side === 'today' ? text.moveOut : text.moveIn)(ex.name)}
              onPointerDown={(e) => grab(slot, side, e)}
              // A tap comes through the pointer; this is the keyboard and the screen reader.
              onClick={(e) => { if (e.detail === 0) onMove(slot, side === 'today' ? 'notToday' : 'today'); }}
              className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
              style={{ touchAction: 'none', cursor: 'grab', color: held ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}
            >
              <Icon name="greep" size={22} />
            </button>
          )}
        </span>
      </div>
    );
  };
  const aimed = (side: Side) => !!drag && drag.to === side && (side === 'today') === view.notToday.includes(drag.slot);

  return (
    <div ref={lists} className="border-t pt-3" style={{ borderColor: 'var(--color-card-border)' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm" style={{ color: 'var(--color-ink)' }}>
        <h3 className={`font-semibold ${aimed('today') ? 'underline underline-offset-4' : ''}`}>{text.today}</h3>
        <span className="tabular-nums" data-testid="short-total">{text.total(view.minutes, view.sets, view.fullSets)}</span>
      </div>
      {over && <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{over}</p>}
      <div className="mt-1 flex flex-col gap-1" role="list" aria-label={text.today}>
        {view.today.map((group) => (group.length === 2 ? (
          <div key={group.join()} role="presentation" className="border-l-2" style={{ borderColor: 'var(--color-ink-dim)' }} data-testid="short-pair">{group.map((slot) => row(slot, 'today'))}</div>
        ) : (
          <div key={group[0]} role="presentation" className="border-l-2 border-transparent">{row(group[0], 'today')}</div>
        )))}
      </div>
      <div ref={border} className="mt-2 border-t border-dashed pb-1 pt-3 text-sm" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink-dim)' }}>
        <h3 className={`font-semibold ${aimed('notToday') ? 'underline underline-offset-4' : ''}`}>{view.notToday.length > 0 || drag ? text.notToday : text.allFits}</h3>
      </div>
      <div className="flex flex-col pb-3 pl-0.5" role="list" aria-label={text.notToday}>{view.notToday.map((slot) => row(slot, 'notToday'))}</div>
    </div>
  );
}
