import { useCallback, useEffect, useRef, useState } from 'react';
import { runLogs } from '../../../integrations/runLogs';
import type { RunLogFile } from '../../../integrations/routeCues';

/** Undefined while reading, `failed` when the phone did not answer. */
export function useRunLogs() {
  const [logs, setLogs] = useState<RunLogFile[] | 'failed'>();
  const alive = useRef(true);
  const load = useCallback(async () => {
    const read = await runLogs();
    if (alive.current) setLogs(read ?? 'failed');
    return read;
  }, []);
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);
  return { logs, load };
}
