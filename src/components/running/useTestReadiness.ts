// "Klaar voor je test": the facts of your last run with a series. Undefined until read.

import { useEffect, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { lastRunStreamFacts } from '../../storage/integrations/testStreams';
import { testReadiness, type TestReadiness } from '../../engine/running/testReadiness';

export function useTestReadiness(active: boolean): TestReadiness | undefined {
  const { sessionLogs } = useAppData();
  const [ready, setReady] = useState<TestReadiness | undefined>(undefined);
  useEffect(() => {
    if (!active) return;
    let live = true;
    void lastRunStreamFacts(sessionLogs).then((facts) => {
      if (live) setReady(testReadiness(facts));
    });
    return () => {
      live = false;
    };
  }, [active, sessionLogs]);
  return active ? ready : undefined;
}
