// Builds the rules: one builder per way a setting is stored.

import { CHOICES, choiceShort, type ChoiceId } from '../../../data/settingsChoices';
import { resolveOverviews, type OverviewSettings } from '../overviewSettings';
import { DEFAULT_RUN_DETAIL_SCREEN, resolveRunInsight, type InsightTopicSwitch, type RunFormSwitch } from '../../running/runInsightSettings';
import { resolveStrengthSettings } from '../../forge/program/strengthSettings/strengthSettings';
import { type StrengthSettings } from '../../forge/program/strengthSettings/strengthSettingsShape';
import type { AdviceRule, AdviceSettings } from './diffTypes';

export const onOff = (on: boolean) => (on ? 'Aan' : 'Uit');

export function omit<T extends object>(obj: T | undefined, ...keys: string[]): T | undefined {
  if (!obj) return undefined;
  const next = { ...obj } as Record<string, unknown>;
  for (const k of keys) delete next[k];
  return Object.keys(next).length > 0 ? (next as T) : undefined;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// An answer from the start (AppSettings.startChoices, engine/planning/firstPlan.ts) is your choice and no difference
// from the advice. While the setting still equals that answer it is not in the list and is not put back; any other value
// than the advice is.
export function fromStart(s: AdviceSettings, key: keyof AdviceSettings): boolean {
  const chosen = s.startChoices as Record<string, unknown> | undefined;
  return !!chosen && key in chosen && chosen[key] !== undefined && same(s[key], chosen[key]);
}

// A plain key of AppSettings with a default.
export function plain<K extends keyof AdviceSettings>(
  id: string,
  key: K,
  fallback: NonNullable<AdviceSettings[K]>,
  text: (v: NonNullable<AdviceSettings[K]>) => string,
  opts: { plan?: boolean; resetTo?: AdviceSettings[K] } = {},
): AdviceRule {
  const read = (s: AdviceSettings) => (s[key] ?? fallback) as NonNullable<AdviceSettings[K]>;
  return {
    id, plan: opts.plan,
    differs: (s) => !same(read(s), fallback) && !fromStart(s, key),
    value: (s) => text(read(s)),
    reset: () => ({ [key]: 'resetTo' in opts ? opts.resetTo : undefined }) as Partial<AdviceSettings>,
  };
}

export const flag = <K extends keyof AdviceSettings>(id: string, key: K, opts: { fallback?: boolean; resetTo?: boolean } = {}) =>
  plain(id, key, (opts.fallback ?? true) as NonNullable<AdviceSettings[K]>, (v) => onOff(v === true), { resetTo: opts.resetTo as AdviceSettings[K] });

// A choice: the advice is that of the choice itself (CHOICES).
export const choice = <K extends keyof AdviceSettings>(id: string, key: K, choiceId: ChoiceId, plan?: boolean) =>
  plain(id, key, CHOICES[choiceId].advice as NonNullable<AdviceSettings[K]>, (v) => choiceShort(choiceId, v as string | number), { plan });

// A key of strengthModel, read through its resolve function.
const DEFAULT_STRENGTH = resolveStrengthSettings(undefined) as unknown as Record<string, unknown>;
function strengthSpec(id: string, key: string, text: (v: never) => string, extraKeys: string[] = []): AdviceRule {
  const read = (s: AdviceSettings) => (resolveStrengthSettings(s.strengthModel) as unknown as Record<string, unknown>)[key];
  return {
    id,
    differs: (s) => !same(read(s), DEFAULT_STRENGTH[key]),
    value: (s) => (text as (v: unknown) => string)(read(s)),
    reset: (s) => ({ strengthModel: omit<StrengthSettings>(s.strengthModel, key, ...extraKeys) ?? {} }),
  };
}
export const strengthFlag = (id: string, key: string) => strengthSpec(id, key, (v: boolean) => onOff(v));
export const strengthChoice = (id: string, key: string, choiceId: ChoiceId, extraKeys?: string[]) =>
  strengthSpec(id, key, (v: string | number) => choiceShort(choiceId, v), extraKeys);

// A key of `overviews`.
const DEFAULT_OVERVIEWS = resolveOverviews(undefined) as Record<string, unknown>;
export function overviewSpec(id: string, key: keyof OverviewSettings, text: (v: never) => string): AdviceRule {
  const read = (s: AdviceSettings) => (resolveOverviews(s.overviews) as Record<string, unknown>)[key];
  return {
    id,
    differs: (s) => !same(read(s), DEFAULT_OVERVIEWS[key]),
    value: (s) => (text as (v: unknown) => string)(read(s)),
    reset: (s) => ({ overviews: omit<OverviewSettings>(s.overviews, key) }),
  };
}
export const overviewFlag = (id: string, key: keyof OverviewSettings) => overviewSpec(id, key, (v: boolean) => onOff(v));

// A key of `runInsight`.
export const insightFlag = (id: string, key: 'enabled' | 'weather' | 'chestStrap'): AdviceRule => ({
  id,
  differs: (s) => resolveRunInsight(s.runInsight)[key] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight)[key]),
  reset: (s) => ({ runInsight: omit(s.runInsight, key) }),
});
export const detailFlag = (id: string, key: 'show' | 'patterns' | 'advice'): AdviceRule => ({
  id,
  differs: (s) => resolveRunInsight(s.runInsight).detail[key] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight).detail[key]),
  reset: (s) => ({ runInsight: { ...s.runInsight, detail: omit(s.runInsight?.detail, key) } }),
});
export const formFlag = (id: string, key: RunFormSwitch): AdviceRule => ({
  id,
  differs: (s) => resolveRunInsight(s.runInsight).detail.form[key] !== DEFAULT_RUN_DETAIL_SCREEN.form[key],
  value: (s) => onOff(resolveRunInsight(s.runInsight).detail.form[key]),
  reset: (s) => ({ runInsight: { ...s.runInsight, detail: { ...s.runInsight?.detail, form: omit(s.runInsight?.detail?.form, key) } } }),
});
export const insightTopic = (id: string, topic: InsightTopicSwitch): AdviceRule => ({
  id,
  differs: (s) => resolveRunInsight(s.runInsight).topics[topic] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight).topics[topic]),
  reset: (s) => ({ runInsight: { ...s.runInsight, topics: omit(s.runInsight?.topics, topic) } }),
});
