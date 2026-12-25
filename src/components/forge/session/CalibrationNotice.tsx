// The proposal for the calibration set: an extra set at one main exercise, as far as it goes well. Only "Akkoord"
// adds the set. "Niet nu" leaves the training as it was, and the card comes back next time.

import { Eyebrow, SecondaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';

export function CalibrationNotice({ name, phase: state, onAccept, onLater, onSettings }: { name: string; phase: 'open' | 'added' | 'gone'; onAccept: () => Promise<void>; onLater: () => void; onSettings: () => void }) {
  const ink = { color: 'var(--color-ink)' };
  const accept = () => void onAccept();
  return (
    <div className="mx-row-in mb-2" role="group" aria-label="IJkset" data-testid="forge-ijkset">
      <Eyebrow tone="var(--color-ink-dim)">IJkset</Eyebrow>
      <div className="mt-2 flex flex-col gap-1.5">
        {state === 'open' ? (
          <>
            <p className="text-sm leading-relaxed" style={ink}>Eens per vier weken een extra set bij {name} om te zien of je inschatting klopt. Zo zwaar dat je er nog één had kunnen doen.</p>
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Daarna kies je zoals altijd hoeveel je over had.</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3">
              <TextButton tone="dim" onClick={onLater}>Niet nu</TextButton>
              {/* "Akkoord" is the one mint accent of the card. It is outlined, because the filled mint button on
                  this screen is "Afronden" in the header. */}
              <SecondaryButton onClick={accept} className="bg-action-soft">Akkoord</SecondaryButton>
              <TextButton tone="dim" onClick={onSettings}>IJkset aanpassen</TextButton>
            </div>
          </>
        ) : (
          <p role="status" className="text-sm leading-relaxed" style={ink}>
            {state === 'added' ? `Er staat een set bij ${name}. Wil je hem toch niet, haal hem dan weg.` : `De ijkset bij ${name} staat er nu niet bij.`}
          </p>
        )}
      </div>
    </div>
  );
}
