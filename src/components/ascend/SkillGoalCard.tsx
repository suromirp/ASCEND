import { useState } from 'react';
import type { SkillReadiness } from '../../engine/goalReadinessFor';
import { Card, Eyebrow } from '../ui';
import { ladderRowLabel } from '../../engine/ladderDots';
import { LadderRow } from './LadderRow';
import { LadderSheet } from './LadderSheet';

// Een vaardigheid op de Ascend-tab (docs/beslissingen/2026-11-09-calisthenics-vaardigheidsdoel.md): de ladder als één
// rij met de trap als stippen, en eronder de naam van de stap waar je naartoe werkt. Geen percentage en geen oordeel
// over het doel. Het werk (readiness.work), de toets en de regel (readiness.line) staan in het blad van de ladder, net
// als Weghalen. Alles komt uit engine/goalReadinessFor.ts#skillReadinessFor. Verschijnt met mx-row-in: in Rustig en
// Uit meteen op de eindstand. Een tik op de rij heeft een hoogte van min-h-[44px] of meer (LadderRow).

export function SkillGoalCard({ name, readiness, onRemove }: { name: string; readiness: SkillReadiness; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const below = readiness.nextName ?? readiness.line;
  return (
    <Card className="mx-row-in flex flex-col gap-1" aria-label={`Vaardigheid ${name}`}>
      <div>
        <Eyebrow>Vaardigheid</Eyebrow>
        <h2 className="mt-1 font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{name}</h2>
      </div>
      <LadderRow name={readiness.ladderName} steps={readiness.steps} below={below} label={ladderRowLabel(readiness.ladderName, readiness.steps, below)} onOpen={() => setOpen(true)} />
      {open && (
        <LadderSheet
          eyebrow={`Vaardigheid · ${name}`}
          title={readiness.ladderName}
          steps={readiness.steps}
          work={readiness.work}
          line={readiness.line}
          removeLabel="Weghalen"
          onRemove={onRemove}
          onClose={() => setOpen(false)}
        />
      )}
    </Card>
  );
}
