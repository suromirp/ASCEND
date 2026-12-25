// What differs from the advice, and the change that puts it back. Each setting is read with its own resolve function
// and compared with the default, so the advice is never a second truth next to the code. Putting back removes the key
// or sets the default. What touches the planning has `plan` and goes through a proposal with Akkoord, never silently.
// Not in the list: what has no fixed default (rest day, training time, sports, heart rates, gym, place of the weather)
// and what is outside AppSettings (the switches of the watch, for example).

import { DEFS } from './settingsDefs/index';
import { DECIDES_WEATHER, SHOWN_PAGE } from './shownSettings';
import type { SettingsPageId } from '../../data/settingsLayout';
import type { AdviceSpec, AdviceRule, AdviceSettings } from './diff/diffTypes';
import { PLANNING_RULES } from './diff/diffPlanningRules';
import { FORGE_RULES } from './diff/diffForgeRules';
import { BODY_RULES } from './diff/diffBodyRules';
import { TODAY_RULES } from './diff/diffTodayRules';
import { ROUTE_RULES } from './diff/diffRouteRules';
import { APP_RULES } from './diff/diffAppRules';
import { DEVICE_RULES } from './diff/diffDeviceRules';

export interface AdviceDifference {
  id: string;
  title: string;
  page: SettingsPageId;
  value: string;
  advice: string;
  plan: boolean;
}

const RULES: AdviceRule[] = [
  ...PLANNING_RULES,
  ...FORGE_RULES,
  ...BODY_RULES,
  ...TODAY_RULES,
  ...ROUTE_RULES,
  ...APP_RULES,
  ...DEVICE_RULES,
];

// A test (settingsDiff.test.ts) checks that every rule has a definition. Without one the id stays the title, so the
// list is never empty or broken.
export const ADVICE_SPECS: AdviceSpec[] = RULES.map((rule) => {
  const def = DEFS[rule.id];
  return { ...rule, title: def ? (def.adviceTitle ?? def.title) : rule.id, page: def?.page ?? 'planning' };
});

function resetPatchOf(spec: AdviceSpec, s: AdviceSettings): Partial<AdviceSettings> {
  return spec.reset(s);
}

// The value of the advice, in the same words as the value of now.
function adviceText(spec: AdviceSpec, s: AdviceSettings): string {
  return spec.value({ ...s, ...resetPatchOf(spec, s) });
}

export function adviceDifferences(s: AdviceSettings): AdviceDifference[] {
  return ADVICE_SPECS.filter((spec) => spec.differs(s)).map((spec) => ({
    id: spec.id,
    title: spec.title,
    page: spec.page,
    value: spec.value(s),
    advice: adviceText(spec, s),
    plan: spec.plan === true,
  }));
}

export const countDifferences = (ids: string[], s: AdviceSettings): number => ADVICE_SPECS.filter((spec) => ids.includes(spec.id) && spec.differs(s)).length;

// Splits the change: `now` can go at once, `plan` touches the planning and is a proposal first. Only what really
// differs goes along.
export function resetPatch(s: AdviceSettings, ids: string[]): { now: Partial<AdviceSettings>; plan: Partial<AdviceSettings>; planTitles: string[] } {
  let nowState = s;
  const now: Partial<AdviceSettings> = {};
  const plan: Partial<AdviceSettings> = {};
  const planTitles: string[] = [];
  const chosen = ADVICE_SPECS.filter((spec) => ids.includes(spec.id) && spec.differs(s));
  for (const spec of chosen.filter((x) => !x.plan)) {
    const patch = resetPatchOf(spec, nowState);
    Object.assign(now, patch);
    nowState = { ...nowState, ...patch };
  }
  // The planning part builds on what already went, so two rules on one field (the waves) both hold.
  let planState = nowState;
  for (const spec of chosen.filter((x) => x.plan)) {
    const patch = resetPatchOf(spec, planState);
    Object.assign(plan, patch);
    planState = { ...planState, ...patch };
    planTitles.push(spec.title);
  }
  return { now, plan, planTitles };
}

export const RESET_NOW_NOTE = 'Terug naar het advies. Je planning verandert hier niet door.';
export function resetDeclinedNote(othersReset: boolean): string {
  return othersReset
    ? 'Wat je planning raakt, blijft zoals het was. De andere instellingen staan weer op het advies.'
    : 'Je instellingen en je planning blijven zoals ze waren.';
}

// What "Alles in deze groep terug naar het advies" puts back.
export const groupDifferences = (s: AdviceSettings, page: SettingsPageId): AdviceDifference[] =>
  adviceDifferences(s).filter((d) => d.page === page && !(page === SHOWN_PAGE && (DECIDES_WEATHER as readonly string[]).includes(d.id)));

export const differenceIdsOnPage = (s: AdviceSettings, page: SettingsPageId): string[] => groupDifferences(s, page).map((d) => d.id);
