// What every cue means: tap one and you hear and feel it the way it comes during the run.

import { useEffect, useRef, useState } from 'react';
import { cueLabels, cueSide, onlySpoken, type CueChoice } from '../../../engine/route/turns/cueChoice';
import type { CueSound } from '../../../models/turnCue';
import { guideText } from '../../../text/guide';
import { CueSign } from './CueSign';
import { ViewHead } from './GuideParts';
import { playCue } from './playCue';

// The route as a line, and you beside it: these three have no arrow of their own on the running screen.
const LEAVING = 'M6.5 20.5v-17M6.5 17c0-5 3-7.5 11-7.5M13.5 5.5l4 4-4 4';
const BACK_ON = 'M6.5 20.5v-17M19 5.5c0 5-3 7.5-9 7.5M14 9l-4 4 4 4';
const NO_PLACE = 'M12 20.5c-4-4.5-6-7.7-6-10.5a6 6 0 0 1 12 0c0 2.800-2 6-6 10.5zM4 4l16 16';
const STOPPED = 'M7 7h10v10H7z';
const OWN: Partial<Record<CueSound, string>> = { off: LEAVING, on: BACK_ON, lost: NO_PLACE, stop: STOPPED };

// The same as CuePlayer.java#buzz.
const LONG = 26;
const SHORT = 9;
const buzzOf = (key: CueSound): number[] => (cueSide(key) === 'left' ? [LONG] : cueSide(key) === 'right' ? [SHORT, SHORT] : onlySpoken(key) ? [] : key === 'on' || key === 'end' ? [SHORT] : [14, 14, 14]);

// Two columns: what begins left stands left.
const IN_ORDER: readonly CueSound[] = ['left', 'right', 'left-left', 'right-right', 'left-right', 'right-left', 'roundLeft', 'roundRight', 'exitLeft', 'exitRight', 'roundStraight', 'around', 'wrongWay', 'off', 'on', 'lost', 'end', 'stop'];

/** The arrow of a cue, or its own drawing for one without a turn. */
export function CueIcon({ name, size = 30 }: { name: CueSound; size?: number }) {
  const own = OWN[name];
  if (!own) return <CueSign sign={name} size={size} />;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={own} /></svg>;
}

export function CueLegend({ choice, onBack }: { choice: CueChoice; onBack: () => void }) {
  const [playing, setPlaying] = useState<CueSound>();
  const [note, setNote] = useState<string>();
  const clear = useRef({ gone: false, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  useEffect(() => {
    const c = clear.current;
    c.gone = false;
    return () => {
      c.gone = true;
      clearTimeout(c.timer);
    };
  }, []);
  const labels = cueLabels();
  const dim = { color: 'var(--color-ink-dim)' };

  async function play(key: CueSound) {
    setPlaying(key);
    const said = await playCue(choice, key);
    if (clear.current.gone) return;
    setNote(said);
    clearTimeout(clear.current.timer);
    clear.current.timer = setTimeout(() => setPlaying((now) => (now === key ? undefined : now)), 900);
  }

  return (
    <div className="flex flex-col gap-3">
      <ViewHead title={guideText.legend} onBack={onBack} />
      <div className="flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)' }}>
        <CueSign sign="straight" size={30} />
        <p className="min-w-0 flex-1 text-[15px] font-semibold leading-tight">{guideText.straight}</p>
        <p className="text-[15px]" style={dim}>{guideText.straightSound}</p>
      </div>
      <p role="status" className="text-[13px] leading-snug" style={note ? { color: 'var(--color-warning)' } : dim}>{note ?? (choice.kind === 'silent' ? guideText.legendFeel : choice.vibrate ? guideText.legendBoth : guideText.legendHow)}</p>
      <div className="grid grid-cols-2 gap-2">
        {IN_ORDER.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => void play(key)}
            className="flex min-h-[68px] items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition-colors duration-200"
            style={{ borderColor: playing === key ? 'var(--color-ink)' : 'var(--color-control-border)', background: 'var(--color-surface)' }}
          >
            <span className="shrink-0"><CueIcon name={key} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] leading-tight">{labels[key]}</span>
              {choice.vibrate && <span className="mt-1.5 flex gap-1" aria-hidden="true">{buzzOf(key).map((width, i) => <span key={i} className="h-1 rounded-full" style={{ width, background: 'var(--color-ink-dim)' }} />)}</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
