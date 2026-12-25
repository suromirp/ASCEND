// The mark for going back to the Briefing. In memory only: after a restart back simply opens the page.

import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { briefingReturnFor, type BriefingOrigin, type BriefingReturn, type ReturnHere } from '../engine/today/briefingReturn';

let mark: BriefingReturn | undefined;

export function markBriefingReturn(next: Omit<BriefingReturn, 'at'>, now = Date.now()): void {
  mark = { ...next, at: now };
}

export function takeBriefingReturn(here: Omit<ReturnHere, 'now'>, now = Date.now()): BriefingReturn | undefined {
  const { open, keep } = briefingReturnFor(mark, { ...here, now });
  if (!keep) mark = undefined;
  return open;
}

/** For tests. */
export function clearBriefingReturn(): void {
  mark = undefined;
}

/**
 * Opens the Briefing again when back led to this page. `accepts` says whether the mark belongs to this layer; if not,
 * it stays for another one.
 */
export function useBriefingReturn(origin: BriefingOrigin, open: (mark: BriefingReturn) => void, accepts?: (mark: BriefingReturn) => boolean): void {
  const { pathname, key } = useLocation();
  const back = useNavigationType() === 'POP';
  useEffect(() => {
    const found = takeBriefingReturn({ path: pathname, entry: key, back, origin, accepts });
    if (found) open(found);
    // Only when the page opens; `open` may be new at every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
