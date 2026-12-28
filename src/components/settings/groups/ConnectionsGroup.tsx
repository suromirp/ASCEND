import { useContext, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES } from '../../../data/settingsChoices';
import { DEFAULT_WATCH_NAME_PREFIX } from '../../../engine/integrations/watchWorkout';
import { resolveStravaTextParts } from '../../../engine/integrations/activityText';
import { resolveWatchModel } from '../../../engine/integrations/watchFields';
import { resolveOldRunsMonths } from '../../../engine/integrations/oldRunsImport';
import type { WatchUseKey } from '../../../engine/integrations/watchUse';
import { getConnection, setAutoTick, setWatchLeads, setTakeCorrections, setWatchUse, syncWatchActivities } from '../../../storage/integrations/externalActivities';
import { setThresholdKept, setWatchWorkoutsEnabled, syncWatchWorkouts } from '../../../storage/integrations/watchWorkouts';
import { disableHealthConnect, enableHealthConnect, openHealthConnectSettings, syncHealthConnect } from '../../../storage/integrations/healthConnect';
import { healthEnableNote, healthOffNote, type HealthNote } from '../../../engine/integrations/healthConnectNote';
import { rowSummary } from '../../../engine/settings/settingsSummary';
import { watchText } from '../../../text/watch';
import { TextButton } from '../../core/TextButton';
import { ownThreshold } from '../../../engine/integrations/watchHeartRate';
import { withTimeout } from '../../../utils/withTimeout';
import { WORK_TIMEOUT_MS } from '../../integrations/useWatchWorkoutControls';
import { SettingsSection } from '../SettingsList';
import { SettingsAdvancedContext } from '../jumpContext';
import { BundleSheet } from './BundleSheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { ThresholdSheet } from './ThresholdSheet';
import { OldRunsPanel } from './OldRunsPanel';
import { SummaryRow } from './SummaryRow';
import { anyShown } from './rowShown';
import type { GroupProps } from './types';
import { useTestReadiness } from '../../running/useTestReadiness';

