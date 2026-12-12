// De regels boven de oefeningen in het workoutscherm van Forge: het voorstel Spieren voor de berg, het voorstel
// voor een stap op een calisthenicsladder (StepProposalNotice.tsx), de regel
// "Ingekort tot", wat alleen kijken inhoudt en het paneel of de regel voor vermoeide benen.

import type { ReactNode } from 'react';
import { RESTART_STOP } from '../../engine/restartAfterBreak';
import { previewDayLine } from '../../engine/sessionActions';
import type { Program } from '../../models/program';
import { MountainMuscleNotice } from '../MountainMuscleNotice';
import { CalibrationNotice } from './CalibrationNotice';
import { TextButton } from '../TextButton';
import { StepProposalNotice } from './StepProposalNotice';

export function ForgeIntro({ templateId, date, program, preview, readOnly, mountainNotice, stepNotice, calibration, capLine, startLine, lightLine, restartStop, rampLine, rampFull, legLine, legPanel, gymLine, mergeLine }: {
  templateId: string;
  date: string;
  program?: Program | null;
  preview: boolean;
  readOnly: boolean;
  mountainNotice: boolean;
  stepNotice: boolean;
  calibration?: { name: string; phase: 'open' | 'added' | 'gone'; onAccept: () => Promise<void>; onLater: () => void; onSettings: () => void };
  capLine: string | undefined;
  // Boven de eerste krachttraining van de start: kies een gewicht dat licht voelt (engine/beginnerPlan.ts#firstStrengthLine).
  startLine?: string;
  // Een lichte week: in ijsblauw bovenaan (engine/lightWeek.ts#LIGHT_WORKOUT_LINE).
  lightLine?: string;
  // Rustig terug beginnen (fase 6): stoppen, zolang er niets is afgevinkt (useRestartStop.ts).
  restartStop?: { busy: boolean; note?: string | undefined; stop: () => Promise<void> };
  // De opbouw van een nieuw blok (I-385): de regel en "Deze week volle volume", zolang er niets is afgevinkt.
  rampLine?: string;
  rampFull?: { busy: boolean; note?: string | undefined; stop: () => Promise<void>; label: string };
  legLine: string | undefined;
  legPanel: ReactNode;
  // De actieve sportschool met Wisselen (I-383, GymDevice.tsx#GymLine), bovenaan.
  gymLine?: ReactNode;
  // Samengevoegd met een gemiste training (I-382, engine/mergeProposal.ts#mergeHostLine).
  mergeLine?: string;
}) {
  if (!(gymLine || lightLine || rampLine || legLine || readOnly || capLine || startLine || mountainNotice || stepNotice || calibration || mergeLine)) return null;
  return (
    <div className="flex flex-col gap-1 px-4 pt-3">
      {gymLine}
      {mountainNotice && <MountainMuscleNotice onlyFor={templateId} className="mb-2" />}
      {stepNotice && <StepProposalNotice templateId={templateId} date={date} />}
      {calibration && <CalibrationNotice {...calibration} />}
      {lightLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-status)' }} data-testid="forge-lichte-week">{lightLine}</p>}
      {lightLine && restartStop && (
        <div className="flex">
          <TextButton tone="ink" onClick={() => void restartStop.stop()} disabled={restartStop.busy}>{restartStop.busy ? 'Bezig…' : RESTART_STOP}</TextButton>
        </div>
      )}
      {restartStop?.note && <p className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }} role="alert">{restartStop.note}</p>}
      {rampLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-status)' }} data-testid="forge-opbouw">{rampLine}</p>}
      {rampLine && rampFull && (
        <div className="flex">
          <TextButton tone="ink" onClick={() => void rampFull.stop()} disabled={rampFull.busy}>{rampFull.busy ? 'Bezig…' : rampFull.label}</TextButton>
        </div>
      )}
      {rampFull?.note && <p className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }} role="alert">{rampFull.note}</p>}
      {mergeLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-samengevoegd">{mergeLine}</p>}
      {capLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-ingekort">{capLine}</p>}
      {startLine && !readOnly && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-eerste-gewicht">{startLine}</p>}
      {preview && <p className="text-xs tabular-nums leading-snug" style={{ color: 'var(--color-ink)' }}>{previewDayLine(date, program)}</p>}
      {preview && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Zo staat hij klaar. Afvinken kan op de dag zelf.</p>}
      {legPanel ?? (legLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{legLine}</p>)}
    </div>
  );
}
