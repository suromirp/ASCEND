// The lines above the exercises in the workout screen: proposals, notices and the panel for tired legs.

import type { ReactNode } from 'react';
import { previewDayLine } from '../../../engine/history/sessionActions';
import type { Program } from '../../../models/program';
import { MountainMuscleNotice } from '../muscles/MountainMuscleNotice';
import { CalibrationNotice } from './CalibrationNotice';
import { TextButton } from '../../core/TextButton';
import { StepProposalNotice } from './StepProposalNotice';

export function ForgeIntro({ templateId, date, program, preview, readOnly, mountainNotice, stepNotice, calibration, capLine, startLine, lightLine, restartStop, rampLine, rampFull, legLine, legPanel, gymLine, mergeLine, orderLine }: {
  templateId: string;
  date: string;
  program?: Program | null;
  preview: boolean;
  readOnly: boolean;
  mountainNotice: boolean;
  stepNotice: boolean;
  calibration?: { name: string; phase: 'open' | 'added' | 'gone'; onAccept: () => Promise<void>; onLater: () => void; onSettings: () => void };
  capLine: string | undefined;
  // Above the first strength training of the start: choose a weight that feels light.
  startLine?: string;
  // A light week, in ice blue at the top.
  lightLine?: string;
  // Stopping the calm restart, for as long as nothing is ticked.
  restartStop?: { busy: boolean; note?: string | undefined; stop: () => Promise<void>; label: string };
  // The build-up of a new block: the line and "Deze week volle volume", for as long as nothing is ticked.
  rampLine?: string;
  rampFull?: { busy: boolean; note?: string | undefined; stop: () => Promise<void>; label: string };
  legLine: string | undefined;
  legPanel: ReactNode;
  // The active gym with the button to switch.
  gymLine?: ReactNode;
  // Merged with a missed training.
  mergeLine?: string;
  // Once, in a block that already ran when the exercises got their new order.
  orderLine?: string;
}) {
  if (!(gymLine || lightLine || rampLine || legLine || readOnly || capLine || startLine || mountainNotice || stepNotice || calibration || mergeLine || orderLine)) return null;
  return (
    <div className="flex flex-col gap-1 px-4 pt-3">
      {gymLine}
      {mountainNotice && <MountainMuscleNotice onlyFor={templateId} className="mb-2" />}
      {stepNotice && <StepProposalNotice templateId={templateId} date={date} />}
      {calibration && <CalibrationNotice {...calibration} />}
      {lightLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-status)' }} data-testid="forge-lichte-week">{lightLine}</p>}
      {lightLine && restartStop && (
        <div className="flex">
          <TextButton tone="ink" onClick={() => void restartStop.stop()} disabled={restartStop.busy}>{restartStop.busy ? 'Bezig…' : restartStop.label}</TextButton>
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
      {orderLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-volgorde">{orderLine}</p>}
      {capLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-ingekort">{capLine}</p>}
      {startLine && !readOnly && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-eerste-gewicht">{startLine}</p>}
      {preview && <p className="text-xs tabular-nums leading-snug" style={{ color: 'var(--color-ink)' }}>{previewDayLine(date, program)}</p>}
      {preview && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Zo staat hij klaar. Afvinken kan op de dag zelf.</p>}
      {legPanel ?? (legLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{legLine}</p>)}
    </div>
  );
}
