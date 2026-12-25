// The flat version of a training with climb: one rule for every running training, also for a trail plan. It is a way of
// training (data/modalities.ts#isFlatWay) that you choose for one planned training, so plan, goal and template stay,
// and the log says that it was flat. Pure: Akkoord goes through the choice of a way
// (ascend-admin/docs/decisions/2026-12-24-flat-version-of-a-hill-training.md).

import type { RouteTarget } from '../../models/route';
import type { SessionRoute } from '../../models/sessionRoute';
import type { SessionTemplate } from '../../models/training';
import { flatChoice, flatWayOf } from '../../data/modalities';
import { defaultRolesOf } from '../../data/templateRoles';
import { flatVersionText as text } from '../../text/flatVersion';
import { hasRole } from '../planning/templateRoles';
import type { PlaceAdvice } from '../route/placeAdvice';
import { MIN_ASCENT_TARGET_M, SHORT_ASCENT, askedAscent, isHilly } from '../route/planner/planInput';
import { ascentDeclined, loweredAscentFor, type AscentAsk, type AscentAsks } from './ascentAsk';

/** The most climb this one training still asks after a choice of yours; absent means what the training asks. */
export function climbLimit(i: { asks: AscentAsks | undefined; templateId: string; place: unknown; sessionId: string | undefined; date: string; today: string }): number | undefined {
  return flatChoice(i.templateId, i.place) ? 0 : loweredAscentFor(i.asks, i.sessionId, i.date, i.today);
}

export interface FlatFacts {
  // What the flat version still trains, and what it does not. Never a percentage: no study gives one.
  keep: string[];
  miss: string[];
  // For hard blocks only: effort leads.
  effort?: string;
  // Only with a goal in the hills.
  goal?: string;
}

const isBlocks = (t: SessionTemplate) => hasRole(t, 'hills') || defaultRolesOf(t.id).includes('hills');
// Descending is the point of such a training, and the flat gives none, so the flat version is not offered.
const isDescent = (t: SessionTemplate) => hasRole(t, 'descent') || defaultRolesOf(t.id).includes('descent');

export function flatFacts(template: SessionTemplate, hillGoal: boolean): FlatFacts {
  const blocks = isBlocks(template);
  return {
    keep: [text.heart, blocks ? text.hardBlocks : text.timeOnFeet],
    miss: blocks && !isDescent(template) ? [text.climbStrength] : [text.climbStrength, text.descending],
    ...(blocks ? { effort: text.byFeel } : {}),
    ...(hillGoal ? { goal: text.goal } : {}),
  };
}

export interface FlatOfferInput {
  template: SessionTemplate;
  // What the training asks now, a lowered climb included.
  target: RouteTarget;
  advice: PlaceAdvice | undefined;
  // The highest climb of the loops found from your start; absent without a loop or without heights.
  bestAscentM: number | undefined;
  // You chose a way yourself: then there is nothing to offer.
  ownWay: boolean;
  // Logged pain where running loads you. Its own fact, because without a map no advice gets as far as the pain rule.
  pain: boolean;
  ask?: AscentAsk;
  // Setting "Hoogtemeters verlagen voorstellen"; absent is on.
  enabled: boolean;
}

/**
 * The way to offer when the hills are not here: the advice is to drive or to stay inside, or your loops are nearly flat
 * and the only hill needs the car or is not known. Not with pain, not for the key hike and not when a hill you can walk
 * to or your own loop is good enough.
 */
export function flatOffer(i: FlatOfferInput): string | undefined {
  const way = flatWayOf(i.template.id);
  const asked = askedAscent(i.target);
  if (!way || !i.enabled || i.ownWay || i.pain || isDescent(i.template)) return undefined;
  if (asked < MIN_ASCENT_TARGET_M || i.ask?.lowered || ascentDeclined(i.ask, asked)) return undefined;
  const { advice } = i;
  const nearlyFlat = i.bestAscentM !== undefined && i.bestAscentM < Math.min(MIN_ASCENT_TARGET_M, asked * SHORT_ASCENT);
  if (advice?.kind === 'advice') {
    if (advice.rule === 'E' || advice.rule === 'K') return undefined;
    return advice.state !== 'nearer' || (nearlyFlat && advice.spot?.travel === 'drive') ? way : undefined;
  }
  // Your loop is good enough, or the app does not know yet what your loops give: still searching, no map or no heights.
  if (advice && advice.cause !== 'places') return undefined;
  return nearlyFlat ? way : undefined;
}

/** One line when the saved route belongs to the other version of this training; the route itself stays yours. */
export function savedRouteMismatch(route: Pick<SessionRoute, 'ascentM' | 'distanceM'>, flat: boolean, askedM: number): string | undefined {
  if (flat) return isHilly(route.ascentM, route.distanceM) ? text.routeHasHills : undefined;
  return askedM >= MIN_ASCENT_TARGET_M && route.ascentM < MIN_ASCENT_TARGET_M ? text.routeIsFlat : undefined;
}
