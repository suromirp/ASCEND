import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { excludedLogIds } from '../../../engine/planning/influence';

/**
 * The trainings that do not count for heart rate. Keyed on the ids, so that a change that leaves the exclusion
 * alone (a reason, a seen mark) does not recompute every list.
 */
export function useExcludedLogIds(): ReadonlySet<string> {
  const { settings } = useAppData();
  const key = useMemo(() => [...excludedLogIds(settings.influences)].sort().join('|'), [settings.influences]);
  return useMemo(() => new Set(key ? key.split('|') : []), [key]);
}
