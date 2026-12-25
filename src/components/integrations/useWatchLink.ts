// Until the link is read, and after an error or a slow read, it is unknown and the engine takes the safe side: "Gedaan"
// and "Zelf invullen". The last answer stays in memory, so that the next screen has the right button at once.

import { useEffect, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { readWatchLink } from '../../storage/integrations/sourceWatch';
import { onWatchChange } from '../../storage/integrations/externalActivities';
import { onHealthConnectChange } from '../../storage/integrations/healthConnect';
import { withTimeout } from '../../utils/withTimeout';
import { toISODate, todayISO } from '../../utils/dates';
import type { BriefingInput } from '../../engine/today/briefing/briefingModel';
import type { SessionLog } from '../../models/training';

const LINK_LIMIT_MS = 3000;

type Link = Pick<BriefingInput, 'watchLink' | 'watchSource'>;

let last: Link | undefined;

// The last answer in localStorage, so that a cold start does not show "Gedaan" first and the Briefing after it. Only
// the link and the days: no key and no logs.
const STORE_KEY = 'ascend.briefingWatchLink';
interface Stored { link: NonNullable<Link['watchLink']>; source: Omit<NonNullable<Link['watchSource']>, 'logs' | 'today'> }

export function readStoredWatchLink(logs: readonly SessionLog[]): Link | undefined {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return undefined;
    const s = JSON.parse(raw) as Stored;
    if (!s?.link || typeof s.link.linked !== 'boolean' || !s.source || !Array.isArray(s.source.activityDays) || !Array.isArray(s.source.morningDays)) return undefined;
    // Only an answer fetched today counts: an older one would hide that the source has gone silent.
    const fetchedToday = (at: unknown) => typeof at === 'string' && toISODate(new Date(at)) === todayISO();
    const { health, ...intervals } = s.link;
    const healthOk = health && fetchedToday(health.fetchedAt) && Array.isArray(health.runDays) && Array.isArray(health.hikeDays);
    if (!(fetchedToday(s.source.fetchedAt) || (healthOk && !intervals.linked))) return undefined;
    return { watchLink: healthOk ? s.link : intervals, watchSource: { ...s.source, logs, today: todayISO() } };
  } catch {
    return undefined;
  }
}

export function storeWatchLink(link: Link | undefined): void {
  try {
    if (!link?.watchLink || !link.watchSource) {
      localStorage.removeItem(STORE_KEY);
      return;
    }
    const { logs: _logs, today: _today, ...source } = link.watchSource;
    localStorage.setItem(STORE_KEY, JSON.stringify({ link: link.watchLink, source } satisfies Stored));
  } catch {
    // Without storage the next cold start shows "Gedaan" first.
  }
}

export function useWatchLink(): Link {
  const { sessionLogs } = useAppData();
  const [found, setFound] = useState<Link>(() => last ?? readStoredWatchLink(sessionLogs) ?? {});
  useEffect(() => {
    let alive = true;
    const load = () => {
      void withTimeout(readWatchLink(sessionLogs, todayISO()), LINK_LIMIT_MS).then(
        (r) => {
          last = { watchLink: r.link, watchSource: r.source };
          storeWatchLink(last);
          if (alive) setFound(last);
        },
        () => {
          last = undefined;
          storeWatchLink(undefined);
          if (alive) setFound({});
        },
      );
    };
    load();
    const stop = onWatchChange(load);
    const stopHealth = onHealthConnectChange(load);
    return () => {
      alive = false;
      stop();
      stopHealth();
    };
  }, [sessionLogs]);
  return found;
}
