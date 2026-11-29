// ASCEND: een ijkpaar voor de hoogtemeters (stap 3 van Hoogtemeters met precisie,
// docs/beslissingen/2026-11-29-hoogte-ijken.md). Bij het importeren van een loop met spoor rekent de app de
// stijging uit de hoogtekaart langs dat spoor, met dezelfde teller als een lus. Bewaard worden alleen twee
// getallen (horloge en kaart) en de kaarthoogte op de punten van de lijn van de loop (`runDetail.line`), nooit
// het spoor zelf.
//
// Afgeleid en append-only zoals `runDetail`: één keer toegevoegd, gebonden aan de totalen waarvoor hij is
// gemaakt (`wholeKm`, `wholeMinutes`), nooit een verandering van een gemeten getal. Het getal van de loop blijft
// dat van het horloge (besluit 23 november: één getal per loop); dit paar wordt nergens als getal getoond.
import type { HeightSource, LineHeightKind } from './route';

export interface HeightCheck {
  version: 1;
  // De bron van de kaart (generiek, nooit een leveranciersveld) en welke soort hoogte ze gaf.
  source: HeightSource;
  kind: LineHeightKind;
  // In Nederland nagemeten bij PDOK op de top en de voet van de lijn.
  checked?: 'pdok';
  // De totalen van het log waarvoor het paar gemaakt is.
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  // De stijging volgens het horloge (het getal van het log) en volgens de kaart langs het spoor, in meters.
  watchGainM: number;
  modelGainM: number;
  // De kaarthoogte op elk punt van `runDetail.line` (zelfde lengte als `line.distM`), voor de lijn in het
  // hoogteprofiel. Afwezig als de loop geen lijn had.
  line?: (number | null)[];
}
