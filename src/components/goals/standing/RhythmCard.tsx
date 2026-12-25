import type { Rhythm } from '../../../engine/goals/standingRhythm';
import { formatDayMonthNL } from '../../../utils/dates';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { SheetHeader } from '../../core/SheetHeader';
import { Card, SheetGrip } from '../../core/ui';

// Uses the same count as the coach on Ascend (onCourse.ts#recentAdherence). Mint is done, grey is not done, an open
// circle still comes this week. No red, and no large number for a streak.

const DOT = 10;

function Dots({ week }: { week: Rhythm['weeks'][number] }) {
  // From the bottom up.
  const dots = [
    ...Array.from({ length: week.done }, () => 'done' as const),
    ...Array.from({ length: week.current ? week.missed : week.planned - week.done }, () => 'missed' as const),
    ...Array.from({ length: week.open }, () => 'open' as const),
  ];
  return (
    <div className="flex min-h-[88px] flex-col-reverse items-center gap-1" aria-hidden="true">
      {dots.map((d, i) => (
        <span
          key={i}
          className="block rounded-full"
          style={{
            width: DOT, height: DOT,
            background: d === 'done' ? 'var(--color-progress)' : d === 'missed' ? 'var(--color-track)' : 'transparent',
            border: d === 'open' ? '1.5px solid var(--color-control-border)' : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function RhythmSheet({ onClose }: { onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-8">
            <div className="-mt-2"><SheetHeader eyebrow="Ritme" title="Wat je hier ziet" onClose={requestClose} /></div>
            <div className="mt-2 flex flex-col gap-3 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
              <p>Elke kolom is een week, elk stipje een geplande training.</p>
              <ul className="flex flex-col gap-1.5">
                <li className="flex gap-2"><span aria-hidden>·</span><span>Mint is gedaan, grijs is niet gedaan, een open rondje komt deze week nog.</span></li>
                <li className="flex gap-2"><span aria-hidden>·</span><span>Overslaan telt als niet gedaan. Ziek zijn, rustdagen en wat het advies uit je week haalde tellen niet mee.</span></li>
                <li className="flex gap-2"><span aria-hidden>·</span><span>De coach op Ascend telt dezelfde vier weken. Deze week telt nog niet mee. De reeks telt trainingsdagen op rij die je deed.</span></li>
              </ul>
            </div>
          </Card>
        </div>
      </div>
    </Portal>
  );
}

// No heading and no info button here: both are in the header of the screen, so that the empty state is one sentence.
export function RhythmCard({ rhythm, mainPast }: { rhythm: Rhythm; mainPast: boolean }) {
  const shown = rhythm.weeks.length > 0 && rhythm.enough;
  return (
    <Card className="flex flex-col gap-3" id="stand-ritme" aria-label="Ritme">
      {rhythm.enough && rhythm.verdict ? (
        <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>{rhythm.verdict}</p>
      ) : (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
          {mainPast ? 'Na je hoofddoel staat er niets meer gepland. Er is niets om te tellen.' : 'Na twee volle weken zie je hier je ritme.'}
        </p>
      )}
      {shown && (
        <>
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${rhythm.weeks.length}, minmax(0, 1fr))` }}>
            {rhythm.weeks.map((w) => (
              <div key={w.weekStart} className="flex flex-col items-center justify-end gap-2" role="img" aria-label={`${w.current ? 'Deze week' : `Week van ${formatDayMonthNL(w.weekStart)}`}: ${w.done} van ${w.planned} gedaan${w.open > 0 ? `, nog ${w.open} te gaan` : ''}`}>
                <Dots week={w} />
                <span className="font-sans text-xs tabular-nums" style={{ color: w.current ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{w.current ? 'deze week' : formatDayMonthNL(w.weekStart)}</span>
              </div>
            ))}
          </div>
          <p className="font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{rhythm.sentence}</p>
        </>
      )}
      {rhythm.streakLine && <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{rhythm.streakLine}</p>}
    </Card>
  );
}
