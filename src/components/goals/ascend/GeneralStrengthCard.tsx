import { useState } from 'react';
import type { GeneralReadiness } from '../../../engine/goals/goalReadinessFor';
import { Card, Eyebrow, StatusPill } from '../../core/ui';
import { ladderRowLabel } from '../../../engine/forge/program/ladderDots';
import { LadderRow } from './LadderRow';
import { LadderSheet } from './LadderSheet';
import { LadderAddRow, LadderAddSheet, LadderAddNotice, type LadderAddProps } from './LadderAddNotice';

// One row per ladder and one sentence for all of them, without a percentage and without a date. Ice blue marks a
// ladder that is higher than at the start, because that is status. An open proposal is the first row, one at a time;
// its buttons are in its sheet, and "Ongedaan maken" comes under the card afterwards.

export function GeneralStrengthCard({ name, readiness, onRemove, proposal }: { name: string; readiness: GeneralReadiness; onRemove: () => void; proposal?: LadderAddProps }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [proposalOpen, setProposalOpen] = useState(false);
  const row = readiness.rows.find((r) => r.ladderId === openId);
  const pending = proposal && (proposal.state === 'open' || proposal.state === 'busy' || proposal.state === 'failed');
  return (
    <>
      <Card className="mx-row-in flex flex-col gap-1" aria-label={`Calisthenics ${name}`}>
        <div>
          <Eyebrow>Calisthenics · Algemeen</Eyebrow>
          <h2 className="mt-1 font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{name}</h2>
        </div>

        <div className="flex flex-col" aria-label="Ladders">
          {pending && <LadderAddRow text={proposal.text} onOpen={() => setProposalOpen(true)} />}
          {readiness.rows.map((r) => {
            const below = r.nextName ?? r.line;
            return (
              <div key={r.ladderId} className="border-b last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
                <LadderRow
                  name={r.ladderName}
                  steps={r.steps}
                  below={below}
                  badge={r.higher ? <StatusPill>Hoger</StatusPill> : undefined}
                  label={ladderRowLabel(r.ladderName, r.steps, below)}
                  onOpen={() => setOpenId(r.ladderId)}
                />
              </div>
            );
          })}
        </div>

        <p className="pt-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{readiness.line}</p>
      </Card>
      {proposal && !pending && <LadderAddNotice {...proposal} />}

      {row && (
        <LadderSheet
          eyebrow={`Calisthenics · ${name}`}
          title={row.ladderName}
          steps={row.steps}
          work={row.work}
          line={row.line}
          removeLabel={`${name} weghalen`}
          onRemove={onRemove}
          onClose={() => setOpenId(null)}
        />
      )}
      {proposalOpen && proposal && <LadderAddSheet {...proposal} onClose={() => setProposalOpen(false)} />}
    </>
  );
}
