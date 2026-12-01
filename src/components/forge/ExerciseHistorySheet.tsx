// ASCEND: de volledige geschiedenis van een oefening op Forge, in een onderblad
// (Sheet, dus de terugknop sluit het). Bovenaan de grafiek, daaronder elke training
// met de datum, de zwaarste set, het volume en de 1RM van ASCEND. Het rekenwerk staat in engine/forgeHistory.ts.

import { formatShortDateNL } from '../../utils/dates';
import { useMemo } from 'react';
import { ExerciseChart } from './ExerciseChart';
import { Sheet } from '../settings/Sheet';
import { historyRows, isRepsBased } from '../../engine/forgeHistory';
import { repsLabel, topSetText } from '../../engine/forgeText';
import type { ExerciseView } from '../../engine/strengthHistory';
import type { OneRmView } from '../../engine/strengthSettings';
import { kgLabel } from '../../utils/kg';
import { exerciseById } from '../../data/exercises';
import { Eyebrow } from '../ui';
import type { OtherDeviceRow } from '../../engine/otherDevice';


export function ExerciseHistorySheet({
  view,
  mode,
  bodyKg,
  today,
  others = [],
  onClose,
}: {
  view: ExerciseView;
  mode: OneRmView;
  bodyKg: number | undefined;
  today: string;
  // Dezelfde beweging op een ander toestel (engine/otherDevice.ts), het laatst gebruikte eerst.
  others?: OtherDeviceRow[];
  onClose: () => void;
}) {
  const { history } = view;
  const exercise = history.exercise;
  const rows = useMemo(() => historyRows(view), [view]);

  const repsLed = isRepsBased(view);
  const oldest = rows[rows.length - 1];
  const newest = rows[0];

  return (
    <Sheet
      eyebrow="Geschiedenis"
      title={history.name}
      line={rows.length > 0 ? `${rows.length} ${rows.length === 1 ? 'training' : 'trainingen'}, van ${formatShortDateNL(oldest.date, today)} tot ${formatShortDateNL(newest.date, today)}.` : undefined}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4 pb-4">
        <ExerciseChart view={view} mode={mode} bodyKg={bodyKg} today={today} height={110} />

        <div className="flex flex-col">
          {rows.map((r) => {
            const top = repsLed ? (r.bestReps !== undefined ? repsLabel(r.bestReps) : undefined) : topSetText(exercise, r.topWeightKg, r.topReps);
            return (
              <div key={r.logId} className="flex flex-col gap-1 border-t py-3" style={{ borderColor: 'var(--color-card-border)' }}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block font-sans text-sm font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{formatShortDateNL(r.date, today)}</span>
                    <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{r.trainingName}</span>
                  </span>
                  {top && (
                    <span className="shrink-0 text-right">
                      <span className="block font-sans text-sm font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{top}</span>
                      <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{repsLed ? 'beste set' : 'zwaarste set'}</span>
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 font-sans text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
                  {r.totalReps !== undefined && <span>Totaal {repsLabel(r.totalReps)}</span>}
                  {repsLed && r.topWeightKg !== undefined && <span>Met {kgLabel(r.topWeightKg)}</span>}
                  {r.volumeKg !== undefined && <span>Volume {kgLabel(r.volumeKg, 0)}</span>}
                  <span>{r.workSetCount} {r.workSetCount === 1 ? 'werkset' : 'werksets'}</span>
                  {r.ascendKg !== undefined && <span>1RM ASCEND {kgLabel(r.ascendKg)}</span>}
                </div>
              </div>
            );
          })}
        </div>

        {others.length > 0 && (
          <div className="flex flex-col">
            <Eyebrow>Ook op een ander toestel</Eyebrow>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Zoals je het logde. Een ander toestel weegt anders, dus de kilo's zijn niet te vergelijken.</p>
            {others.map((o) => {
              const top = o.weightKg !== undefined ? topSetText(exerciseById(o.key), o.weightKg, o.reps) : repsLabel(o.reps);
              return (
                <div key={o.key} className="mt-2 flex items-baseline justify-between gap-3 border-t py-3" style={{ borderColor: 'var(--color-card-border)' }}>
                  <span className="min-w-0">
                    <span className="block font-sans text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{o.name}</span>
                    {o.nuance && <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{o.nuance}</span>}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-sans text-sm font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{top}</span>
                    <span className="block text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{formatShortDateNL(o.date, today)}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Sheet>
  );
}
