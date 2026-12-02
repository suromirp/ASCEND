// ASCEND: het veld voor een doeltijd. Typ 49:30 of 1:45:00 (ook 49.30); bij een tijd die niet te lezen is
// staat er een korte melding onder het veld, en de ouder weet het via onProblem (engine/raceTimeInput.ts).

import { useEffect, useId, useState } from 'react';
import { parseRaceTime, raceTimeText } from '../../engine/raceTimeInput';

const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };

export function RaceTimeField({ label, value, onChange, onProblem, helper }: {
  label: string;
  value: number | undefined;
  onChange: (minutes: number | undefined) => void;
  onProblem: (problem: string | undefined) => void;
  helper?: string;
}) {
  const id = useId();
  const [text, setText] = useState(() => raceTimeText(value));
  const [problem, setProblem] = useState<string | undefined>();

  // Een veld dat verdwijnt neemt zijn melding mee.
  useEffect(() => () => onProblem(undefined), [onProblem]);

  function handle(raw: string) {
    setText(raw);
    const parsed = parseRaceTime(raw);
    // Tijdens het typen zeggen we niets over een half getypte tijd; de melding komt bij het verlaten van het veld.
    setProblem(undefined);
    onProblem(parsed.problem);
    onChange(parsed.problem ? undefined : parsed.minutes);
  }

  function finish() {
    const parsed = parseRaceTime(text);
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
          inputMode="text"
          autoComplete="off"
          placeholder="49:30"
          value={text}
          onChange={(e) => handle(e.target.value)}
          onBlur={finish}
          aria-invalid={problem ? true : undefined}
          className="min-h-[44px] w-full min-w-0 rounded-lg border bg-transparent px-2.5 py-1.5 text-sm tabular-nums"
          style={fieldStyle}
        />
      </div>
      {problem && <p className="mt-1 text-xs" style={{ color: 'var(--color-warning)' }} aria-live="polite">{problem}</p>}
      {helper && !problem && <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{helper}</p>}
    </div>
  );
}
