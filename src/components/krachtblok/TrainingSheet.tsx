// ASCEND: de hele training uit het overzicht (stap 5), alleen lezen: oefening, sets en herhalingen.
import type { SessionTemplate } from '../../models/training';
import { Eyebrow } from '../ui';
import { ForgeSheet } from '../forge/parts';

export function TrainingSheet({ template, onClose }: { template: SessionTemplate; onClose: () => void }) {
  return (
    <ForgeSheet title={template.name} sub={`${template.durationVariants.full} min`} onClose={onClose}>
      {() => (
        <div className="flex flex-col gap-3">
          <Eyebrow>Oefeningen</Eyebrow>
          <ul className="flex flex-col">
            {(template.exercises ?? []).map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-3 border-t py-2 first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
                <span className="min-w-0 text-base leading-snug" style={{ color: 'var(--color-ink)' }}>{e.exerciseName}</span>
                <span className="shrink-0 text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{`${e.sets} × ${e.reps}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ForgeSheet>
  );
}
