// Linking a watch. A Garmin, or an app beside an Apple Watch, sends the activities to intervals.icu; a Samsung or another
// Android watch shares them through Health Connect. The brand only changes the steps and texts
// (engine/integrations/watchBrand.ts). ASCEND reads the last days at intervals.icu with your
// own key, which stays on the phone and is in no export. Sending trainings to the calendar is off by default, and body
// weight never comes from the watch.

import { settingsText } from '../text/settings';
import { isOutOfSight } from '../engine/settings/fixedSettings';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { SettingsPageLink } from '../components/settings/SettingsLink';
import { Card, Eyebrow, PrimaryButton, SecondaryButton, Toggle, PageHeader } from '../components/core/ui';
import {
  clearConnection,
  forgetDeclinedAlignments,
  getConnection,
  getWatchState,
  maskKey,
  saveConnection,
  setAutoTick,
  setWatchLeads,
  setWatchUse,
  syncWatchActivities,
  syncWatchHistory,
  type SyncResult,
  type WatchActivityState,
} from '../storage/integrations/externalActivities';
import { useAppData } from '../state/AppDataContext';
import { resolveMorningBackup } from '../engine/integrations/morningBackup';
import { AlignProposalCard, AlignedSheet } from '../components/integrations/WatchAlignCard';
import { WatchSetupGuide } from '../components/integrations/WatchSetupGuide';
import { useAlignActions, useWatchAlign } from '../components/integrations/useWatchAlign';
import { HISTORY_MAX_DAYS } from '../engine/integrations/watchAlign';
import { watchOverview, watchOverviewText } from '../engine/integrations/watchStatus';
import { DEFAULT_WATCH_NAME_PREFIX, type WatchNamePrefix } from '../engine/integrations/watchWorkout';
import { pauseWatchWorkouts, syncWatchWorkouts } from '../storage/integrations/watchWorkouts';
import type { WatchUseKey } from '../engine/integrations/watchUse';
import { intervalsErrorMessage, normalizeConnection, type IntervalsConnection } from '../integrations/intervals/connection';
import { formatDateNL, todayISO, localDateOf } from '../utils/dates';
import { formatClock } from '../utils/clock';
import { type Notice, NoticeLine } from '../components/integrations/NoticeLine';
import { useWatchWorkoutControls } from '../components/integrations/useWatchWorkoutControls';
import { LinkCheckCard } from '../components/integrations/LinkCheckCard';
import { useWatchBrand } from '../components/integrations/useWatchBrand';
import { LinkStep } from '../components/integrations/LinkStep';
import { AndroidLinkSteps, AndroidSendCard } from '../components/integrations/AndroidWatchLink';
import { watchBrandChoices, type WatchBrand } from '../engine/integrations/watchBrand';
import { syncHealthConnect } from '../storage/integrations/healthConnect';
import { isAppleMobile } from '../utils/applePhone';
import { watchText } from '../text/watch';
import { WatchWorkoutsCard } from '../components/integrations/WatchWorkoutsCard';

const text = watchText.page;

const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };

const PREFIX_CHOICES: [WatchNamePrefix, string][] = [['short', text.prefixShort], ['long', text.prefixLong], ['none', text.prefixNone]];

const NO_MORNING: Record<WatchBrand, string> = { garmin: watchText.link.noMorningGarmin, apple: watchText.link.noMorningApple, android: watchText.link.noMorningAndroid };

