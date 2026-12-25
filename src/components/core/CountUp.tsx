import { useCountUp, useMotionMode } from './motion';

// The end value is invisible in the same cell, so that the width is right at once and nothing jumps; screen readers
// read only that value.
export function CountUp({ value }: { value: number }) {
  const full = useMotionMode() === 'full';
  const ref = useCountUp(value, full);
  if (!full) return <>{value}</>;
  return (
    <span className="inline-grid">
      <span style={{ gridArea: '1 / 1', opacity: 0 }}>{value}</span>
      <span ref={ref} aria-hidden="true" style={{ gridArea: '1 / 1' }} />
    </span>
  );
}
