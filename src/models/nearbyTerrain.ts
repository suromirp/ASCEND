// ASCEND: wat er rond een plek ligt voor een heuvel- of traptraining. Provider-neutraal: de bron
// staat in `source`, geen veld draagt de naam van een leverancier (integrations/overpass.ts vult
// deze vormen). Een cache op dit toestel, nooit in een back-up.

import type { WeatherPlace } from './weather';

// 'water' en 'wood' (bos, park of groen) komen uit hetzelfde verzoek en dienen alleen Andere lus, Soort.
export type TerrainKind = 'hill' | 'steps' | 'dirt_path' | 'sports_ground' | 'track' | 'water' | 'wood';

export interface TerrainFeature {
  kind: TerrainKind;
  // Positie van het ding zelf (openbare kaartgegevens), op vier decimalen.
  lat: number;
  lon: number;
  distanceM: number; // hemelsbreed vanaf de afgeronde plek
  // Hoeveel hoger dan de plek, voor een heuvel of helling; ontbreekt zonder hoogtegegevens.
  heightM?: number;
}

export interface NearbyTerrain {
  source: 'osm';
  fetchedAt: string;
  place: WeatherPlace; // afgerond op twee decimalen, zoals bij het weer
  radiusM: number;
  features: TerrainFeature[];
  // Water en bos zijn erbij gevraagd (de tweede stap, alleen voor Andere lus, Soort). Ontbreekt: alleen hellingen,
  // trappen en paden; Soort vraagt ze dan apart.
  scenery?: true;
  // Alleen in een antwoord, nooit bewaard (I-219): de kaart is over zijn tijd, of hij is van een bewaarde plek hier
  // vlakbij omdat die van dit punt niet binnenkwam. De planner noemt hem dan een oude kaart.
  stale?: true;
}

// Waarom de kaart van de omgeving niet binnenkwam (I-172), per server die het probeerde, zodat het blad het in één
// droge zin kan zeggen. Geen adres en geen plek: alleen de soort, de status en de duur.
// timeout: geen antwoord binnen de grens (ook een server die zelf meldt dat zijn tijd op was).
// refused: de server antwoordde met een foutstatus (429 te veel vragen, 504 te druk).
// network: geen verbinding terwijl de telefoon netwerk heeft (verbroken, geweigerd door de browser of CORS).
// offline: de telefoon zelf had geen netwerk.
// unreadable: een antwoord zonder bruikbare lijst.
export type TerrainFailureKind = 'timeout' | 'refused' | 'network' | 'offline' | 'unreadable';

export interface TerrainServerFailure {
  server: 'main' | 'spare';
  kind: TerrainFailureKind;
  status?: number;
  ms: number; // hoe lang de poging duurde
}

export interface TerrainFailure {
  at: string;
  tries: TerrainServerFailure[];
  // De zoektocht wachtte niet langer (de kaart kan daarna nog binnenkomen): zoveel seconden.
  gaveUpAfterS?: number;
}
