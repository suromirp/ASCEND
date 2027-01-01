import { resolveAscentLength } from '../../route/routeClimbPlan';
// Weather and routes.

import { resolveMapGround } from '../../route/routeMap';
import { choiceShort } from '../../../data/settingsChoices';
import type { AdviceRule, AdviceSettings } from './diffTypes';
import { flag, choice, onOff, overviewFlag, plain } from './diffBuilders';

export const ascentLengthValue = (s: AdviceSettings): string =>
  s.routeAscentLength === undefined ? 'Lopen 1, wandelen 1,3' : choiceShort('langerVoorHoogte', resolveAscentLength(s.routeAscentLength));

export const ROUTE_RULES: AdviceRule[] = [
  overviewFlag('dagweer', 'dayWeather'),
  overviewFlag('weerregel', 'weatherLine'),
  overviewFlag('beste-moment', 'bestMoment'),
  overviewFlag('weer-plek', 'placeWeather'),
  overviewFlag('weerruil', 'weatherSwap'),
  flag('weeralarm', 'weatherWarnings'),
  flag('lawinegevaar', 'avalancheBulletin'),
  overviewFlag('regen-uur', 'rainSoon'),
  overviewFlag('heuvels-buurt', 'hillsNearby'),
  flag('route-voorstel', 'routeProposal'),
  choice('route-soort', 'routeStyle', 'routeSoort'),
  choice('route-start', 'routeStart', 'routeStart'),
  choice('route-zoeken', 'routeSearch', 'routeZoeken'),
  choice('wandel-afstand', 'walkPlanKm', 'wandelAfstand'),
  choice('route-voorrang', 'routeLoopPriority', 'routeVoorrang'),
  choice('rijtijd-heuvels', 'routeDriveMinutes', 'rijtijdHeuvels'),
  choice('rijden-advies', 'routeDriveFactor', 'rijAdvies'),
  plain('langer-voor-rit', 'routeLongerForDrive', 'on', (v) => onOff(v === 'on')),
  // Unset is 1 for running and 1.3 for walking, so every stored value is your own, the advice of the choice too.
  {
    id: 'langer-voor-hoogte',
    differs: (s) => s.routeAscentLength !== undefined,
    value: ascentLengthValue,
    reset: () => ({ routeAscentLength: undefined }),
  },
  choice('lus-langer', 'routeRunOver', 'lusLanger'),
  choice('rondje-lengte', 'routeLoopBand', 'rondjeLengte'),
  choice('rondje-dubbel', 'routeLoopRepeat', 'rondjeDubbel'),
  choice('hoogte-twijfel', 'routeAscentLean', 'hoogteTwijfel'),
  choice('hoogte-ijken', 'routeHeightCheck', 'hoogteIjken'),
  flag('loop-ondergrond', 'runGround'),
  flag('loop-waar', 'askGround'),
  flag('route-grote-wegen', 'routeAvoidBigRoads'),
  flag('route-opnieuw', 'routeNewWay'),
  flag('route-wind', 'routeWind'),
  flag('route-donker', 'routeBackBeforeDark'),
  flag('hoogte-voorstel', 'routeAscentAsk'),
  flag('plek-onthouden', 'rememberStartPlace'),
  flag('route-bij-plek', 'routeAtPlace'),
  flag('hoogte-bij-plekken', 'adventureRelief'),
  flag('kaart-bewaren', 'terrainKeepLong'),
  flag('kaart-vooraf', 'terrainPrefetch'),
  {
    // One setting in two fields (engine/route/routeMap.ts#resolveMapGround).
    id: 'route-kaart',
    differs: (s) => resolveMapGround(s) !== 'dark',
    value: (s) => choiceShort('routeKaart', resolveMapGround(s)),
    reset: () => ({ routeMapBase: undefined, routeMapPhoto: undefined }),
  },
  overviewFlag('maanstand', 'moonLine'),
  overviewFlag('uv-hoogte', 'uvAltitude'),
  overviewFlag('kledingadvies', 'clothingAdvice'),
];
