import { useEffect, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import type { NightJudgment } from '../../models/checkIn';
import type { WellnessReading } from '../../engine/body/wellnessCheck';
import { reviseCheckInSleep } from '../../engine/body/morningCard';
import { HOUR_CHOICES, nightAskChoices, nightQuestionText, removeJudgment, upsertJudgment } from '../../engine/body/shortNight';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { SecondaryButton, Segmented } from '../core/ui';
import { TextButton } from '../core/TextButton';

// Only your judgment is stored; the numbers of the watch and of intervals.icu stay as they are.

const SAVE_LIMIT_MS = 8000;

/**
 * `quiet`: you opened the question yourself for a night the app does not ask about. `onCancel` closes that question
 * without storing anything.
 */
export function ShortNightAsk({ reading, today, quiet = false, onCancel }: { reading: WellnessReading; today: string; quiet?: boolean; onCancel?: () => void }) {
  const { settings, updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  // The message belongs to the state it came in: when that changes because saving still succeeded, it is gone.
  const [failure, setFailure] = useState<{ text: string; key: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const asked = !reading.night && quiet;
  const night = reading.night ?? (quiet ? reading.judgeable : undefined);
  const stateKey = `${night?.state}|${night?.hours}|${night?.hoursSkipped}`;
  const failed = failure?.key === stateKey ? failure.text : '';
  if (!night) return null;

  // Stores or removes the judgment, and shows it when that fails.
  async function store(judgment: NightJudgment | null) {
    setBusy(true);
    setFailure(null);
    const next = judgment ? upsertJudgment(settings.nightJudgments, judgment) : removeJudgment(settings.nightJudgments, today);
    // A stored sleep answer that only came from the suggestion moves along with the judgment. Your own choice stays.
    const checkIns = settings.morningCheckIns ?? [];
    const mine = checkIns.find((c) => c.date === today);
    const revised = mine ? reviseCheckInSleep(mine, judgment) : undefined;
    const patch = mine && revised && revised !== mine ? { nightJudgments: next, morningCheckIns: checkIns.map((c) => (c.date === today ? revised : c)) } : { nightJudgments: next };
    try {
      await withTimeout(updateSettings(patch), SAVE_LIMIT_MS, 'Opslaan');
      // After undo there is nothing left to judge, so a question you opened yourself closes too.
      if (!judgment) onCancel?.();
    } catch (err) {
      // After a time-out saving goes on and can still succeed: then this line disappears by itself.
      if (alive.current) setFailure({ key: stateKey, text: err instanceof TimeoutError ? 'Nog niet bevestigd. Kijk zo of het staat.' : 'Opslaan lukte niet. Probeer het nog eens.' });
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  const undo = (
    <TextButton tone="dim" className="shrink-0 whitespace-nowrap" disabled={busy} onClick={() => void store(null)}>
      Ongedaan maken
    </TextButton>
  );
  const dim = { color: 'var(--color-ink-dim)' };
  const ink = { color: 'var(--color-ink)' };

  let body;
  if (night.state === 'ask') {
    body = (
      <>
        <p className="text-sm leading-snug" style={ink}>{nightQuestionText(night.minutes, asked)}</p>
        <div className="mt-2 flex gap-2">
          {nightAskChoices(asked).includes('klopt') && <SecondaryButton disabled={busy} onClick={() => void store({ date: today, verdict: 'klopt', minutes: night.minutes })}>Klopt</SecondaryButton>}
          <SecondaryButton disabled={busy} onClick={() => void store({ date: today, verdict: 'niet_goed', minutes: night.minutes })}>Niet goed gemeten</SecondaryButton>
        </div>
        {asked && onCancel && (
          <div className="flex justify-end">
            <TextButton tone="dim" disabled={busy} onClick={onCancel}>Annuleren</TextButton>
          </div>
        )}
      </>
    );
  } else if (night.state === 'klopt') {
    body = (
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs leading-snug" style={dim}>Die nacht telt gewoon mee.</p>
        {undo}
      </div>
    );
  } else if (night.hours === undefined && !night.hoursSkipped) {
    body = (
      <>
        <p className="text-sm leading-snug" style={ink}>Die nacht telt niet mee. Hoe lang sliep je ongeveer?</p>
        <div className="mt-2" aria-busy={busy}>
          <Segmented<number>
            label="Hoe lang sliep je ongeveer"
            tall
            value={undefined}
            options={HOUR_CHOICES.map((h) => ({ value: h, label: `${h} u`, disabled: busy }))}
            onChange={(h) => void store({ date: today, verdict: 'niet_goed', minutes: night.minutes, hours: h })}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <TextButton disabled={busy} onClick={() => void store({ date: today, verdict: 'niet_goed', minutes: night.minutes, hoursSkipped: true })}>
            Weet ik niet
          </TextButton>
          {undo}
        </div>
      </>
    );
  } else {
    body = (
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs leading-snug" style={dim}>
          {night.hours ? `Die nacht telt niet mee. Jij schat ongeveer ${night.hours} uur.` : 'Die nacht telt niet mee.'}
        </p>
        <TextButton className="shrink-0 whitespace-nowrap" disabled={busy} onClick={() => void store({ date: today, verdict: 'niet_goed', minutes: night.minutes })}>
          Uren wijzigen
        </TextButton>
      </div>
    );
  }

  return (
    <div role="group" aria-label="Korte nacht">
      {body}
      {busy && <p className="mt-1 text-xs" role="status" style={dim}>Even opslaan...</p>}
      {failed && <p className="mt-1 text-xs" role="status" style={{ color: 'var(--color-warning)' }}>{failed}</p>}
    </div>
  );
}
