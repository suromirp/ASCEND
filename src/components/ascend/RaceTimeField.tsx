// ASCEND: het veld voor een doeltijd. Typ 49:30 of 1:45:00 (ook 49.30); bij een tijd die niet te lezen is
// staat er een korte melding onder het veld, en de ouder weet het via onProblem (engine/raceTimeInput.ts).

import { useEffect, useId, useRef, useState } from 'react';
import { parseRaceTime, raceTimeText } from '../../engine/raceTimeInput';

const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };

export function RaceTimeField({ label, value, km, onChange, onProblem, helper, gap }: {
  label: string;
  value: number | undefined;
  // De afstand: een tijd buiten het redelijke bereik voor die afstand krijgt een melding.
  km?: number;
  onChange: (minutes: number | undefined) => void;
  onProblem: (problem: string | undefined) => void;
  helper?: string;
  // Het gat tot je doeltijd als droog feit (engine/gapMoments.ts, moment 1), onder de hulpregel. Nooit een vraag.
  gap?: string;
}) {
  const id = useId();
  const [text, setText] = useState(() => raceTimeText(value));
  const [problem, setProblem] = useState<string | undefined>();

  // Wat dit veld zelf als laatste doorgaf. Komt er van buiten een andere waarde, dan volgt de tekst die.
  const sent = useRef(value);
  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value;
    setText(raceTimeText(value));
    setProblem(undefined);
    onProblem(undefined);
  }, [value, onProblem]);

  // Een andere afstand leest de getypte tijd opnieuw, en meldt het meteen als hij er niet meer bij past.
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

  // Een veld dat verdwijnt neemt zijn melding mee.
  useEffect(() => () => onProblem(undefined), [onProblem]);

  function handle(raw: string) {
    setText(raw);
    const parsed = parseRaceTime(raw, km);
    // Tijdens het typen zeggen we niets over een half getypte tijd; de melding komt bij het verlaten van het veld.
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
      {gap && !problem && <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{gap}</p>}
    </div>
  );
}
