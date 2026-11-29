import { useState } from 'react';
import type { GeneralReadiness } from '../../engine/goalReadinessFor';
import { Card, Eyebrow, StatusPill } from '../ui';
import { ladderRowLabel } from '../../engine/ladderDots';
import { LadderRow } from './LadderRow';
import { LadderSheet } from './LadderSheet';
import { LadderAddRow, LadderAddSheet, LadderAddNotice, type LadderAddProps } from './LadderAddNotice';

// Algemeen sterk met eigen gewicht op de Ascend-tab (docs/beslissingen/2026-11-09-calisthenics-algemeen.md): per
// ladder één rij met de trap als stippen en de naam van de volgende stap, en één zin samen. Geen percentage en geen
// datum. Alles komt uit engine/goalReadinessFor.ts#generalReadinessFor. IJsblauw voor een ladder die hoger staat dan bij
// de start (status), geen mint. Verschijnt met mx-row-in: in Rustig en Uit meteen op de eindstand. Een tik op een rij
// opent het blad van die ladder (het werk, de toets en Weghalen). Een open voorstel is de eerste rij van de kaart;
// Liever niet en Akkoord staan in zijn blad, Ongedaan maken daarna onder de kaart (LadderAddNotice.tsx,
// docs/beslissingen/2026-11-26-calisthenics-voorstel-benen-en-romp.md). Hoogstens één voorstel tegelijk.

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
