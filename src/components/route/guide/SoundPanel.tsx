import { guideText } from '../../../text/guide';
import type { RunSound } from './useRunSound';

const DRAWN: Record<RunSound, string> = {
  word: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  tone: 'M9 18V5.5l10-2V16M4 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M14 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
  silent: 'M10 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM4.5 8.5v7M19.5 8.5v7M1.8 10.500v3M22.2 10.500v3',
  off: 'M4 9.500v5h3.500L12 18.500v-13L7.5 9.500ZM16 9.500l5 5M21 9.500l-5 5',
};

export function SoundSign({ sound }: { sound: RunSound }) {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={DRAWN[sound]} /></svg>;
}

/** Four large tiles, because you tap them while running. */
export function SoundPanel({ now, busy, problem, onPick }: { now: RunSound; busy: boolean; problem: string | undefined; onPick: (sound: RunSound) => void }) {
  return (
    <div className="pointer-events-auto mx-3 mb-3 rounded-3xl border p-2.5" style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)' }}>
      <div role="radiogroup" aria-label={guideText.cue} aria-busy={busy} className="grid grid-cols-4 gap-2">
        {(['word', 'tone', 'silent', 'off'] as const).map((sound) => (
          <button key={sound} type="button" role="radio" aria-checked={sound === now} disabled={busy} onClick={() => onPick(sound)} className="flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold disabled:opacity-60" style={sound === now ? { background: 'var(--color-ink)', color: 'var(--color-bg)' } : { background: 'var(--color-raised)', color: 'var(--color-ink)' }}>
            <SoundSign sound={sound} />
            {guideText.runSounds[sound]}
          </button>
        ))}
      </div>
      {problem && <p role="alert" className="mt-2 px-1 text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{problem}</p>}
    </div>
  );
}
