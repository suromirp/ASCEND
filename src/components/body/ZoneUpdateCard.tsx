// What this test or race did to your threshold: the change is already made, with your zones before and after, or one line why
// nothing changed. No calculation happens here.

import { useEffect, useMemo, useRef, useState } from 'react';
import { heartIsAuto } from '../../engine/body/heartMode';
import { backAnchor } from '../../engine/body/heartAnchors';
import { labThreshold } from '../../engine/body/labTest';
import { resolveLthrFactor, resolveNoStrapTest } from '../../engine/body/thresholdEstimate';
import { thresholdFinding, thresholdPatch, thresholdRunIds, unprovenLower } from '../../engine/body/thresholdFromRuns';
import { recordStrapWorn, zoneBlocked, zoneChange, zoneNotice, zoneSteady } from '../../engine/body/zoneUpdate';
import { judgmentOptions } from '../../engine/running/testJudgment';
import type { StreamSet } from '../../models/activityDetail';
import { useAppData } from '../../state/AppDataContext';
import { syncSourceAnchors } from '../../storage/integrations/sourceAnchors';
import { streamsForLogs } from '../../storage/integrations/testStreams';
import { syncWatchWorkouts } from '../../storage/integrations/watchWorkouts';
import { thresholdText } from '../../text/threshold';
import { todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { TextButton } from '../core/TextButton';

const SAVE_LIMIT_MS = 10_000;

export function ZoneUpdateCard({ logId }: { logId: string }) {
  const { sessionLogs, settings, updateSettings, templates, refresh } = useAppData();
  const text = thresholdText.afterRun;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const today = todayISO();
  const options = useMemo(() => judgmentOptions(settings, templates), [settings, templates]);
  const ids = useMemo(() => thresholdRunIds(sessionLogs, options, today).sort().join(','), [sessionLogs, options, today]);
  // Nothing calculates before the series are here; not read in time gives one line with Opnieuw proberen, never a silent
  // fallback to the kilometres.
  const [streams, setStreams] = useState<{ ids: string; map: Map<string, StreamSet>; complete: boolean } | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    const wanted = new Set(ids.split(',').filter(Boolean));
    void streamsForLogs(sessionLogs.filter((l) => wanted.has(l.id))).then(({ map, complete }) => {
      if (live) setStreams({ ids, map, complete });
    });
    return () => {
      live = false;
    };
    // Only read again when the runs change or after Opnieuw proberen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, attempt]);
  const ready = streams?.ids === ids && streams.complete;
  const auto = heartIsAuto(settings, 'lthr');
  const args = useMemo(() => ({ settings, logs: sessionLogs, options, today, streams: streams?.map }), [settings, sessionLogs, options, today, streams]);

  // A run that was just saved: adjust now instead of at the next opening. Once per state of the runs and the answers.
  const waiting = useMemo(() => ready && thresholdPatch(args) !== undefined, [ready, args]);
  const tried = useRef('');
  const key = `${ids}|${settings.strapWorn?.length ?? 0}|${attempt}`;
  useEffect(() => {
    if (!waiting || tried.current === key) return;
    tried.current = key;
    void syncSourceAnchors().then(async (r) => {
      if (!r.changed) return;
      await refresh();
      if (r.zonesChanged) void syncWatchWorkouts({ force: true }).catch(() => undefined);
    }).catch(() => undefined);
  }, [waiting, key, refresh]);

  const run = useMemo(() => ({
    lab: labThreshold(settings) !== undefined,
    logId, logs: sessionLogs, options, heartRate: settings.heartRate, enabled: auto, answers: settings.zoneAnswers,
    today, streams: streams?.map, factor: resolveLthrFactor(settings.lthrFactor), noStrap: resolveNoStrapTest(settings.noStrapTest), strapWorn: settings.strapWorn,
  }), [logId, sessionLogs, settings, options, today, streams, auto]);
  const change = useMemo(() => zoneChange({ logId, logs: sessionLogs, options, settings }), [logId, sessionLogs, options, settings]);
  // Your own number, or one you put back, while this run points somewhere else.
  const kept = useMemo(() => {
    const found = ready && !change && !waiting ? thresholdFinding({ ...args, anew: true }) : undefined;
    return found?.logId === logId && settings.heartRate?.lthr !== undefined ? found.value : undefined;
  }, [ready, change, waiting, args, logId, settings.heartRate?.lthr]);
  const notice = useMemo(() => (ready && !change ? zoneNotice(run) : undefined), [ready, change, run]);
  const blocked = useMemo(() => (ready && !change && !notice ? zoneBlocked(run) : undefined), [ready, change, notice, run]);
  const steady = useMemo(() => (ready && !change && !notice ? zoneSteady(run) : undefined), [ready, change, notice, run]);
  // Only beside the run that could have changed something.
  const isLatest = sessionLogs.filter((l) => ids.split(',').includes(l.id)).sort((a, b) => a.completedDate.localeCompare(b.completedDate)).at(-1)?.id === logId;
  const dim = { color: 'var(--color-ink-dim)' };
  const ink = { color: 'var(--color-ink)' };

  async function save(patch: Parameters<typeof updateSettings>[0], failed: string) {
    setBusy(true);
    setProblem(null);
    try {
      await withTimeout(updateSettings(patch), SAVE_LIMIT_MS);
    } catch {
      setProblem(failed);
    } finally {
      setBusy(false);
    }
  }
  const undo = () => {
    const patch = backAnchor(settings, 'lthr', todayISO());
    if (patch) void save(patch, thresholdText.notice.backFailed);
    else setProblem(thresholdText.notice.cannotBack);
  };
  const problemLine = problem && <p className="mt-2 text-xs" role="alert" style={{ color: 'var(--color-warning)' }}>{problem}</p>;

  if (change) {
    const head = change.lthrFrom === undefined ? thresholdText.heart.head(change.lthrTo) : text.change(change.lthrFrom, change.lthrTo);
    return (
      <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--color-card-border)' }} role="group" aria-label={thresholdText.heart.field.lthr}>
        <p className="text-sm" style={dim}>{thresholdText.heart.field.lthr}</p>
        <p className="text-2xl font-semibold tabular-nums" style={ink}>{head}</p>
        <p className="mt-3 text-sm" style={ink}>{text.zones}</p>
        <ChangeRows rows={change.hrRows} />
        {change.paceRows.length > 0 && (
          <>
            <p className="mt-3 text-sm" style={ink}>{text.paces}</p>
            <ChangeRows rows={change.paceRows} />
          </>
        )}
        <p className="mt-2 text-xs leading-relaxed" style={dim}>{thresholdText.notice.zonesMove}</p>
        {change.lthrFrom !== undefined && <TextButton tone="dim" size="xs" disabled={busy} onClick={undo}>{thresholdText.notice.back(change.lthrFrom)}</TextButton>}
        {problemLine}
      </div>
    );
  }
  if (streams?.ids !== ids && attempt > 0 && isLatest) return <p className="mt-3 text-xs leading-relaxed" style={dim} role="status">{text.reading}</p>;
  if (streams?.ids === ids && !streams.complete && isLatest) {
    return (
      <div className="mt-3" role="status">
        <p className="text-xs leading-relaxed" style={dim}>{text.unread}</p>
        <TextButton tone="dim" size="xs" onClick={() => { setStreams(undefined); setAttempt((n) => n + 1); }}>{text.again}</TextButton>
      </div>
    );
  }
  const strapButton = <TextButton tone="dim" size="xs" disabled={busy} onClick={() => void save({ strapWorn: recordStrapWorn(settings.strapWorn, logId) }, thresholdText.heart.failed)}>{text.hadStrap}</TextButton>;
  if (notice) {
    return (
      <div className="mt-3" role="status">
        <p className="text-xs leading-relaxed" style={dim}>{notice.line}</p>
        {notice.askStrap && strapButton}
        {problemLine}
      </div>
    );
  }
  if (!blocked && !steady && kept === undefined && ready && unprovenLower(args, logId)) {
    return (
      <div className="mt-3" role="status">
        <p className="text-xs leading-relaxed" style={dim}>{text.unproven}</p>
        {strapButton}
        {problemLine}
      </div>
    );
  }
  const line = blocked ?? (kept !== undefined && settings.heartRate?.lthr !== undefined ? text.keptByHand(kept, settings.heartRate.lthr) : steady?.line);
  return line ? <p className="mt-3 text-xs leading-relaxed" style={dim} role="status">{line}</p> : null;
}

function ChangeRows({ rows }: { rows: { label: string; from: string; to: string }[] }) {
  return (
    <ul className="mt-1 flex flex-col gap-2">
      {rows.map((r) => (
        <li key={r.label} className="flex items-baseline justify-between gap-3 text-sm" style={{ color: 'var(--color-ink)' }}>
          <span>{r.label}</span>
          <span className="text-right tabular-nums">
            {r.to}
            <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{thresholdText.afterRun.was(r.from)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
