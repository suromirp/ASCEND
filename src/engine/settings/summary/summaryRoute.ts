// What the rows of the weather and routes say.

import { offlineText } from '../../../text/offline';
import { choiceShort } from '../../../data/settingsChoices';
import { resolveRouteStyle } from '../../route/routeTarget';
import { resolveDriveFactor } from '../../route/placeAdvice';
import { resolveLongerForDrive } from '../../route/longerForDrive';
import { resolveRouteStart } from '../../route/routeStart';
import { resolveMapGround } from '../../route/routeMap';
import { resolveRouteSearch } from '../routeSearchSetting';
import { resolveWalkKm } from '../../route/walkPlan';
import { resolveRunOver, resolveAscentLean, resolveHeightCheckMode, resolveDriveLimit, resolveLoopPrioritySetting } from '../../route/routeClimbPlan';
import { resolveLoopBand, resolveLoopRepeat } from '../../route/planner/loopBand';
import { resolveOverviews } from '../overviewSettings';
import { resolveRunInsight } from '../../running/runInsightSettings';
import { isMyLocation } from '../../weather/weatherLocation';
import type { RowSummary, SettingsFacts } from './summaryTypes';
import { isOutOfSight } from '../fixedSettings';
import { ascentLengthValue } from '../diff/diffRouteRules';
import { countOn } from './summaryFormat';

export function routeRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;
  const o = resolveOverviews(s.overviews);
  const place = s.homeLocation;
  const follows = isMyLocation(place) && o.weatherFollowsLocation;

  switch (rowId) {
    case 'zonder-internet':
      return { sub: offlineText.rowLine };
    case 'bundel-weer': {
      // A switch that is out of sight does not count in "x van y" (fixedSettings.ts).
      const switches: [string, boolean][] = [
        ['weer-plek', o.placeWeather],
        ['weeralarm', s.weatherWarnings !== false],
        ['lawinegevaar', s.avalancheBulletin !== false],
        ['regen-uur', o.rainSoon],
        ['heuvels-buurt', o.hillsNearby],
        ['route-voorstel', s.routeProposal !== false],
        ['loop-ondergrond', s.runGround !== false],
        ['route-grote-wegen', s.routeAvoidBigRoads !== false],
        ['route-opnieuw', s.routeNewWay !== false],
        ['route-wind', s.routeWind !== false],
        ['plek-onthouden', s.rememberStartPlace !== false],
        ['route-bij-plek', s.routeAtPlace !== false],
        ['hoogte-bij-plekken', s.adventureRelief !== false],
        ['kaart-bewaren', s.terrainKeepLong !== false],
        ['kaart-vooraf', s.terrainPrefetch !== false],
        ['bergweer', s.mountainWeather !== false],
        ['luchtkwaliteit', s.airQuality !== false],
        ['loopweer', resolveRunInsight(s.runInsight).weather],
      ];
      const shown = switches.filter(([id]) => !isOutOfSight(id, s)).map(([, on]) => on);
      return { value: `${countOn(shown)} van ${shown.length} aan` };
    }
    // The page itself reads the storage; one more source here would slow down every opening of the settings.
    case 'je-plekken':
      return { value: 'Bekijken' };
    case 'weerplaats':
      if (follows) return { value: 'Volgt je locatie', auto: true };
      return place ? { value: place.name } : { value: 'Niet gekozen', dim: true };
    case 'dagweer':
      return { checked: o.dayWeather };
    case 'weerregel':
      return { checked: o.weatherLine };
    case 'weeralarm':
      return { checked: s.weatherWarnings !== false };
    case 'lawinegevaar':
      return { checked: s.avalancheBulletin !== false };
    case 'regen-uur':
      return { checked: o.rainSoon };
    case 'heuvels-buurt':
      return { checked: o.hillsNearby };
    case 'route-voorstel':
      return { checked: s.routeProposal !== false };
    case 'route-soort':
      return { value: choiceShort('routeSoort', resolveRouteStyle(s.routeStyle)) };
    case 'route-start':
      return { value: choiceShort('routeStart', resolveRouteStart(s.routeStart)) };
    case 'wandel-afstand':
      return { value: choiceShort('wandelAfstand', resolveWalkKm(s.walkPlanKm)) };
    case 'route-voorrang':
      return { value: choiceShort('routeVoorrang', resolveLoopPrioritySetting(s.routeLoopPriority)) };
    case 'rijtijd-heuvels':
      return { value: choiceShort('rijtijdHeuvels', resolveDriveLimit(s.routeDriveMinutes)) };
    case 'rijden-advies':
      return { value: choiceShort('rijAdvies', resolveDriveFactor(s.routeDriveFactor)) };
    case 'langer-voor-rit':
      return { checked: resolveLongerForDrive(s.routeLongerForDrive) === 'on' };
    case 'langer-voor-hoogte':
      // Without a choice there is an advice per kind (routeClimbPlan.ts#ascentLengthFor): running 1, walking 1.3.
      return { value: ascentLengthValue(s) };
    case 'lus-langer':
      // Without a choice running has 3 percent and walking 12 (planner/loopScore.ts#overLimitOf).
      return { value: s.routeRunOver === undefined ? 'Lopen 3 procent, wandelen 12' : `Lopen ${choiceShort('lusLanger', resolveRunOver(s.routeRunOver))}` };
    case 'rondje-lengte':
      return { value: choiceShort('rondjeLengte', resolveLoopBand(s.routeLoopBand)) };
    case 'rondje-dubbel':
      return { value: choiceShort('rondjeDubbel', resolveLoopRepeat(s.routeLoopRepeat)) };
    case 'hoogte-twijfel':
      return { value: choiceShort('hoogteTwijfel', resolveAscentLean(s.routeAscentLean)) };
    case 'hoogte-ijken':
      return { value: choiceShort('hoogteIjken', resolveHeightCheckMode(s.routeHeightCheck)) };
    case 'loop-ondergrond':
      return { checked: s.runGround !== false };
    case 'route-grote-wegen':
      return { checked: s.routeAvoidBigRoads !== false };
    case 'route-opnieuw':
      return { checked: s.routeNewWay !== false };
    case 'route-wind':
      return { checked: s.routeWind !== false };
    case 'route-donker':
      return { checked: s.routeBackBeforeDark !== false };
    case 'hoogte-voorstel':
      return { checked: s.routeAscentAsk !== false };
    case 'plek-onthouden':
      return { checked: s.rememberStartPlace !== false };
    case 'route-bij-plek':
      return { checked: s.routeAtPlace !== false };
    case 'hoogte-bij-plekken':
      return { checked: s.adventureRelief !== false };
    case 'kaart-bewaren':
      return { checked: s.terrainKeepLong !== false };
    case 'kaart-vooraf':
      return { checked: s.terrainPrefetch !== false };
    case 'route-zoeken':
      return { value: choiceShort('routeZoeken', resolveRouteSearch(s.routeSearch)) };
    case 'route-kaart':
      return { value: choiceShort('routeKaart', resolveMapGround(s)) };
    case 'beste-moment':
      return { checked: o.bestMoment };
    case 'weer-plek':
      return { checked: o.placeWeather };
    default:
      return undefined;
  }
}
