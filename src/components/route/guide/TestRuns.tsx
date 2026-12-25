import { guideText } from '../../../text/guide';
import { ViewHead } from './GuideParts';
import { RunLogList } from './RunLogs';
import { useRunLogs } from './useRunLogs';

export function TestRuns({ onBack }: { onBack: () => void }) {
  const { logs, load } = useRunLogs();
  const kept = Array.isArray(logs) ? logs : [];
  const line = logs === 'failed' ? guideText.testRunsUnread : logs && kept.length === 0 ? guideText.testRunsNone : guideText.testRunsSub;
  return (
    <div className="flex flex-col gap-3">
      <ViewHead title={guideText.testRuns} onBack={onBack} />
      <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>
      <RunLogList logs={kept} onChanged={() => void load()} />
    </div>
  );
}
