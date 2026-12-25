// What the tasks of the Reisplanner say on a trek that is not the GR5. Same tasks and same ids as data/journeyTasks.ts,
// so a tick stays when the route turns out to be another one. A task that is not here reads the same on every trek.

import { trekDaysText } from '../text/trekDays';
import type { JourneyTask } from './journeyTasks';

const t = trekDaysText.tasks;
const SLEEP = { label: t.sleepLink, to: '/kennis/slapen-hutten-bivak' };

/** `link: undefined` takes the link away. */
export const OWN_ROUTE_TASKS: Record<string, Partial<Pick<JourneyTask, 'title' | 'why' | 'link'>>> = {
  'grote-drie-kiezen': { why: t.pickBigThree },
  'besluit-dagen': { why: t.days },
  'route-keuze': { title: t.routeTitle, why: t.route, link: { label: t.routeLink, to: '/etappes' } },
  'meet-zweetverlies': { why: t.sweat, link: { label: t.sweatLink, to: '/kennis/voeding-water' } },
  'reservering-data': { why: t.bookingDates, link: undefined },
  'kaarten-gpx': { title: t.mapsTitle, why: t.maps, link: { label: t.mapsLink, to: '/kennis/navigatie-kaart-kompas' } },
  kookset: { why: t.cooking },
  slaapplan: { why: t.sleepPlan },
  'vervoer-uitzoeken': { why: t.transport, link: undefined },
  etappeplan: { why: t.stagePlan, link: { label: t.stagePlanLink, to: '/onderweg' } },
  'bivak-reserveren': { why: t.bookBivouac, link: SLEEP },
  'hutten-reserveren': { why: t.bookHuts },
  repetitie: { why: t.rehearsal },
  bevoorrading: { why: t.supplies },
  'regels-controle': { why: t.rules, link: SLEEP },
  'weer-sneeuw': { why: t.snow },
  'laatste-week': { why: t.lastWeek },
};
