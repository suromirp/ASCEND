// The short test in the Briefing of an easy run: on the day the steps, without an answer the proposal with
// "Liever niet" and "Akkoord". `minutes` is that of shortTestRunMinutes. No calculation here.

import { useMemo, useState } from 'react';
import type { PlannedSession } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { clockPace, shortTestBriefing, shortTestDone, shortTestOn } from '../../engine/running/shortTest';
import { judgmentOptions, pacesFromLogs } from '../../engine/running/testJudgment';
import { syncWatchWorkouts } from '../../storage/integrations/watchWorkouts';
import { todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { Card, Eyebrow } from '../core/ui';
import { OfferTile } from '../today/briefing/PanelParts';
import { TodaySheet } from '../today/yourDay/TodaySheet';
import { briefingText } from '../../text/briefing';

const SAVE_LIMIT_MS = 10_000;

export function ShortTestBlock({ session, minutes, place }: { session: PlannedSession | undefined; minutes: number | undefined; place: string | undefined }) {
  const { settings, sessionLogs, plannedSessions, updateSettings, templates } = useAppData();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const today = todayISO();
  const view = useMemo(() => shortTestBriefing({
    session, minutes, sessions: plannedSessions, on: shortTestOn(settings.shortTest), series: settings.shortTestSeries,
    paces: pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces, place,
    ...shortTestDone(today, sessionLogs),
  }), [session, minutes, plannedSessions, settings, sessionLogs, templates, today, place]);
  if (!view) return null;
  const dim = { color: 'var(--color-ink-dim)' };
  const ink = { color: 'var(--color-ink)' };

  if (view.kind === 'brief') {
    return (
      <Card className="flex flex-col gap-2" role="group" aria-label={view.brief.title} data-row="korte-test">
        <Eyebrow tone="var(--color-ink-dim)">{view.brief.title}</Eyebrow>
        <ol className="flex flex-col gap-1">
          {view.brief.steps.map((s) => <li key={s} className="text-sm leading-snug tabular-nums" style={ink}>{s}</li>)}
        </ol>
        <p className="text-xs leading-snug" style={dim}>{view.brief.note}</p>
      </Card>
    );
  }

  const { offer } = view;
  async function answer(kind: 'accepted' | 'declined') {
    setBusy(true);
    setProblem(null);
    try {
      await withTimeout(updateSettings({ shortTestSeries: kind === 'accepted' ? { answer: 'accepted', date: today, paceSecKm: offer.paceSecKm } : { answer: 'declined', date: today } }), SAVE_LIMIT_MS);
      // The run with the test goes to the watch at once when sending is on; this sends nothing when it is off.
      if (kind === 'accepted') void syncWatchWorkouts({ force: true });
    } catch {
      setProblem('Bewaren lukte niet. Er is niets veranderd.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <OfferTile
        name="korte-test"
        icon="timer"
        title={briefingText.shortTest.title}
        decline="Liever niet"
        accept="Akkoord"
        busy={busy}
        problem={problem}
        onDecline={() => void answer('declined')}
        onAccept={() => void answer('accepted')}
        onInfo={() => setMore(true)}
      >
        <p>{briefingText.shortTest.line(clockPace(offer.paceSecKm))}</p>
      </OfferTile>
      {more && (
        <TodaySheet eyebrow={offer.title} title={briefingText.shortTest.title} onClose={() => setMore(false)}>
          <div className="flex flex-col gap-3 text-[15px] leading-relaxed tabular-nums" style={ink}>{offer.lines.map((l) => <p key={l}>{l}</p>)}</div>
        </TodaySheet>
      )}
    </>
  );
}
