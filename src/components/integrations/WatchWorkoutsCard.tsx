import { useState, type ReactNode } from 'react';
import { Card, Eyebrow, InfoButton, PrimaryButton, SecondaryButton } from '../core/ui';
import { cleanUpWatchWorkouts, resendWatchWorkouts, sendNextWatchWorkout, syncWatchWorkouts } from '../../storage/integrations/watchWorkouts';
import { formatDateNL } from '../../utils/dates';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { type WatchWorkoutControls, WORK_TIMEOUT_MS } from './useWatchWorkoutControls';
import type { WatchBrand } from '../../engine/integrations/watchBrand';
import { watchText } from '../../text/watch';
import { useWatchBrand } from './useWatchBrand';
import { NoticeLine } from './NoticeLine';

const T = watchText.send;
// How a sent training reaches the watch. A Garmin has its own longer help below.
const SEND: Record<WatchBrand, { next: string; how: string; after: string; help?: { title: string; text: string } }> = {
  garmin: { next: T.garminNext, how: T.garminHow, after: T.garminAfter },
  apple: { next: T.appleNext, how: T.appleHow, after: T.appleAfter, help: { title: T.appleHelpTitle, text: T.appleHelp } },
  android: { next: T.androidNext, how: T.androidHow, after: T.androidAfter, help: { title: T.androidHelpTitle, text: T.androidHelp } },
};

export function WatchWorkoutsCard({ controls }: { controls: WatchWorkoutControls }) {
  const brand = useWatchBrand();
  const { state, busy, setBusy, buttonNotice, setButtonNotice: setNotice, reload } = controls;
  // The switch says its own errors under itself; what it did well shows here.
  const notice = buttonNotice ?? (controls.notice?.tone === 'ok' ? controls.notice : null);

  async function testOne() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await sendNextWatchWorkout();
      if (result.status === 'ok') {
        setNotice({
          tone: 'ok',
          text: `Gelukt. "${result.name}" van ${formatDateNL(result.date)} staat nu in je intervals.icu-agenda. ${SEND[brand].next}`,
        });
      } else if (result.status === 'nothing') {
        setNotice({ tone: 'error', text: 'Er staat de komende 7 dagen geen training die naar je horloge kan. Kracht en rustdagen gaan niet mee.' });
      } else if (result.status === 'not-connected') {
        setNotice({ tone: 'error', text: 'Er is geen koppeling met intervals.icu.' });
      } else {
        setNotice({ tone: 'error', text: `Het is niet gelukt. ${result.message}` });
      }
    } finally {
      setBusy(false);
      await reload();
    }
  }

  async function updateNow() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await syncWatchWorkouts({ force: true });
      if (result.status === 'error') setNotice({ tone: 'error', text: result.message });
      else if (result.status === 'ok') setNotice({ tone: 'ok', text: `Bijgewerkt: ${result.created} nieuw, ${result.updated} aangepast, ${result.removed} weggehaald.` });
    } finally {
      setBusy(false);
      await reload();
    }
  }

  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [showInfo, setShowInfo] = useState(false);

  async function takeAway() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await withTimeout(cleanUpWatchWorkouts(), WORK_TIMEOUT_MS);
      if (result.status === 'ok') {
        const n = result.removed;
        const what = n === 0 ? 'Er stond niets van ASCEND in je intervals.icu-agenda.' : `${n} ${n === 1 ? 'training' : 'trainingen'} weggehaald uit je intervals.icu-agenda${result.strays > 0 ? `, waarvan ${result.strays} oude die niet meer bijgehouden werden` : ''}.`;
        setNotice({ tone: 'ok', text: state?.enabled ? `${what} De schakelaar staat aan: bij de volgende ronde komen de komende 7 dagen er weer in.` : what });
      } else {
        setNotice({ tone: 'error', text: result.status === 'error' ? result.message : 'Er is geen koppeling met intervals.icu.' });
      }
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof TimeoutError ? 'Dat duurde te lang. Er is niets stuk: probeer het zo nog eens.' : 'Weghalen is niet gelukt.' });
    } finally {
      setConfirmingRemove(false);
      setBusy(false);
      await reload();
    }
  }

  async function resend() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await withTimeout(resendWatchWorkouts(), WORK_TIMEOUT_MS);
      if (result.status === 'ok') {
        const n = result.sent;
        setNotice({ tone: 'ok', text: `${n} ${n === 1 ? 'training' : 'trainingen'} opnieuw verstuurd${result.removed > n ? `. ${result.removed - n} oude weggehaald` : ''}.` });
      } else if (result.status === 'error') {
        setNotice({ tone: 'error', text: result.message });
      } else {
        setNotice({ tone: 'error', text: result.status === 'off' ? 'De schakelaar staat uit.' : 'Er is geen koppeling met intervals.icu.' });
      }
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof TimeoutError ? 'Dat duurde te lang. Er is niets stuk: probeer het zo nog eens.' : 'Opnieuw versturen is niet gelukt.' });
    } finally {
      setBusy(false);
      await reload();
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <Eyebrow>{watchText.check.send}</Eyebrow>
        <InfoButton onClick={() => setShowInfo((v) => !v)} label="Hoe werkt dit, en hoe ruim je op?" />
      </div>
      {showInfo && <WatchInfo brand={brand} />}
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
        Staat Trainingen naar je horloge sturen aan (bij Verbonden), dan komen de trainingen van de komende 7 dagen in je intervals.icu-agenda, met je tempo's uit de testloop of je hartslagzones als doel. Verplaats of sla je er een over, dan volgt de agenda. Alleen wat van hieruit gestuurd is wordt aangeraakt; je eigen trainingen in intervals.icu blijven met rust.
      </p>
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
        {SEND[brand].how}
      </p>
      {state?.enabled && (
        <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          Bijwerken gebeurt hooguit eens per 15 minuten, bij het openen van de app en na elke wijziging in je planning. Op het trainingsscherm zie je per training of het gelukt is.
        </p>
      )}
      {state?.lastError && !notice && <NoticeLine notice={{ tone: 'error', text: state.lastError }} />}
      {notice && <NoticeLine notice={notice} />}
      {confirmingRemove ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
            Alle komende trainingen van hieruit gaan uit je intervals.icu-agenda, ook oude van een test of een eerdere installatie. Je eigen trainingen blijven staan.
          </p>
          <div className="flex gap-3">
            <SecondaryButton onClick={() => setConfirmingRemove(false)} disabled={busy}>Annuleren</SecondaryButton>
            <PrimaryButton fullWidth={false} onClick={() => void takeAway()} disabled={busy}>{busy ? 'Bezig…' : 'Weghalen'}</PrimaryButton>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {state?.enabled && <SecondaryButton onClick={() => void resend()} disabled={busy}>{busy ? 'Bezig…' : 'Opnieuw versturen'}</SecondaryButton>}
          <SecondaryButton onClick={() => void testOne()} disabled={busy}>Eén training testen</SecondaryButton>
          {state?.enabled && <SecondaryButton onClick={() => void updateNow()} disabled={busy}>Nu bijwerken</SecondaryButton>}
          <SecondaryButton onClick={() => setConfirmingRemove(true)} disabled={busy}>Weghalen uit intervals.icu</SecondaryButton>
        </div>
      )}
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
        De test stuurt alleen de eerstvolgende training, ook als de schakelaar uit staat. Kijk daarna in je intervals.icu-agenda of de stappen kloppen.
      </p>
    </Card>
  );
}

