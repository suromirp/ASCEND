import type { StartAnswer } from '../../../engine/planning/beginnerQuestion';

// The last weeks as bars: every week, just started, or a gap in between. The low bars are weeks without sport.
const WEEKS: Record<StartAnswer, readonly number[]> = {
  regular: [16, 24, 20, 28, 24, 30],
  fresh: [4, 4, 8, 12, 17, 23],
  back: [24, 22, 4, 4, 10, 17],
};

export function StartPicture({ answer, on }: { answer: StartAnswer; on: boolean }) {
  return (
    <svg viewBox="0 0 96 40" className="mx-auto block w-full max-w-24">
      {WEEKS[answer].map((h, i) => (
        <rect key={i} x={10 + i * 13.4} y={38 - h} width={9} height={h} rx={h < 6 ? 2 : 3} fill={h < 6 ? 'var(--color-control-border)' : on ? 'var(--color-action)' : 'var(--color-ink-dim)'} />
      ))}
    </svg>
  );
}
