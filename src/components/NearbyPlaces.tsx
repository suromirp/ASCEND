// ASCEND: "In de buurt" in het blad Andere plek (I-216). Hoogstens drie benoemde plekken uit OpenStreetMap binnen
// het bereik van de training, met het hoogteverschil uit één hoogtetegel per plek (besluit
// docs/beslissingen/2026-11-29-hoogte-per-plek.md, ontwerp docs/visie/Ontwerp Avontuurlijke plekken.md). Een tik
// zet de start daar, zoals een zoekresultaat; er wordt niets bewaard en er verandert geen training. Zolang er niets
// is (laden, een fout) staat er niets: geen lege kop, geen foutregel. Zonder toestemming voor de kaart één korte
// hint waar je die geeft (I-222); de lijst vraagt zelf niets.

import { useEffect, useState } from 'react';
import { InfoButton } from './ui';
import { adventurePlacesNear } from '../storage/adventurePlaces';
import { hasTerrainConsent } from '../storage/nearbyTerrain';
import { withTimeout } from '../utils/withTimeout';
import { adventureKindWord, distanceLabel, reliefLabel, type AdventurePlace } from '../engine/adventurePlaces';
import type { FoundPlace } from '../engine/placeSearch';

export interface NearbyAsk {
  lat: number;
  lon: number;
  radiusKm: number;
  needsClimb: boolean;
  // Hoogte bij plekken in de buurt (instelling); uit = alleen soort en afstand.
  relief: boolean;
  exclude: string[];
}

export const NEARBY_PRIVACY_LINE =
  'Alleen je afgeronde start gaat naar OpenStreetMap. Per plek haalt ASCEND één hoogtetegel bij Mapterhorn: een vak van ongeveer 3 km, geen route en geen spoor. Kaartgegevens © OpenStreetMap.';

// Zonder toestemming: waar je hem geeft, in één zin. Dezelfde toestemming als heuvels zoeken en de lus op de kaart.
export const NEARBY_CONSENT_HINT = 'Plekken in de buurt zie je hier zodra ASCEND op de kaart mag zoeken.';
const CONSENT_LIMIT_MS = 3000;

const dim = { color: 'var(--color-ink-dim)' };

export function NearbyPlaces({ ask, onPick }: { ask: NearbyAsk; onPick: (found: FoundPlace) => void }) {
  const [places, setPlaces] = useState<AdventurePlace[]>([]);
  const [noConsent, setNoConsent] = useState(false);
  const [info, setInfo] = useState(false);
  const key = `${ask.lat}|${ask.lon}|${ask.radiusKm}|${ask.needsClimb}|${ask.relief}|${ask.exclude.join(',')}`;

  useEffect(() => {
    let live = true;
    void withTimeout(hasTerrainConsent(), CONSENT_LIMIT_MS).catch(() => true).then((ok) => {
      if (live) setNoConsent(!ok);
    });
    void adventurePlacesNear({ name: '', lat: ask.lat, lon: ask.lon }, ask.radiusKm, { relief: ask.relief, exclude: ask.exclude, needsClimb: ask.needsClimb }).then((found) => {
      if (live) setPlaces(found);
    });
    return () => {
      live = false;
    };
    // De sleutel vat de vraag samen: een nieuwe lijst alleen als de vraag echt anders is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (places.length === 0) return noConsent ? <NearbyConsentHint /> : null;
  const top = Math.max(...places.map((p) => p.reliefM ?? 0), 1);

  return (
    <section aria-label="In de buurt" className="mx-row-in flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs" style={dim}>In de buurt</span>
        <InfoButton compact label="Over plekken in de buurt" onClick={() => setInfo((v) => !v)} />
      </div>
      {info && <p className="animate-fade-in text-xs leading-snug" style={dim}>{NEARBY_PRIVACY_LINE}</p>}
      <ul className="flex flex-col gap-2">
        {places.map((p) => {
          const relief = reliefLabel(p);
          return (
            <li key={`${p.name}-${p.lat}-${p.lon}`}>
              <button
                type="button"
                onClick={() => onPick({ name: p.name, lat: p.lat, lon: p.lon })}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.98]"
                style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm" style={{ color: 'var(--color-ink)' }}>{p.name}</span>
                  <span className="text-xs" style={dim}>{adventureKindWord(p.kind)} · {distanceLabel(p.distanceM)}</span>
                </span>
                {relief && (
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-xs tabular-nums" style={{ color: p.flat ? 'var(--color-warning)' : 'var(--color-ink)' }}>{relief}</span>
                    {!p.flat && (
                      <span aria-hidden className="block h-1 w-12 overflow-hidden rounded-full" style={{ background: 'var(--color-track)' }}>
                        <span className="mx-chart-in block h-full rounded-full" style={{ width: `${Math.max(12, Math.round(((p.reliefM ?? 0) / top) * 100))}%`, background: 'var(--color-progress)' }} />
                      </span>
                    )}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function NearbyConsentHint() {
  return <p className="mx-row-in text-xs leading-snug" style={dim}>{NEARBY_CONSENT_HINT}</p>;
}
