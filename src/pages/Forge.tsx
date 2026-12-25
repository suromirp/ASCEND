// Forge: your strength training, progress per exercise and what ASCEND would propose next. It counts from your
// own trainings (engine/forge/program/strengthModel/, rules KR-1 to KR-8). Nothing here changes the plan or a
// log, and nothing is a maximum you must reach.

import { plural } from '../text/plural';
import { legFactorsOf } from '../engine/body/legIndexLearning';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, InfoButton, PageHeader, PrimaryButton, SecondaryButton, Segmented } from '../components/core/ui';
import { SettingsPageLink } from '../components/settings/SettingsLink';
import { jumpRoute } from '../components/settings/jump';
import { ExerciseRow } from '../components/forge/session/ExerciseRow';
import { MuscleWeekEntry } from '../components/forge/muscles/MuscleWeekEntry';
import { MilestonesEntry } from '../components/forge/program/MilestonesEntry';
import { StrengthStartEntry } from '../components/forge/program/StrengthStartSheet';
import { ForgeBlockRows } from '../components/forge/program/BlockEndProposal';
import { ForgeKnowsYou } from '../components/forge/session/ForgeKnowsYou';
import { LeftTargetNotice } from '../components/forge/session/LeftTargetNotice';
import { ExerciseHistorySheet } from '../components/forge/exercises/ExerciseHistorySheet';
import { ForgeFilters } from '../components/forge/session/ForgeFilters';
import { exerciseHistories, exerciseViews, legsTiredAt } from '../engine/forge/program/strengthHistory';
import { loadBodyKg } from '../engine/body/weightTrend';
import { isRepsBased, splitByRecency, trainingFilters, visibleViews } from '../engine/forge/session/forgeHistory';
import { compareMoments, type OneRmView } from '../engine/forge/program/strengthSettings/strengthChoices';
import { resolveStrengthSettings } from '../engine/forge/program/strengthSettings/strengthSettings';
import { strengthModelKey } from '../engine/forge/program/strengthSettings/strengthModelKey';
import { useAppData } from '../state/AppDataContext';
import { todayISO } from '../utils/dates';
import { useForgeWords } from '../components/forge/session/useForgeWords';
import { emptyForgeNeed } from '../engine/forge/session/forgeWords';
import { usePageState } from '../components/core/usePageState';
import { TextButton } from '../components/core/TextButton';
import { effectiveStrengthData } from '../engine/forge/exercises/exerciseCorrection';
import { otherDevices } from '../engine/integrations/otherDevice';

