// The test afterwards: what was read, the question for a doubtful test and "Telt niet mee". Calculation is in
// testJudgment.ts. An answer that changes paces shows old and new first and waits for Akkoord.

import { fromFile } from '../../engine/history/logSource';
import { activityFileText } from '../../text/activityFile';
import { useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { MANY_STOPS_SENTENCE, manyStops, stopsSentence } from '../../engine/running/bestEffort';
import { effortOffer, judgmentOptions, offerReread, REREAD_SENTENCE, previewEffort, previewVerdict, testBasisLine, testEffortRemark, testState, testStopsRemark, upsertTestJudgment, type PaceChangeRow } from '../../engine/running/testJudgment';
import { formatRaceTime, TEST_DISTANCE_KM } from '../../engine/running/racePrediction';
import { acceptBestEffort } from '../../storage/history/activityDetail';
import type { TestVerdict } from '../../models/testJudgment';
import { todayISO } from '../../utils/dates';
import { SecondaryButton } from '../core/ui';
import { TextButton } from '../core/TextButton';

export function TestVerdictCard({ logId }: { logId: string }) {
  const { sessionLogs, settings, updateSettings, refresh, templates } = useAppData();
  const [asked, setAsked] = useState<{ verdict: TestVerdict; rows: PaceChangeRow[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [offerDismissed, setOfferDismissed] = useState(false);
  const log = sessionLogs.find((l) => l.id === logId);
  const offer = useMemo(() => (log ? effortOffer(log) : undefined), [log]);
  // The best stretch of this run, shown first as numbers when counting it would change your paces.
  const offerRows = useMemo(() => (offer ? previewEffort(sessionLogs, settings, logId, templates) : []), [offer, sessionLogs, settings, templates, logId]);
  const state = useMemo(() => testState(sessionLogs, judgmentOptions(settings, templates), logId), [sessionLogs, settings, templates, logId]);
  if (!state) return null;
  const fastDoubt = state.result.doubt === 'fast';
  const runsDoubt = state.result.doubt === 'runs' || fastDoubt;

  async function save(verdict: TestVerdict) {
    setBusy(true);
    try {
      const list = upsertTestJudgment(settings.testJudgments, { logId, verdict, date: todayISO() });
      await updateSettings({ testJudgments: list });
    } finally {
      setBusy(false);
      setAsked(null);
    }
  }

  async function acceptOffer() {
    setBusy(true);
    try {
      if (await acceptBestEffort(logId)) await refresh();
    } finally {
      setBusy(false);
    }
  }

  // A verdict that changes paces shows them first.
  function choose(verdict: TestVerdict) {
    const rows = previewVerdict(sessionLogs, settings, logId, verdict, todayISO(), templates);
    if (rows.length === 0) void save(verdict);
    else setAsked({ verdict, rows });
  }

  const dim = { color: 'var(--color-ink-dim)' };
  const ink = { color: 'var(--color-ink)' };

  if (asked) {
    return (
      <PaceRows
        title={asked.verdict === 'counts' ? 'Dit worden je tempo\'s' : 'Dit worden je tempo\'s zonder deze test'}
        rows={asked.rows}
        busy={busy}
        onAccept={() => void save(asked.verdict)}
        onCancel={() => setAsked(null)}
      />
    );
  }

  return (
    <div>
      {offer && offerRows.length > 0 && !offerDismissed && (
        <div className="mb-4">
          <p className="text-sm" style={ink}>
            Uit je loop blijkt een beste {String(TEST_DISTANCE_KM).replace('.', ',')} km van <span className="tabular-nums">{formatRaceTime(offer.minutes)}</span>. {stopsSentence(offer) ? `${stopsSentence(offer)} ` : ''}{manyStops(offer) ? `${MANY_STOPS_SENTENCE} ` : ''}{offerReread(offer) ? `${REREAD_SENTENCE} ` : ''}{offer.reread && offer.prevMinutes ? <>Je tempo's rekenen nu met <span className="tabular-nums">{formatRaceTime(offer.prevMinutes)}</span>.</> : "Je tempo's rekenden met de hele loop."}
          </p>
          <div className="mt-2">
            <PaceRows title="Dit worden je tempo's" rows={offerRows} busy={busy} onAccept={() => void acceptOffer()} onCancel={() => setOfferDismissed(true)} cancelLabel="Niet nu" />
          </div>
        </div>
      )}
      <p className="text-xs" style={dim}>{testBasisLine(state.result)}</p>
      {testStopsRemark(state.result) && <p className="text-xs" style={dim}>{testStopsRemark(state.result)}</p>}
      {testEffortRemark(log) && <p className="text-xs" style={dim}>{testEffortRemark(log)}</p>}
      {state.result.basis === 'whole' && !!log?.externalId && !log.bestEffort && !log.bestEffortTried && (
        <p className="text-xs" style={dim}>{fromFile(log) ? activityFileText.detail.test : `Dit is de hele loop. De beste ${String(TEST_DISTANCE_KM).replace('.', ',')} km komt erbij zodra de reeks van je horloge binnen is.`}</p>
      )}
      {state.standing === 'pending' && (
        <div className="mt-3">
          {fastDoubt ? (
            <>
              <p className="text-sm font-semibold" style={ink}>Deze test was onwaarschijnlijk snel voor je gewone lopen. Klopt dit?</p>
              <p className="mt-1 text-xs leading-relaxed" style={dim}>Check de afstand en de tijd. Een fietstocht kan ook zo snel lijken. Tot je antwoordt telt hij niet voor je tempo's.</p>
            </>
          ) : runsDoubt ? (
            <>
              <p className="text-sm font-semibold" style={ink}>Deze test was niet sneller dan je gewone lopen. Klopt dit?</p>
              <p className="mt-1 text-xs leading-relaxed" style={dim}>Tot je antwoordt telt hij niet voor je tempo's.</p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold" style={ink}>Deze test was trager dan je vorige. Telt hij mee voor je tempo's?</p>
              <p className="mt-1 text-xs leading-relaxed" style={dim}>
                Fietsen vooraf, wind of vermoeide benen maken een test trager. Dat zegt weinig over je vorm. Tot je antwoordt blijven je tempo's die van je vorige test.
              </p>
            </>
          )}
          {state.newerWaits && <p className="mt-1 text-xs leading-relaxed" style={dim}>Een nieuwere test wacht ook op je antwoord.</p>}
          <div className="mt-3 flex gap-3">
            <SecondaryButton disabled={busy} onClick={() => choose('counts')}>Telt mee</SecondaryButton>
            <SecondaryButton disabled={busy} onClick={() => choose('ignore')}>Telt niet mee</SecondaryButton>
          </div>
        </div>
      )}
      {state.standing === 'held' && (
        <div className="mt-3">
          <p className="text-sm font-semibold" style={ink}>Deze test was {fastDoubt ? 'onwaarschijnlijk snel voor je gewone lopen' : runsDoubt ? 'niet sneller dan je gewone lopen' : 'trager dan je vorige'} en is niet meegeteld. Telt hij toch mee?</p>
          <p className="mt-1 text-xs leading-relaxed" style={dim}>Een nieuwere test bepaalt nu je tempo's.</p>
          <div className="mt-3 flex gap-3">
            <SecondaryButton disabled={busy} onClick={() => choose('counts')}>Laten meetellen</SecondaryButton>
            <SecondaryButton disabled={busy} onClick={() => choose('ignore')}>Telt niet mee</SecondaryButton>
          </div>
        </div>
      )}
      {state.standing === 'counts' && (
        <div className="mt-1">
          <p className="text-xs" style={dim}>Deze test telt mee voor je tempo's en je voorspelling.</p>
          <TextButton tone="dim" size="xs" disabled={busy} onClick={() => choose('ignore')}>Niet laten meetellen</TextButton>
        </div>
      )}
      {state.standing === 'ignored' && (
        <div className="mt-1">
          <p className="text-xs" style={dim}>Deze test blijft in je logboek, maar telt niet mee voor je tempo's en je voorspelling.</p>
          <TextButton size="xs" disabled={busy} onClick={() => choose('counts')}>Laten meetellen</TextButton>
        </div>
      )}
    </div>
  );
}

// Paces now and after, with "Akkoord" and "Annuleren": see first, then store.
function PaceRows({ title, rows, busy, onAccept, onCancel, cancelLabel = 'Annuleren' }: { title: string; rows: PaceChangeRow[]; busy: boolean; onAccept: () => void; onCancel: () => void; cancelLabel?: string }) {
  const dim = { color: 'var(--color-ink-dim)' };
  const ink = { color: 'var(--color-ink)' };
  return (
    <div role="group" aria-label="Wat er verandert">
      <p className="text-sm font-semibold" style={ink}>{title}</p>
      <ul className="mt-2 flex flex-col gap-2.5">
        {rows.map((r) => (
          <li key={r.label} className="text-sm">
            <span style={ink}>{r.label}</span>
            <span className="block text-xs" style={dim}>Nu <span className="tabular-nums">{r.from}</span></span>
            <span className="block font-medium tabular-nums" style={{ color: 'var(--color-ink)' }}>Straks {r.to}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-relaxed" style={dim}>Je trainingen en het horloge gebruiken deze tempo's bij de volgende keer synchroniseren.</p>
      <div className="mt-3 flex gap-3">
        <SecondaryButton disabled={busy} onClick={onAccept}>Akkoord</SecondaryButton>
        <SecondaryButton disabled={busy} onClick={onCancel}>{cancelLabel}</SecondaryButton>
      </div>
    </div>
  );
}
