import { isRecord } from '../../../../utils/guards';

export type FocusLevel = 'onderhouden' | 'normaal' | 'meer';
/**
 * The groups of the emphasis: FOCUS_ORDER of focusAdvice.ts plus the trunk. Here and not there, because this file
 * lies below the engine; a test keeps them the same.
 */
export const FOCUS_LEVEL_GROUPS = ['rug', 'borst', 'schouders', 'armen', 'benen', 'bil', 'kuit', 'romp'] as const;
export type FocusLevelGroup = (typeof FOCUS_LEVEL_GROUPS)[number];
export type FocusLevels = Partial<Record<FocusLevelGroup, FocusLevel>>;
export const FOCUS_LEVELS: readonly FocusLevel[] = ['onderhouden', 'normaal', 'meer'];
/** Never more than three groups on Meer. */
export const MAX_FOCUS_MORE = 3;

const isLevel = (v: unknown): v is FocusLevel => typeof v === 'string' && (FOCUS_LEVELS as readonly string[]).includes(v);

/** Levels per group: an unknown group or level falls away. Undefined when it is empty or no record. */
export function cleanFocusLevels(raw: unknown): FocusLevels | undefined {
  if (!isRecord(raw)) return undefined;
  // Meer: the first three in the fixed order, also when the backup has them in another one.
  const keep = new Set(FOCUS_LEVEL_GROUPS.filter((g) => raw[g] === 'meer').slice(0, MAX_FOCUS_MORE));
  const out: FocusLevels = {};
  // The keys keep the order of the backup, so going there and back gives the same; focusPlan.ts counts in the order
  // of the groups anyway.
  for (const g of Object.keys(raw).filter((k): k is FocusLevelGroup => (FOCUS_LEVEL_GROUPS as readonly string[]).includes(k))) {
    const v = raw[g];
    if (!isLevel(v)) continue;
    if (v === 'meer' && !keep.has(g)) continue;
    out[g] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
