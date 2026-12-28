import { useState } from 'react';
import type { SessionLog } from '../../../models/training';
import { fromFile } from '../../../engine/history/logSource';
import { formatPace } from '../../../engine/running/aerobicTrend';
import type { ReadCell } from '../../../engine/running/detailView/runReadout';
import { ensureOutcomeText, ensureRunDetail, type EnsureOutcome } from '../../../storage/history/activityDetail';
import { useAppData } from '../../../state/AppDataContext';
import { activityFileText } from '../../../text/activityFile';
import { runDetailText } from '../../../text/runDetail';
import { formatNumberNL } from '../../../utils/number';
import { Card, PrimaryButton } from '../../core/ui';
import { Readout, RunTop } from './RunTop';

const text = runDetailText.empty;
// Fetching ends here, so the button never waits for ever.
const FETCH_LIMIT_MS = 15_000;

/** A run without kilometres: what the log does know, and a button when they can be fetched. */
export function RunEmpty({ log, eyebrow, title, onBack }: { log: SessionLog; eyebrow: string; title: string; onBack: () => void }) {
  const { refresh } = useAppData();
  const [fetching, setFetching] = useState(false);
  const [outcome, setOutcome] = useState<EnsureOutcome | undefined>();
  async function fetchNow() {
    if (fetching) return;
    setFetching(true);
    setOutcome(undefined);
    const r = await ensureRunDetail(log.id, { timeoutMs: FETCH_LIMIT_MS, manual: true });
    setOutcome(r);
    setFetching(false);
    if (r === 'added') await refresh();
  }
  const d = log.cardioData ?? log.outdoorData;
  const file = fromFile(log);
  const canFetch = !!log.externalId && !file && outcome !== 'off' && outcome !== 'no-link';
  const pace = d?.distanceKm ? (log.durationMinutes * 60) / d.distanceKm : undefined;
  const said = outcome && outcome !== 'added' ? ensureOutcomeText(outcome, true) : undefined;
  const { read } = runDetailText;
  const cells: ReadCell[] = [
    ...(d?.distanceKm !== undefined ? [{ key: 'place' as const, value: formatNumberNL(d.distanceKm, 2), unit: 'km', label: read.total }] : []),
    ...(pace !== undefined ? [{ key: 'pace' as const, value: formatPace(pace), unit: '/km', label: read.pace }] : []),
    { key: 'time', value: String(Math.round(log.durationMinutes)), unit: 'min', label: read.time },
  ];
  return (
    <>
      <RunTop eyebrow={eyebrow} title={title} onBack={onBack} linesOpen={false}><Readout cells={cells} /></RunTop>
      <Outline />
      <div className="px-4">
        <Card>
          <p className="text-base font-semibold" style={{ color: 'var(--color-ink)' }}>{file || outcome === 'no-series' ? text.fileTitle : log.externalId ? text.title : text.noWatchTitle}</p>
          <p className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }} role="status">
            {file ? activityFileText.detail.again : !log.externalId ? text.noWatch : said ?? text.text}
          </p>
          {canFetch && (
            <div className="mt-4">
              <PrimaryButton onClick={() => void fetchNow()} disabled={fetching}>{fetching ? text.busy : outcome === 'failed' || outcome === 'timeout' ? text.again : text.fetch}</PrimaryButton>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

// Where the run will come: an empty height profile with its blocks.
function Outline() {
  return (
    <svg viewBox="0 0 360 190" className="my-3 block w-full" aria-hidden="true">
      <path d="M0 128C70 118 105 104 175 114S300 128 360 108V138H0Z" fill="var(--color-route-other)" opacity="0.14" />
      <path d="M0 70C36 30 62 34 114 30S226 34 360 20" fill="none" stroke="var(--color-control-border)" strokeWidth="2" strokeDasharray="3 7" opacity="0.7" />
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={i * 72 + 4} y="146" width="64" height="38" rx="6" fill="none" stroke="var(--color-card-border)" strokeDasharray="4 5" />)}
    </svg>
  );
}