// What goes on or off here belongs to this device and does not travel in a backup.
export function ConnectionsGroup({ facts, reload, sheet, setSheet }: GroupProps) {
  const navigate = useNavigate();
  const { settings, updateSettings } = useAppData();
  const { onAdvanced } = useContext(SettingsAdvancedContext);
  // Three facts from your last run, only with Garmin linked.
  const readiness = useTestReadiness(facts.watch?.linked === true);
  const [note, setNote] = useState<string | null>(null);
  // A choice in the sheet about trainings on your watch opens its own sheet on top of it.
  const [inner, setInner] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  // The sentence after turning Health Connect on or off, and a lock so that a second tap does not ask twice.
  const [health, setHealth] = useState<HealthNote | null>(null);
  const healthBusy = useRef(false);

  // On: only now Android asks for permission, and then a round follows at once. Every outcome is below the row.
  async function changeHealth(on: boolean) {
    if (healthBusy.current) return;
    healthBusy.current = true;
    setHealth(on ? { text: 'Even kijken bij Health Connect…', tone: 'ok' } : null);
    try {
      if (on) setHealth(healthEnableNote(await enableHealthConnect()));
      else {
        await disableHealthConnect();
        setHealth(healthOffNote());
      }
    } catch {
      setHealth({ text: 'Dat lukte niet. Probeer het zo opnieuw.', tone: 'warn' });
    } finally {
      healthBusy.current = false;
      reload();
    }
  }

  // Off: removed from the phone. On: fetched at once, when there is a source.
  async function changeUse(key: WatchUseKey, on: boolean) {
    try {
      await setWatchUse({ [key]: on });
      if (on && (await getConnection())) await syncWatchActivities({ force: true });
      // The same choices hold for Health Connect: what goes on again is fetched at once.
      if (on && facts.healthConnect?.enabled) await syncHealthConnect({ force: true });
    } finally {
      reload();
    }
  }

  async function changeSend(on: boolean) {
    setNote(null);
    try {
      const switched = await setWatchWorkoutsEnabled(on);
      if (switched.status === 'error') setNote(switched.message);
      else if (on) {
        const result = await syncWatchWorkouts({ force: true });
        if (result.status === 'error') setNote(result.message);
      }
    } finally {
      reload();
    }
  }

  // The name of what was already sent changes with the next round, which runs at once when sending is on.
  async function changePrefix(choice: 'short' | 'long' | 'none') {
    setNote(null);
    try {
      await updateSettings({ watchNamePrefix: choice });
      if (facts.watch?.sendEnabled) {
        const result = await syncWatchWorkouts({ force: true });
        if (result.status === 'error') setNote(result.message);
      }
    } finally {
      reload();
    }
  }

  // The heart rates on the watch change with the next round, which runs at once when sending is on.
  async function changeHr(patch: { watchHeartRate?: 'ascend' | 'intervals'; watchCalmRun?: boolean; watchPlaceWorkout?: boolean; watchWalkBpm?: boolean; shortTestWatch?: boolean }) {
    setNote(null);
    try {
      await updateSettings(patch);
      if (facts.watch?.sendEnabled) {
        const result = await syncWatchWorkouts({ force: true });
        if (result.status === 'error') setNote(result.message);
      }
    } finally {
      reload();
    }
  }
  // On asks first in its own sheet; off puts back what stood in intervals.icu.
  async function dropThreshold() {
    if (dropping) return;
    setDropping(true);
    setNote(null);
    try {
      const result = await withTimeout(setThresholdKept(false), WORK_TIMEOUT_MS);
      if (result.status === 'error') setNote(watchText.threshold.notSaved);
      else if (result.status === 'not-restored') setNote(watchText.threshold.notRestored);
      else if (result.status === 'not-sent') setNote(result.message);
    } catch {
      setNote(watchText.threshold.tooSlow);
    } finally {
      setDropping(false);
      reload();
    }
  }
  const changeCalm = (on: boolean) => changeHr({ watchCalmRun: on });
  const changePlaceWorkout = (on: boolean) => changeHr({ watchPlaceWorkout: on });
  const changeWalkBpm = (on: boolean) => changeHr({ watchWalkBpm: on });

  // With Health Connect on, not everything comes from the watch.
  const usageTitle = facts.healthConnect?.enabled ? 'Gebruik van je gegevens' : 'Gebruik van je horloge';
  const usageRow = <SummaryRow id="bundel-horloge-gebruik" title={usageTitle} facts={facts} onClick={() => setSheet('bundel-horloge-gebruik')} />;

  return (
    <>
      {note && <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, color: 'var(--color-warning)' }} role="status">{note}</p>}

      <SettingsSection title={watchText.source.label}>
        <SummaryRow id="garmin" title="Via intervals.icu" facts={facts} onClick={() => navigate('/koppelen/horloge')} />
        {/* Without a source a row does not belong here (SHOW_WHEN in data/settingsLayout.ts). Without a linked watch but with
            Health Connect on, this row is at Health Connect. */}
        {facts.watch?.linked === true && usageRow}
        <SummaryRow id="bundel-afvinken" title="Trainingen die binnenkomen" facts={facts} onClick={() => setSheet('bundel-afvinken')} />
        <SummaryRow id="bundel-horloge-sturen" title="Trainingen naar je horloge" facts={facts} onClick={() => setSheet('bundel-horloge-sturen')} />
      </SettingsSection>

      {facts.watch?.linked === true && (
        <SettingsSection title="Klaar voor je test">
          <div className="flex flex-col gap-1.5 px-4 py-3" role="status" aria-live="polite" data-row="klaar-voor-test">
            {!readiness && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Even kijken naar je laatste loop…</p>}
            {readiness?.empty && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{readiness.empty}</p>}
            {readiness?.facts.map((f) => (
              <p key={f.id} className="text-sm leading-snug" style={{ color: f.ok ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>{f.line}</p>
            ))}
          </div>
        </SettingsSection>
      )}

      {/* No heading: the row itself is named Health Connect. On an iPhone it does not exist, and then there is no card. */}
      {!rowSummary('health-connect', facts).hidden && (
        <SettingsSection>
          {/* In the browser dimmed with an explanation, without a switch
              (engine/settings/settingsSummary.ts#healthConnectRow). */}
          <SummaryRow id="health-connect" title="Health Connect" facts={facts} kind="static" onChange={(on) => void changeHealth(on)} />
          {facts.watch?.linked !== true && usageRow}
        </SettingsSection>
      )}
      {health && (
        <div role="status">
          <p className={`st-hint${health.tone === 'warn' ? ' warn' : ''}`}>{health.text}</p>
          {health.openSettings && (
            <div className="st-hint" style={{ marginTop: 0 }}>
              <TextButton onClick={() => void openHealthConnectSettings().then((ok) => !ok && setHealth({ text: 'Health Connect ging niet open. Je vindt het in de instellingen van je telefoon.', tone: 'warn' }))}>Health Connect openen</TextButton>
            </div>
          )}
        </div>
      )}
      {/* After every round one line per kind with what came in, also when there was nothing new. */}
      {!onAdvanced && facts.healthConnect?.enabled && !facts.healthConnect.errorKind && facts.healthConnect.roundLines && (
        <div role="status">
          {facts.healthConnect.roundLines.map((line) => <p key={line} className="st-hint" style={{ marginTop: 0 }}>{line}</p>)}
        </div>
      )}

      <SettingsSection title="MacroFactor">
        <SummaryRow id="macrofactor" title="Gewicht inlezen" facts={facts} onClick={() => navigate('/koppelen/macrofactor')} />
      </SettingsSection>

      {/* A run at walking pace becomes a walk, and a hard loose run a tempo run (engine/integrations/activityFit.ts). */}
      {anyShown(['datavelden-model'], facts) && (
        <SettingsSection>
          <SummaryRow id="datavelden-model" title="Model" facts={facts} onClick={() => setSheet('datavelden-model')} />
        </SettingsSection>
      )}

      {sheet === 'bundel-afvinken' && (
        <BundleSheet eyebrow="Lijf en horloge" title="Trainingen die binnenkomen" line="Wat er gebeurt met een training van je horloge." onClose={() => setSheet(null)}>
          <SummaryRow id="vanzelf-afvinken" title="Vanzelf afvinken" facts={facts} onChange={(on) => void setAutoTick(on).finally(reload)} />
          <SummaryRow id="horloge-leidend" title={watchText.leads} facts={facts} onChange={(on) => void setWatchLeads(on).finally(reload)} />
          <SummaryRow id="correcties-overnemen" title="Correcties uit intervals.icu overnemen" facts={facts} onChange={(on) => void setTakeCorrections(on).finally(reload)} />
          <SummaryRow id="horloge-soort" title="Soort van een loop toetsen" facts={facts} onChange={(on) => void updateSettings({ watchKindCheck: on })} />
        </BundleSheet>
      )}

      {sheet === 'oude-lopen' && (
        <BundleSheet eyebrow="Lijf en horloge" title="Oudere lopen ophalen" line="Eén keer, als jij erom vraagt. Wat er al staat, blijft zoals het is." onClose={() => setSheet(null)} footer={<OldRunsPanel />}>
          <SummaryRow id="oude-lopen-periode" title="Hoe ver terug" facts={facts} onClick={() => setInner('oude-lopen-periode')} />
        </BundleSheet>
      )}

      {inner === 'oude-lopen-periode' && (
        <ChoiceFromDef def={CHOICES.oudeLopenPeriode} value={resolveOldRunsMonths(settings.oldRunsMonths)} onPick={(v) => void updateSettings({ oldRunsMonths: v })} onClose={() => setInner(null)} />
      )}

      {sheet === 'datavelden-model' && (
        <ChoiceFromDef def={CHOICES.horlogeModel} value={resolveWatchModel(settings.watchModel).id} onPick={(v) => void updateSettings({ watchModel: v })} onClose={() => setSheet(null)} />
      )}

      {sheet === 'strava-tekst-inhoud' && (
        <ChoiceFromDef def={CHOICES.stravaInhoud} value={resolveStravaTextParts(settings.stravaTextParts)} onPick={(v) => void updateSettings({ stravaTextParts: v })} onClose={() => setSheet(null)} />
      )}

      {sheet === 'bundel-horloge-gebruik' && (
        <BundleSheet eyebrow="Lijf en horloge" title={usageTitle} line="Uit betekent: niet meer ophalen en niet bewaren." onClose={() => setSheet(null)}>
          <SummaryRow id="garmin-trainingen" title="Trainingen" facts={facts} onChange={(on) => void changeUse('activities', on)} />
          <SummaryRow id="horloge-details" title="Details van lopen" facts={facts} onChange={(on) => void changeUse('details', on)} />
          <SummaryRow id="slaap" title="Slaap" facts={facts} onChange={(on) => void changeUse('sleep', on)} />
          <SummaryRow id="rusthartslag" title="Rusthartslag" facts={facts} onChange={(on) => void changeUse('restingHeartRate', on)} />
          <SummaryRow id="hrv" title="HRV" facts={facts} onChange={(on) => void changeUse('hrv', on)} />
        </BundleSheet>
      )}

      {sheet === 'bundel-horloge-sturen' && (
        <BundleSheet eyebrow="Lijf en horloge" title="Trainingen naar je horloge" onClose={() => setSheet(null)}>
          <SummaryRow id="naar-horloge" title="Trainingen naar je horloge" facts={facts} onChange={(on) => void changeSend(on)} />
          <SummaryRow id="horloge-voorvoegsel" title="Voorvoegsel voor de naam" facts={facts} onClick={() => setInner('horloge-voorvoegsel')} />
          <SummaryRow id="horloge-hartslag" title="Hartslag op je horloge" facts={facts} onClick={() => setInner('horloge-hartslag')} />
          <SummaryRow id="horloge-drempel" title={watchText.threshold.title} facts={facts} busyLine={dropping ? watchText.threshold.busy : undefined} onChange={(on) => (on ? setInner('horloge-drempel') : void dropThreshold())} />
          <SummaryRow id="horloge-rustige-loop" title="Rustige loop: ruime grens" facts={facts} onChange={(on) => void changeCalm(on)} />
          <SummaryRow id="horloge-eigen-workout" title="Eigen workout bij een andere manier" facts={facts} onChange={(on) => void changePlaceWorkout(on)} />
          <SummaryRow id="horloge-wandel-hartslag" title="Hartslag bij wandelen" facts={facts} onChange={(on) => void changeWalkBpm(on)} />
          <SummaryRow id="korte-test-horloge" title="Korte test als workout" facts={facts} onChange={(on) => void changeHr({ shortTestWatch: on })} />
          <SummaryRow id="horloge-gedaan-weghalen" title="Gedane trainingen weghalen" facts={facts} onChange={(on) => void updateSettings({ watchRemoveDone: on })} />
        </BundleSheet>
      )}

      {inner === 'horloge-voorvoegsel' && (
        <ChoiceFromDef def={CHOICES.voorvoegsel} value={settings.watchNamePrefix ?? DEFAULT_WATCH_NAME_PREFIX} onPick={(v) => void changePrefix(v)} onClose={() => setInner(null)} />
      )}

      {inner === 'horloge-drempel' && <ThresholdSheet there={facts.watch?.hrBasis?.lthr} here={ownThreshold(settings.heartRate)} onNote={setNote} onDone={reload} onClose={() => setInner(null)} />}

      {inner === 'horloge-hartslag' && (
        <ChoiceFromDef def={CHOICES.hartslagHorloge} value={settings.watchHeartRate ?? 'ascend'} onPick={(v) => void changeHr({ watchHeartRate: v })} onClose={() => setInner(null)} />
      )}
    </>
  );
}
