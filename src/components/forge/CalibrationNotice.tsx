// De ijkset (engine/calibration.ts, docs/beslissingen/2026-11-09-ijkset.md): eens per vier weken een voorstel voor een
// extra set bij één hoofdoefening, zo ver als netjes gaat. Pas na Akkoord komt de set erbij; Niet nu laat de training
// zoals hij was en de kaart komt de volgende keer terug.

import { Eyebrow, SecondaryButton } from '../ui';
import { TextButton } from '../TextButton';

export function CalibrationNotice({ name, phase: state, onAccept, onLater, onSettings }: { name: string; phase: 'open' | 'added' | 'gone'; onAccept: () => Promise<void>; onLater: () => void; onSettings: () => void }) {
  const ink = { color: 'var(--color-ink)' };
  const accept = () => void onAccept();
  return (
    <div className="mx-row-in mb-2" role="group" aria-label="IJkset" data-testid="forge-ijkset">
      <Eyebrow tone="var(--color-ink-dim)">IJkset</Eyebrow>
      <div className="mt-2 flex flex-col gap-1.5">
        {state === 'open' ? (
          <>
            <p className="text-sm leading-relaxed" style={ink}>Eens per vier weken ijk je je gevoel voor wat je over hebt. Nog één set bij {name}, zo ver als netjes gaat?</p>
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Er komt een set bij met nog één over als doel. Daarna kies je zoals altijd hoeveel je over had.</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3">
              <TextButton tone="dim" onClick={onLater}>Niet nu</TextButton>
              {/* Akkoord is het ene mint accent van de kaart (I-189): kopje en Niet nu zijn gedempt. De gevulde mint knop is hier al van
                Afronden in de kop, dus Akkoord is de omlijnde knop met een zachte mint vulling. */}
              <SecondaryButton onClick={accept} className="bg-[color-mix(in_srgb,var(--color-action)_18%,transparent)]">Akkoord</SecondaryButton>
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
