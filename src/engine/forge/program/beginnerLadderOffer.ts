// Whoever is already in a beginner start gets the ladder of very light weeks only after Akkoord: a proposal on
// "Vandaag", with one id per start and not per day of asking. Liever niet leaves everything as it is, and it does not
// come back. It is for a running start without a choice for the build-up, and for one on very light from before the
// ladder, because that Akkoord did not name shorter strength trainings.

import { REST_DAY_COPY } from '../../../data/restDayCopy';
import type { Advice } from '../../today/adviceShared';
import type { Program } from '../../../models/program';
import { BEGINNER_LADDER } from '../../../data/beginnerLadder';
import { beginnerWeek, resolveStartBuild, WALK_JOG_LINE, LADDER_CONSENT } from '../../planning/beginnerStart';
import { startWeekOn } from '../../planning/beginnerPlan';
import { mondayOfWeek } from '../../../utils/dates';
import { PROPOSAL_LINE } from '../../../data/proposalLine';

export const BEGINNER_LADDER_RULE = 'BEGINNER-LADDER';
export const BEGINNER_LADDER_TITLE = 'Je start wordt lichter';
export const beginnerLadderOfferId = (startMonday: string): string => `beginner-ladder:${startMonday}`;

/** The Akkoord, as it goes into the settings. */
export const ladderConsentPatch = LADDER_CONSENT;

export const BEGINNER_LADDER_EXPLANATION =
  `Je start wordt lichter: kortere krachttrainingen, en wandelen en joggen dat elke week iets langer wordt. ${PROPOSAL_LINE} Wat je al deed en wat je zelf vastzette blijft staan.`;

interface OfferSettings {
  beginnerBuild?: unknown;
  beginnerLadder?: unknown;
  restDayMode?: 'rest' | 'active';
}

/** What changes. The numbers come from the ladder (data/beginnerLadder.ts). */
export function beginnerLadderLines(settings: OfferSettings, week: number): string[] {
  const rung = beginnerWeek(Math.min(Math.max(1, week), BEGINNER_LADDER.length))!;
  const last = beginnerWeek(BEGINNER_LADDER.length)!;
  return [
    ...(settings.beginnerBuild === 'licht' ? [] : [WALK_JOG_LINE]),
    `Deze week: kracht ${rung.strengthMinutes} minuten, met minder sets.`,
    `Wandelen en joggen: ${rung.shortMinutes} en ${rung.longMinutes} minuten.`,
    `Wandelen op je ${REST_DAY_COPY[settings.restDayMode ?? 'rest'].title.toLowerCase()}: hoogstens ${rung.shortMinutes} minuten.`,
    ...(rung.week < last.week
      ? [`Elke week iets meer, tot kracht ${last.strengthMinutes} minuten en wandelen en joggen ${last.shortMinutes} en ${last.longMinutes} minuten.`]
      : []),
  ];
}

/** The lines on the day of Akkoord: the week of the start of today. */
export function beginnerLadderLinesOn(settings: OfferSettings, program: Pick<Program, 'startDate' | 'phases'> | null | undefined, today: string): string[] {
  return beginnerLadderLines(settings, startWeekOn(program, today)?.week ?? 1);
}

/**
 * The proposal on Vandaag, as long as the ladder still has weeks in your start. `responded`: the ids with an answer;
 * then it does not come back.
 */
export function beginnerLadderAdvice(input: {
  settings: OfferSettings & { directionStart?: unknown };
  program: Pick<Program, 'startDate' | 'phases'> | null | undefined;
  today: string;
  responded?: (id: string) => boolean;
}): Advice[] {
  const { settings } = input;
  if (settings.beginnerBuild === 'gewoon' || resolveStartBuild(settings) === 'ladder') return [];
  const at = startWeekOn(input.program, input.today);
  if (!at || at.week > BEGINNER_LADDER.length) return [];
  const startMonday = typeof settings.directionStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(settings.directionStart) ? mondayOfWeek(settings.directionStart) : at.startsOn;
  const id = beginnerLadderOfferId(startMonday);
  if (input.responded?.(id)) return [];
  const rung = beginnerWeek(at.week)!;
  const first = beginnerWeek(1)!;
  const last = beginnerWeek(BEGINNER_LADDER.length)!;
  return [{
    id,
    trigger: 'plan_update',
    ruleId: BEGINNER_LADDER_RULE,
    title: BEGINNER_LADDER_TITLE,
    brief: 'Kortere trainingen in je eerste weken. Je plan blijft zoals het is tot je kiest.',
    effect: `Je start wordt lichter. Kracht ${rung.strengthMinutes} minuten, wandelen en joggen ${rung.shortMinutes} en ${rung.longMinutes} minuten. Daarna elke week iets meer. Met Liever niet blijft je start zoals hij is en krijg je er geen vraag meer over.`,
    why: `Wie net begint, raakt sneller geblesseerd als het te snel gaat. Daarom groeit je start elke week een beetje: kracht van ${first.strengthMinutes} naar ${last.strengthMinutes} minuten, je langste wandelen en joggen hoogstens 10% per week. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.`,
    priority: 2,
    beginnerLadder: true,
  }];
}
