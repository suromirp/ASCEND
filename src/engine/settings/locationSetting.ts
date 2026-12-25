// The setting "Je locatie", off by default. On means that ASCEND may ask for your place now, for the weather and for
// where you are on a stage. Only the rounded place of the weather (homeLocation) is stored; positions on a stage stay
// in memory.
// Someone whose weather already follows the place "Mijn locatie" and who never touched this setting counts as on.

import type { LocateFailure } from '../../utils/geolocation';
import { isMyLocation, type LocationPermission } from '../weather/weatherLocation';
import { followsLocation, type OverviewSettings } from './overviewSettings';
import { weatherText } from '../../text/weather';

interface LocationSettings {
  locationOn?: boolean;
  homeLocation?: { name: string };
  overviews?: OverviewSettings;
}

export function locationEnabled(s: LocationSettings): boolean {
  if (typeof s.locationOn === 'boolean') return s.locationOn;
  return isMyLocation(s.homeLocation);
}

export function locationSummary(s: LocationSettings): { checked: boolean } {
  return { checked: locationEnabled(s) };
}

// What you see when turning it on fails. The setting then stays off.
export function locationFailureText(reason: LocateFailure): string {
  switch (reason) {
    case 'unsupported':
      return 'Deze browser kan je locatie niet bepalen, dus Je locatie blijft uit.';
    case 'denied':
      return 'Je telefoon of browser staat je locatie niet toe, dus Je locatie blijft uit. Je kunt het toestaan in de instellingen van je telefoon of browser en het dan opnieuw proberen.';
    case 'timeout':
      return 'Je locatie kwam niet binnen tien seconden, dus Je locatie blijft uit. Probeer het buiten of met een beter bereik nog eens.';
    default:
      return 'Je locatie is nu niet beschikbaar, dus Je locatie blijft uit. Controleer of de locatie van je telefoon aan staat en probeer het nog eens.';
  }
}

// A place you searched yourself stays (engine/weather/weatherLocation.ts). Returns its name, or undefined when the
// weather may use your location.
export function locationKeepsSearchedPlace(place: { name: string } | undefined): string | undefined {
  return place && !isMyLocation(place) ? place.name : undefined;
}

export function searchedPlaceNote(name: string): string {
  return `Je weer blijft op ${name}, want die plaats koos je zelf. Kies op het Weer-scherm Gebruik mijn locatie om je plek te volgen.`;
}

// On the line of a stage: your place cannot be found, or does not fit the stage.
export function stageLocateFailureText(reason: LocateFailure | 'away'): string {
  switch (reason) {
    case 'away':
      return 'Je bent niet in de buurt van de etappe van vandaag, dus er is geen afstand om te tonen.';
    case 'denied':
      return 'Je telefoon of browser staat je locatie niet toe, dus de afstand tot het eind van je etappe ontbreekt. Je kunt het toestaan in de instellingen van je telefoon of browser.';
    case 'timeout':
      return 'Je plek kwam niet binnen tien seconden. Probeer het nog eens als je beter bereik hebt.';
    case 'unsupported':
      return 'Deze browser kan je plek niet bepalen, dus de afstand tot het eind van je etappe ontbreekt.';
    default:
      return 'Je plek is nu niet beschikbaar. Controleer of de locatie van je telefoon aan staat.';
  }
}

// The weather only follows your place when both "Je locatie" and "Weer volgt je locatie" are on.
export function weatherFollowsLocation(s: LocationSettings): boolean {
  return locationEnabled(s) && followsLocation(s.overviews);
}

// A device that still has to ask never gets a window by itself.
export function autoLocateAllowed(permission: LocationPermission): boolean {
  return permission === 'granted';
}

// "Gebruik mijn locatie" on the Weer screen also turns "Je locatie" on, and says so.
export function weatherLocateText(wasOn: boolean): string {
  return wasOn
    ? weatherText.located
    : weatherText.locatedAndOn;
}