// In plain words: what runs by itself, how to recognise it and how to clean up. Only what is known is stated as
// fact.
function WatchInfo({ brand }: { brand: WatchBrand }) {
  const { help } = SEND[brand];
  return (
    <div className="flex flex-col gap-3 rounded-xl border p-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
      <InfoPoint title="Wat vanzelf gaat">
        Staat de schakelaar aan, dan komen de trainingen van de komende 7 dagen in je intervals.icu-agenda en worden ze bijgewerkt na elke wijziging in je planning. Wat je overslaat gaat er altijd uit, en wat je hebt gedaan ook als Gedane trainingen weghalen aan staat. {SEND[brand].after}
      </InfoPoint>
      <InfoPoint title="Zo herken je ze">
        De naam begint met ASC, met ASCEND · of met niets: dat kies je hierboven. In de beschrijving staat bovenaan voor welke dag hij gepland is.
      </InfoPoint>
      <InfoPoint title="Opruimen">
        Opnieuw versturen haalt alle komende ASCEND-trainingen weg en stuurt de komende 7 dagen opnieuw. Weghalen doet alleen het eerste. Beide zoeken ook oude trainingen van ASCEND in je agenda, bijvoorbeeld van een test. Alleen trainingen uit ASCEND gaan weg; je eigen trainingen en je activiteiten blijven staan.
      </InfoPoint>
      {help ? <InfoPoint title={help.title}>{help.text}</InfoPoint> : <InfoPoint title="En in Garmin Connect zelf">
        De lijst Workouts in Garmin Connect is van hieruit niet te zien of te wissen. Staat daar na het weghalen en synchroniseren nog iets van ASCEND, verwijder het dan in Garmin Connect. Of intervals.icu een weggehaalde training ook zelf uit Garmin Connect haalt, is niet zeker: op het forum van intervals.icu staat alleen dat het geplande trainingen die meer dan een dag oud zijn zelf opruimt. Kijk na het weghalen en synchroniseren even in Garmin Connect.
      </InfoPoint>}
    </div>
  );
}

function InfoPoint({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{title}</p>
      <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{children}</p>
    </div>
  );
}
