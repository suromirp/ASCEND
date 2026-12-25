import { useState } from 'react';
import type { SkillReadiness } from '../../../engine/goals/goalReadinessFor';
import { Card, Eyebrow } from '../../core/ui';
import { ladderRowLabel } from '../../../engine/forge/program/ladderDots';
import { LadderRow } from './LadderRow';
import { LadderSheet } from './LadderSheet';

// No percentage and no judgement of the goal. The work, the test and Weghalen are in the sheet of the ladder.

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
