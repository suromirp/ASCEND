import { formatShortDateNL } from '../../../utils/dates';
import { useMemo } from 'react';
import { TrendLineChart } from '../../core/TrendLineChart';
import { forgePoints, isRepsBased } from '../../../engine/forge/session/forgeHistory';
import type { ExerciseView } from '../../../engine/forge/program/strengthHistory';
import { oneRmSeries } from '../../../engine/forge/program/strengthOneRm';
import type { OneRmView } from '../../../engine/forge/program/strengthSettings/strengthChoices';
import { kgLabel } from '../../../utils/kg';


export function ExerciseChart({
  view,
  mode,
  bodyKg,
  today,
  height,
}: {
  view: ExerciseView;
  mode: OneRmView;
  bodyKg: number | undefined;
  today: string;
  height: number;
}) {
  const exercise = view.history.exercise;
  const repsLed = isRepsBased(view);
  const assisted = exercise?.resistance === 'assisted_bodyweight';
  // With an assisted exercise the working weight is negative; adding body weight shows what you lift yourself.
  const chart = useMemo(() => {
    if (repsLed) {
      const pts = forgePoints(view, mode).map((p) => ({ label: formatShortDateNL(p.date, today), value: p.value }));
      return { points: pts, color: 'var(--color-progress)', note: 'De lijn toont de herhalingen van je beste set.' };
    }
    if (mode === 'work_weight') {
      const pts = forgePoints(view, 'work_weight').map((p) => ({ label: formatShortDateNL(p.date, today), value: assisted && bodyKg ? bodyKg + p.value : p.value }));
      return { points: pts, color: 'var(--color-action)', note: assisted ? (bodyKg ? 'De lijn laat zien hoeveel je zelf optilt: je lichaamsgewicht min de hulp. Hoger is sterker.' : 'De lijn laat de hulp zien. Hoger op de lijn is minder hulp, dus sterker.') : undefined };
    }
    const own = oneRmSeries(view.points).map((p) => ({ label: formatShortDateNL(p.date, today), value: p.kg }));
    return { points: own, color: 'var(--color-progress)', note: undefined };
  }, [view, mode, repsLed, assisted, bodyKg, today]);


  if (chart.points.length < 2) return <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>De lijn begint na de tweede training.</p>;
  return (
    <div className="font-sans tabular-nums">
      <TrendLineChart points={chart.points} color={chart.color} height={height} formatValue={(v) => (repsLed ? `${Math.round(v)} herh.` : assisted && mode === 'work_weight' && !bodyKg ? `hulp ${kgLabel(Math.abs(v))}` : kgLabel(Math.abs(v)))} />
      {chart.note && <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{chart.note}</p>}
    </div>
  );
}
