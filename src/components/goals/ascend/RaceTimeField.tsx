// A goal time as text: 49:30, 49.30 or 1:45:00 (raceTimeInput.ts). The phone shows its number keys, and the colons come
// by themselves. A time that cannot be read gives a short message
// below the field, and onProblem tells the parent.

import { useEffect, useId, useRef, useState } from 'react';
import { RIEGEL_MAX_KM } from '../../../engine/running/racePrediction';
import { parseRaceTime, raceTimeText, typedRaceTime } from '../../../engine/goals/raceTimeInput';

const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };

// An ordinary time for the distance, so the example has the right number of digits.
const exampleTime = (km = 10): string => (km <= 5 ? '24:30' : km <= 10 ? '49:30' : km <= RIEGEL_MAX_KM ? '1:49:30' : '3:49:30');

export function RaceTimeField({ label, value, km, onChange, onProblem, helper, gap }: {
  label: string;
  value: number | undefined;
  /** In km. A time outside the reasonable range for this distance gets a message. */
  km?: number;
  onChange: (minutes: number | undefined) => void;
  onProblem: (problem: string | undefined) => void;
  helper?: string;
  /** The gap to your goal time as a plain fact below the helper line, never a question. */
  gap?: string;
}) {
  const id = useId();
  const [text, setText] = useState(() => raceTimeText(value));
  const [problem, setProblem] = useState<string | undefined>();

  // What this field itself passed on last. When another value comes from outside, the text follows it.
  const sent = useRef(value);
  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value;
    setText(raceTimeText(value));
    setProblem(undefined);
    onProblem(undefined);
  }, [value, onProblem]);

  // Another distance reads the typed time again, and says at once when it no longer fits.
  const lastKm = useRef(km);
  useEffect(() => {
    if (lastKm.current === km) return;
    lastKm.current = km;
    const parsed = parseRaceTime(text, km);
    setProblem(parsed.problem);
    onProblem(parsed.problem);
    sent.current = parsed.problem ? undefined : parsed.minutes;
    onChange(sent.current);
  }, [km, text, onChange, onProblem]);

  // A field that disappears takes its message along.
  useEffect(() => () => onProblem(undefined), [onProblem]);

  function handle(typed: string, caret: number | null) {
    // Halfway the text a digit is being corrected: new colons would move the caret to the end. Three digits together do
    // need them, because the number keys have no colon.
    const raw = caret === null || caret === typed.length || /\d{3}/.test(typed) ? typedRaceTime(typed) : typed;
    setText(raw);
    const parsed = parseRaceTime(raw, km);
    // No message about a half-typed time; it comes when you leave the field.
    setProblem(undefined);
    onProblem(parsed.problem);
    sent.current = parsed.problem ? undefined : parsed.minutes;
    onChange(sent.current);
  }

  function finish() {
    const parsed = parseRaceTime(text, km);
    setProblem(parsed.problem);
    if (!parsed.problem && parsed.minutes !== undefined) setText(raceTimeText(parsed.minutes));
  }

  return (
    <div>
      <label htmlFor={id} className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{label}</label>
      <div className="relative mt-1">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={exampleTime(km)}
          value={text}
          onChange={(e) => handle(e.target.value, e.target.selectionStart)}
          onBlur={finish}
          aria-invalid={problem ? true : undefined}
          className="min-h-[44px] w-full min-w-0 rounded-lg border bg-transparent px-2.5 py-1.5 text-sm tabular-nums"
          style={fieldStyle}
        />
      </div>
      {problem && <p className="mt-1 text-xs" style={{ color: 'var(--color-warning)' }} aria-live="polite">{problem}</p>}
      {helper && !problem && <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{helper}</p>}
      {gap && !problem && <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{gap}</p>}
    </div>
  );
}
