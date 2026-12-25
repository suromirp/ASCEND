// The supersets you made, per training, so that they are there again next time. A preference in
// `StrengthSettings.supersets` and not in the template: built-in templates are set back at every start, and the
// planner never reads this. The field is optional and read with care, so an older backup reads as none.

import { isRecord } from '../../../utils/guards';
import type { SupersetPair } from './superset';

export type Supersets = Record<string, [string, string][]>;

const MAX_TEMPLATES = 40;
const MAX_PAIRS = 6;
const okId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80;

export function normalizeSupersets(raw: unknown): Supersets | undefined {
  if (!isRecord(raw)) return undefined;
  const out: [string, [string, string][]][] = [];
  for (const [templateId, list] of Object.entries(raw)) {
    if (out.length >= MAX_TEMPLATES || !okId(templateId) || !Array.isArray(list)) continue;
    const used = new Set<string>();
    const pairs: [string, string][] = [];
    for (const p of list) {
      if (pairs.length >= MAX_PAIRS || !Array.isArray(p) || p.length !== 2) continue;
      const [a, b] = p as unknown[];
      if (!okId(a) || !okId(b) || a === b || used.has(a) || used.has(b)) continue;
      used.add(a);
      used.add(b);
      pairs.push([a, b]);
    }
    if (pairs.length > 0) out.push([templateId, pairs]);
  }
  return out.length > 0 ? Object.fromEntries(out) : undefined;
}

interface Model {
  supersets?: Supersets;
}

export const supersetsFor = (model: Model | undefined, templateId: string): SupersetPair[] => normalizeSupersets(model?.supersets)?.[templateId] ?? [];

// The template that changed goes last, so that the oldest one falls away when there are too many.
function withTemplate<M extends Model>(model: M | undefined, templateId: string, pairs: SupersetPair[]): M {
  const { [templateId]: _old, ...others } = normalizeSupersets(model?.supersets) ?? {};
  void _old;
  const kept = Object.entries(others).slice(pairs.length > 0 ? -(MAX_TEMPLATES - 1) : 0);
  const next = normalizeSupersets(Object.fromEntries([...kept, ...(pairs.length > 0 ? [[templateId, pairs]] : [])]));
  return { ...((model ?? {}) as M), supersets: next };
}

/** Remembers a superset for the next times you do this training. */
export function withSuperset<M extends Model>(model: M | undefined, templateId: string, pair: SupersetPair): M {
  const loose = supersetsFor(model, templateId).filter((p) => !p.some((slot) => pair.includes(slot)));
  return withTemplate(model, templateId, [...loose.slice(-(MAX_PAIRS - 1)), pair]);
}

export function withoutSuperset<M extends Model>(model: M | undefined, templateId: string, slot: string): M {
  return withTemplate(model, templateId, supersetsFor(model, templateId).filter((p) => !p.includes(slot)));
}