export function WatchLinkPage() {
  const [connection, setConnection] = useState<IntervalsConnection | null | undefined>(undefined);
  const [watch, setWatch] = useState<WatchActivityState | null>(null);
  const [athleteId, setAthleteId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirmingUnlink, setConfirmingUnlink] = useState(false);
  const { templates, settings, updateSettings } = useAppData();
  const brand = useWatchBrand();
  // With morning values in the backup they survive unlinking (storage/integrations/wellness.ts#clearWellness).
  const keepMornings = resolveMorningBackup(settings);

  const load = useCallback(async () => {
    try {
      setConnection(await getConnection());
      setWatch(await getWatchState());
    } catch {
      setConnection(null);
    }
  }, []);
  useEffect(() => {
    void Promise.all([getConnection(), getWatchState()])
      .then(([c, w]) => {
        setConnection(c);
        setWatch(w);
      })
      .catch(() => setConnection(null));
  }, []);

  async function changeLeads(on: boolean) {
    setWatch((w) => (w ? { ...w, watchLeads: on } : w));
    try {
      await setWatchLeads(on);
    } catch {
      await load();
    }
  }

  async function refetchHistory() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await syncWatchHistory({ force: true });
      if (result.status === 'ok') setNotice({ tone: 'ok', text: text.historyDone(result.count, formatDateNL(result.from)) });
      else if (result.status === 'nothing') setNotice({ tone: 'ok', text: text.historyNothing });
      else if (result.status === 'error') setNotice({ tone: 'error', text: result.message });
      else setNotice({ tone: 'error', text: text.historyOff });
    } finally {
      await load();
      setBusy(false);
    }
  }

  async function changeAutoTick(on: boolean) {
    setWatch((w) => (w ? { ...w, autoTick: on } : w));
    try {
      await setAutoTick(on);
    } catch {
      await load();
    }
  }

  // A switch of the card "Wat ASCEND van je horloge gebruikt". Off: gone from the phone at once. On: fetched right
  // away when there is a connection.
  async function changeUse(key: WatchUseKey, on: boolean) {
    setWatch((w) => (w ? { ...w, use: { ...w.use, [key]: on } } : w));
    try {
      await setWatchUse({ [key]: on });
      if (on && (await getConnection())) await syncWatchActivities({ force: true });
      // The same choices hold for Health Connect; when it is off this does nothing.
      if (on) await syncHealthConnect({ force: true });
    } catch {
      // The switch shows what was stored once the state is read again.
    } finally {
      await load();
    }
  }

  function describeResult(result: SyncResult): Notice {
    if (result.status === 'error') return { tone: 'error', text: result.message };
    if (result.status === 'ok') {
      const activities = watch && !watch.use.activities
        ? text.worksOff
        : text.worksCount(result.count);
      if (!result.wellness) return { tone: 'ok', text: activities };
      return {
        tone: 'ok',
        text: result.wellness.days > 0
          ? `${activities} ${text.worksMornings(result.wellness.days, result.wellness.today)}`
          : `${activities} ${NO_MORNING[brand]}`,
      };
    }
    return { tone: 'ok', text: text.works };
  }

  // Test what was typed; only a working connection is kept.
  async function connect() {
    setBusy(true);
    setNotice(null);
    try {
      const typed = normalizeConnection({ athleteId, apiKey });
      const result = await syncWatchActivities({ connection: typed, force: true });
      if (result.status === 'ok') {
        await saveConnection(typed);
        setApiKey('');
        setNotice(describeResult(result));
        await load();
      } else {
        setNotice(describeResult(result));
      }
    } catch (err) {
      setNotice({ tone: 'error', text: intervalsErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function testStored() {
    setBusy(true);
    setNotice(null);
    try {
      setNotice(describeResult(await syncWatchActivities({ force: true })));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    setBusy(true);
    try {
      const threshold = (await pauseWatchWorkouts()).status;
      await clearConnection();
      setConfirmingUnlink(false);
      if (threshold !== 'ok') setNotice({ tone: 'error', text: watchText.threshold.unlinkedLeft });
      else setNotice({ tone: 'ok', text: keepMornings
        ? text.unlinkedKeep
        : text.unlinked });
      await load();
    } finally {
      setBusy(false);
    }
  }

  const connected = !!connection;
  const android = brand === 'android';
  // With an Android watch intervals.icu is only for sending, so its steps wait for a tap.
  const [sendOpen, setSendOpen] = useState(false);
  const throughIntervals = !android || connected;
  const steps = brand === 'apple'
    ? [watchText.link.account, watchText.link.appleApp, watchText.link.appleSwitches, watchText.link.key, watchText.link.sendSwitch]
    : [watchText.link.account, watchText.link.garminLink, watchText.link.key, watchText.link.sendSwitch];
  const workouts = useWatchWorkoutControls();
  const align = useWatchAlign();
  const alignActions = useAlignActions(align.items);
  const [showAligned, setShowAligned] = useState(false);
  // From "Je horloge instellen" at a training: straight to "Je horloge instellen".
  const toWatchSetup = (useLocation().state as { section?: string } | null)?.section === 'horloge-instellen';

  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-10 pt-6">
      <PageHeader eyebrow={settingsText.groups.body} title={watchText.link.pageTitle} line={android ? watchText.link.androidLine : watchText.link.pageLine} />
      <SettingsPageLink page="lichaam" row="garmin" label={text.toSettings} />

      <Card className="flex flex-col gap-3">
        <Eyebrow>{watchText.brand.title}</Eyebrow>
        <div className="flex gap-2" role="radiogroup" aria-label={watchText.brand.title}>
          {watchBrandChoices(brand, isAppleMobile()).map((key) => (
            <RadioChip key={key} on={brand === key} onClick={() => void updateSettings({ watchBrand: key })}>{watchText.brand[key]}</RadioChip>
          ))}
        </div>
        <Eyebrow>{watchText.link.steps}</Eyebrow>
        {android ? <AndroidLinkSteps quiet={connected ? confirmingUnlink : sendOpen} /> : (
          <>
            {steps.map((step, i) => <LinkStep key={step} n={i + 1}>{step}</LinkStep>)}
            {brand === 'apple' && [watchText.link.appleTrial, watchText.link.appleNotStrava, watchText.link.applePrivacy, watchText.link.appleNeeds].map((line) => (
              <p key={line} className="text-xs leading-snug" style={{ color: 'var(--color-ink)' }}>{line}</p>
            ))}
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              {text.readOnly}
            </p>
          </>
        )}
      </Card>

      {android && !connected && connection !== undefined && <AndroidSendCard open={sendOpen} onOpen={() => setSendOpen(true)} />}

      {connection === undefined ? null : connected ? (
        <Card className="flex flex-col gap-3">
          <Eyebrow>{text.connected}</Eyebrow>
          <div className="flex flex-col gap-1 text-sm" style={{ color: 'var(--color-ink)' }}>
            <p>{text.athleteId}: {connection.athleteId}</p>
            <p>{text.apiKey}: {maskKey(connection.apiKey)}</p>
            <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              {watch?.fetchedAt ? text.fetchedAt(formatDateNL(localDateOf(watch.fetchedAt)), formatClock(watch.fetchedAt)) : text.notFetched}
            </p>
          </div>
          {watch?.lastError && !notice && <NoticeLine notice={{ tone: 'error', text: watch.lastError }} />}
          {notice && <NoticeLine notice={notice} />}
          {confirmingUnlink ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
                {keepMornings
                  ? text.unlinkKeep
                  : text.unlinkAll}
              </p>
              <div className="flex gap-3">
                <SecondaryButton onClick={() => setConfirmingUnlink(false)} disabled={busy}>{text.cancel}</SecondaryButton>
                <PrimaryButton fullWidth={false} onClick={() => void unlink()} disabled={busy}>{text.unlink}</PrimaryButton>
              </div>
            </div>
          ) : (
            <div className="flex gap-3">
              <SecondaryButton onClick={() => void testStored()} disabled={busy}>{busy ? text.busy : text.test}</SecondaryButton>
              <SecondaryButton onClick={() => setConfirmingUnlink(true)} disabled={busy}>{text.unlink}</SecondaryButton>
            </div>
          )}
          <div className="flex flex-col gap-2 border-t pt-3" style={{ borderColor: 'var(--color-card-border)' }}>
            <UseRow
              title={watchText.link.sendTitle}
              text={android ? watchText.link.androidSendText : watchText.link.sendText}
              checked={!!workouts.state?.enabled}
              onChange={(on) => { if (!workouts.busy) void workouts.toggle(on); }}
              note={workouts.busy ? text.busy : workouts.state?.enabled ? watchOverviewText(watchOverview(workouts.state.items, workouts.state.syncedAt, todayISO()), todayISO()) : undefined}
            />
            {workouts.notice?.tone === 'error' && <NoticeLine notice={workouts.notice} />}
          </div>
        </Card>
      ) : throughIntervals || sendOpen ? (
        <Card className="flex flex-col gap-3">
          <Eyebrow>{text.yourData}</Eyebrow>
          <div>
            <label htmlFor="intervals-athlete" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.athleteLabel}</label>
            <input
              id="intervals-athlete"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={athleteId}
              onChange={(e) => setAthleteId(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm"
              style={fieldStyle}
            />
          </div>
          <div>
            <label htmlFor="intervals-key" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.apiKey}</label>
            <input
              id="intervals-key"
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm"
              style={fieldStyle}
            />
          </div>
          {notice && <NoticeLine notice={notice} />}
          <PrimaryButton onClick={() => void connect()} disabled={busy || !athleteId.trim() || !apiKey.trim()}>
            {busy ? text.busy : text.test}
          </PrimaryButton>
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.keptWhenWorks}</p>
        </Card>
      ) : null}

      {/* A new switch makes an earlier answer untrue, so the check starts empty again. */}
      {connected && <LinkCheckCard key={String(workouts.state?.enabled)} />}

      <Card className="flex flex-col gap-4">
        <Eyebrow>{text.useTitle}</Eyebrow>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          {text.useLine}
        </p>
        <UseRow
          title={text.activities}
          text={text.activitiesText}
          checked={watch?.use.activities !== false}
          onChange={(on) => void changeUse('activities', on)}
        />
        <UseRow
          title={text.autoTick}
          text={text.autoTickText}
          checked={watch?.autoTick !== false && watch?.use.activities !== false}
          onChange={(on) => void changeAutoTick(on)}
          note={watch?.use.activities === false ? text.needsActivities : undefined}
        />
        {throughIntervals && (
          <UseRow
            title={watchText.leads}
            text={text.leadsText}
            checked={watch?.watchLeads !== false && watch?.use.activities !== false}
            onChange={(on) => void changeLeads(on)}
            note={watch?.use.activities === false ? text.needsActivities : undefined}
          />
        )}
        {throughIntervals && (
          <UseRow
            title={text.details}
            text={text.detailsText}
            checked={watch?.use.details !== false && watch?.use.activities !== false}
            onChange={(on) => void changeUse('details', on)}
            note={watch?.use.activities === false ? text.needsActivities : undefined}
          />
        )}
        <UseRow
          title={text.sleep}
          text={text.sleepText}
          checked={watch?.use.sleep !== false}
          onChange={(on) => void changeUse('sleep', on)}
        />
        <UseRow
          title={text.restingHeartRate}
          text={text.restingHeartRateText}
          checked={watch?.use.restingHeartRate !== false}
          onChange={(on) => void changeUse('restingHeartRate', on)}
        />
        <UseRow
          title={watchText.check.hrv}
          text={text.hrvText}
          checked={watch?.use.hrv !== false}
          onChange={(on) => void changeUse('hrv', on)}
        />
        {connected && <Eyebrow>{watchText.link.sendOptions}</Eyebrow>}
        {connected && (
          <div className="flex flex-col gap-2">
            <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{text.prefixTitle}</p>
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              {text.prefixText}
            </p>
            <div className="flex gap-2" role="radiogroup" aria-label={text.prefixTitle}>
              {PREFIX_CHOICES.map(([key, label]) => {
                const on = (settings.watchNamePrefix ?? DEFAULT_WATCH_NAME_PREFIX) === key;
                return (
                  <RadioChip key={key} on={on} disabled={workouts.busy} onClick={() => void workouts.changePrefix(key, updateSettings)}>{label}</RadioChip>
                );
              })}
            </div>
          </div>
        )}
        {connected && !isOutOfSight('horloge-eigen-workout', settings) && (
          <UseRow
            title={text.placeWorkout}
            text={text.placeWorkoutText}
            checked={settings.watchPlaceWorkout !== false}
            onChange={(on) => void updateSettings({ watchPlaceWorkout: on }).then(() => syncWatchWorkouts({ force: true }))}
          />
        )}
        {connected && !isOutOfSight('horloge-wandel-hartslag', settings) && (
          <UseRow
            title={text.walkBpm}
            text={text.walkBpmText}
            checked={settings.watchWalkBpm !== false}
            onChange={(on) => void updateSettings({ watchWalkBpm: on }).then(() => syncWatchWorkouts({ force: true }))}
          />
        )}
        {connected && (
          <UseRow
            title={text.removeDone}
            text={text.removeDoneText}
            checked={settings.watchRemoveDone !== false}
            onChange={(on) => void updateSettings({ watchRemoveDone: on })}
          />
        )}
        {throughIntervals && (
          <UseRow
            title={text.sendStatus}
            text={text.sendStatusText}
            checked={settings.showWatchStatus !== false && settings.showWatchStatusOnWeek !== false}
            onChange={(on) => void updateSettings({ showWatchStatus: on, showWatchStatusOnWeek: on })}
          />
        )}
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          {android ? watchText.link.weightAndroid : watchText.link.weight}
        </p>
      </Card>

      {connected && watch?.use.activities !== false && align.items.length > 0 && (
        <AlignProposalCard
          items={align.items}
          templates={templates}
          busy={alignActions.busy}
          onApprove={() => void alignActions.approve()}
          onDecline={() => void alignActions.decline()}
        />
      )}

      {connected && watch?.use.activities !== false && (
        <Card className="flex flex-col gap-3">
          <Eyebrow>{text.alignedTitle}</Eyebrow>
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
            {align.aligned.length === 0
              ? text.alignedNone
              : text.alignedCount(align.aligned.length)}
          </p>
          <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
            {watch?.historyFetchedAt && watch.historyFrom
              ? text.historyFrom(formatDateNL(watch.historyFrom), HISTORY_MAX_DAYS)
              : text.historyWill(HISTORY_MAX_DAYS)}
          </p>
          <div className="flex flex-wrap gap-3">
            {align.aligned.length > 0 && <SecondaryButton onClick={() => setShowAligned(true)} disabled={busy}>{text.alignedOpen}</SecondaryButton>}
            <SecondaryButton onClick={() => void refetchHistory()} disabled={busy}>{busy ? text.busy : text.historyAgain}</SecondaryButton>
            {(watch?.alignDeclined.length ?? 0) > 0 && (
              <SecondaryButton onClick={() => void forgetDeclinedAlignments().then(load)} disabled={busy}>{text.declinedAgain}</SecondaryButton>
            )}
          </div>
        </Card>
      )}
      {showAligned && <AlignedSheet aligned={align.aligned} templates={templates} onClose={() => setShowAligned(false)} />}

      {connected && <WatchWorkoutsCard controls={workouts} />}

      <Card className="flex flex-col gap-3">
        <Eyebrow>{text.morningTitle}</Eyebrow>
        {android ? (
          <>
            <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{watchText.link.morningAndroid}</p>
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{watchText.link.morningAndroidRest}</p>
          </>
        ) : brand === 'apple' ? (
          <>
            <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{watchText.link.morningApple}</p>
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{watchText.link.morningAppleLate} {watchText.link.morningAppleHrv}</p>
          </>
        ) : (
          <>
            <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
              {text.morningGarmin}
            </p>
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              {text.morningGarminHow}
            </p>
          </>
        )}
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          {text.morningHint}
        </p>
      </Card>

      {brand === 'garmin' && <WatchSetupGuide scrollIntoView={toWatchSetup} />}
    </div>
  );
}

function UseRow({ title, text, checked, onChange, note }: { title: string; text: string; checked: boolean; onChange: (on: boolean) => void; note?: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{title}</p>
        <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text}</p>
        {note && <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
      </div>
      <Toggle checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

function RadioChip({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className="min-h-[44px] flex-1 rounded-xl border px-2 text-xs font-medium disabled:opacity-40"
      style={{ borderColor: on ? 'var(--color-action)' : 'var(--color-control-border)', color: on ? 'var(--color-ink)' : 'var(--color-ink-dim)', background: on ? 'var(--color-surface)' : 'transparent' }}
    >
      {children}
    </button>
  );
}