export function ForgePage() {
  const forgeWords = useForgeWords();
  const navigate = useNavigate();
  const forgeSettings = jumpRoute('forge', { jumpTo: 'forge' });
  const { sessionLogs, templates, program, settings, updateSettings, injuryNotes } = useAppData();
  const today = todayISO();
  const bodyKg = loadBodyKg(settings);
  // "Deze oefening in Forge" in the logbook passes the name as a search term.
  const location = useLocation();
  const startQuery = (location.state as { zoek?: unknown } | null)?.zoek;
  const [query, setQuery] = usePageState('zoek', typeof startQuery === 'string' ? startQuery : '');
  const [trainingChoice, setTrainingChoice] = usePageState<string | null>('training', null);
  const [openKey, setOpenKey] = usePageState<string | null>('open', null);
  const [historyKey, setHistoryKey] = useState<string | null>(null);
  const [listInfo, setListInfo] = useState(false);

  const strengthKey = strengthModelKey(settings.strengthModel);
  const choices = resolveStrengthSettings(settings.strengthModel);
  const showOneRm = choices.showOneRm;
  const weeks = useMemo(() => compareMoments(choices.compareWeeks), [choices.compareWeeks]);
  // One choice for all rows. The tap shows at once; the stored choice follows.
  const [pendingView, setPendingView] = useState<OneRmView | null>(null);
  const mode: OneRmView = showOneRm ? (pendingView ?? choices.oneRmView) : 'work_weight';
  async function chooseView(next: OneRmView) {
    setPendingView(next);
    try {
      await updateSettings({ strengthModel: { ...settings.strengthModel, oneRmView: next } });
    } finally {
      setPendingView(null);
    }
  }
  const legSafe = legFactorsOf(settings).safe;
  const model = useMemo(() => {
    const s = resolveStrengthSettings(JSON.parse(strengthKey) as typeof settings.strengthModel);
    if (!s.enabled) return undefined;
    const strengthLogs = sessionLogs.filter((l) => (effectiveStrengthData(l)?.length ?? 0) > 0);
    const deps = { logs: sessionLogs, templates, program, bodyKg, sore: { injuries: injuryNotes, checkIns: settings.morningCheckIns ?? [] }, factor: legSafe };
    const histories = exerciseHistories(strengthLogs, templates, deps);
    const tiredNow = legsTiredAt(today, undefined, deps);
    return {
      views: exerciseViews(histories, s, bodyKg, today, tiredNow),
    };
  }, [strengthKey, sessionLogs, templates, program, bodyKg, today, injuryNotes, settings.morningCheckIns, legSafe]);

  const trainings = useMemo(() => (model ? trainingFilters(templates, model.views) : []), [model, templates]);
  // A stored filter for a training that is gone counts as "Alles".
  const training = trainingChoice !== null && trainings.includes(trainingChoice) ? trainingChoice : null;
  const shown = useMemo(() => (model ? visibleViews(model.views, { query, training, sort: choices.listSort }) : []), [model, query, training, choices.listSort]);
  // What you did in the last weeks (up to the furthest comparison point) is on top; exercises of an old program are
  // folded under "Eerder gedaan". A search term searches everything.
  const split = useMemo(() => splitByRecency(shown, today, weeks[1] * 7), [shown, today, weeks]);
  const [showOlder, setShowOlder] = usePageState('eerder', false);
  const historyView = historyKey ? model?.views.find((v) => v.history.key === historyKey) : undefined;
  const otherRows = useMemo(() => (historyView && model ? otherDevices(historyView.history, model.views.map((v) => v.history)) : []), [historyView, model]);
  const filtering = query.trim() !== '' || training !== null;

  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-10 pt-6">
      <PageHeader
        eyebrow="Stand"
        title="Forge"
        line="Je krachttraining: vooruitgang per oefening en het voorstel voor de volgende keer."
        fallback="/stand"
      />

      {/* Only with "Kracht meerekenen" on (the model exists). */}
      {model && <MuscleWeekEntry place="forge" />}
      <StrengthStartEntry />
      {model && <ForgeBlockRows />}
      {model && <MilestonesEntry />}

      {!model && (
        <Card className="flex flex-col gap-3">
          <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>Kracht meerekenen staat uit</p>
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
            Zet je het aan, dan tellen je krachttrainingen stil mee. Je planning verandert er niet door.
          </p>
          <PrimaryButton onClick={() => void updateSettings({ strengthModel: { ...settings.strengthModel, enabled: true } })}>Aanzetten</PrimaryButton>
          <SecondaryButton onClick={() => navigate(forgeSettings.to, { state: forgeSettings.state })}>Naar de instellingen</SecondaryButton>
        </Card>
      )}

      {model && model.views.length === 0 && (
        <Card className="flex flex-col gap-3">
          <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>Nog geen krachttrainingen</p>
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
            Na je eerste krachttraining staan hier je oefeningen, je vooruitgang en het voorstel voor de volgende keer. Elke set heeft {emptyForgeNeed(forgeWords)} nodig.
          </p>
        </Card>
      )}

      {model && model.views.length === 0 && <SettingsPageLink page="forge" label="Instellingen van Forge" />}

      {model && model.views.length > 0 && (
        <>
          {showOneRm && shown.some((v) => !isRepsBased(v)) && (
            <div className="w-full max-w-[260px]">
              <Segmented<OneRmView>
                tall
                label="Wat Forge laat zien"
                value={mode}
                onChange={(next) => void chooseView(next)}
                options={[
                  { value: 'one_rm', label: '1RM' },
                  { value: 'work_weight', label: 'Werkgewicht' },
                ]}
              />
            </div>
          )}

          <ForgeFilters query={query} onQuery={setQuery} trainings={trainings} training={training} onTraining={setTrainingChoice} />

          <Card className="flex flex-col py-2">
            <div className="flex items-center justify-between gap-2 pt-1">
              <p role="status" className="font-sans text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
                {filtering ? `${shown.length} van ${model.views.length} ${plural(model.views.length, 'oefening', 'oefeningen')}` : `${model.views.length} ${plural(model.views.length, 'oefening', 'oefeningen')}`}
              </p>
              <InfoButton onClick={() => setListInfo((v) => !v)} label={listInfo ? 'Uitleg over de getallen sluiten' : 'Uitleg over de getallen'} />
            </div>
            {listInfo && (
              <p className="pb-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
                Telt stil mee. Getallen zijn rekengetallen om je eigen trainingen te vergelijken, geen maximum dat je moet halen. Het getal rechts is de stand na je laatste training. De kleine regel eronder is het verschil met {weeks[0]} weken geleden. Open je een oefening, dan staat het verschil met nu onder elk getal. Een moment telt alleen als je toen binnen een even lange periode getraind hebt; anders staat er Niet gedaan.
              </p>
            )}
            {shown.length === 0 && (
              <div className="flex flex-col items-start gap-1 py-3">
                <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>Geen oefening gevonden.</p>
                <TextButton onClick={() => { setQuery(''); setTrainingChoice(null); }} icon="verder">Zoekopdracht wissen</TextButton>
              </div>
            )}
            {(query.trim() ? shown : split.recent).map((v) => (
              <ExerciseRow
                key={v.history.key}
                view={v}
                mode={mode}
                bodyKg={bodyKg}
                today={today}
                weeks={weeks}
                showExtras={choices.showExtras}
                showTrendLines={choices.showTrendLines}
                open={openKey === v.history.key}
                onToggle={() => setOpenKey(openKey === v.history.key ? null : v.history.key)}
                onHistory={() => setHistoryKey(v.history.key)}
              />
            ))}
            {!query.trim() && split.older.length > 0 && (
              <div className="flex flex-col border-t pt-1" style={{ borderColor: 'var(--color-card-border)' }}>
                <TextButton onClick={() => setShowOlder(!showOlder)} className="self-start" icon="omlaag" flipped={showOlder}>
                  {showOlder ? 'Eerder gedaan verbergen' : `Eerder gedaan (${split.older.length})`}
                </TextButton>
                {showOlder && split.older.map((v) => (
                  <ExerciseRow
                    key={v.history.key}
                    view={v}
                    mode={mode}
                    bodyKg={bodyKg}
                    today={today}
                    weeks={weeks}
                    showExtras={choices.showExtras}
                    showTrendLines={choices.showTrendLines}
                        open={openKey === v.history.key}
                    onToggle={() => setOpenKey(openKey === v.history.key ? null : v.history.key)}
                    onHistory={() => setHistoryKey(v.history.key)}
                  />
                ))}
              </div>
            )}
          </Card>

          <LeftTargetNotice logs={sessionLogs} />
          {choices.knowsYou && <ForgeKnowsYou logs={sessionLogs} today={today} bodyKg={bodyKg} estimateUpTo={choices.estimateUpTo} learnedFatigue={choices.fatigue === 'learned' ? { equalSets: choices.workSets === 'equal' } : undefined} leftCounts={choices.leftCounts} />}
          <TextButton onClick={() => navigate(forgeSettings.to, { state: forgeSettings.state })} className="self-start text-left" icon="verder">
            Instellingen van Forge: sportschool, opwarmen en meer
          </TextButton>
        </>
      )}

      {historyView && (
        <ExerciseHistorySheet view={historyView} mode={mode} bodyKg={bodyKg} today={today} others={otherRows} onClose={() => setHistoryKey(null)} />
      )}
    </div>
  );
}
