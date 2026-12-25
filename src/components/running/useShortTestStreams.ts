// The stored series of the runs for the short test, loaded once for the log sheet and the link proposal. An
// error closes the read too (`complete: false`), so nobody waits. Undefined while reading or when `ids` changed.

import { useEffect, useState } from 'react';
import type { StreamSet } from '../../models/activityDetail';
import { useAppData } from '../../state/AppDataContext';
import { streamsForLogs } from '../../storage/integrations/testStreams';

export interface ShortTestStreams {
  ids: string;
  streams: ReadonlyMap<string, StreamSet>;
  complete: boolean;
}

export function useShortTestStreams(ids: string): ShortTestStreams | undefined {
  const { sessionLogs } = useAppData();
  const [read, setRead] = useState<ShortTestStreams | undefined>(undefined);
  useEffect(() => {
    if (!ids) return;
    let live = true;
    const wanted = new Set(ids.split(','));
    void streamsForLogs(sessionLogs.filter((l) => wanted.has(l.id)))
      .then(({ map, complete }) => ({ streams: map as ReadonlyMap<string, StreamSet>, complete }))
      .catch(() => ({ streams: new Map<string, StreamSet>() as ReadonlyMap<string, StreamSet>, complete: false }))
      .then((done) => {
        if (live) setRead({ ids, ...done });
      });
    return () => {
      live = false;
    };
    // Only read again when the runs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  return read && read.ids === ids ? read : undefined;
}
