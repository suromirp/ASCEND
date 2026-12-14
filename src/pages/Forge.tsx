// ASCEND: Forge. Your strength training: progress per exercise and what ASCEND
// would propose next time. ASCEND counts along quietly with your own trainings
// (engine/strengthModel.ts, the rules KR-1
// to KR-8 of docs/onderzoek/Kracht loggen en progressie.md). Nothing here
// changes the plan or a log, and nothing is a maximum you must reach.
//
// The page is a short list: one row per exercise with the number of now and the
// difference with the first comparison moment. A tap opens the row with now, the
// two moments (4 and 8 weeks as the advice) and the best ever side by side, what
// else changed (reps at the same weight, top weight, volume) and the proposal for
// next time; from there the full history opens in a sheet. Above the list are a
// search field and a chip per training (the real templates). The search term and
// the filter survive a visit to another page (usePageState). All the arithmetic
// is in engine/forgeHistory.ts and engine/forgeText.ts
// (docs/beslissingen/2026-10-24-forge-vergelijken-en-zoeken.md).
//
// One choice for all rows, stored with the Forge settings (StrengthSettings.oneRmView):
// the estimated 1RM or the weight you can handle at your rep range. With
// "Geschatte 1RM tonen" off there is only the second and no switch.

import { legFactorsOf } from '../engine/legIndexLearning';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, InfoButton, PageHeader, PrimaryButton, SecondaryButton, Segmented } from '../components/ui';
import { SettingsPageLink } from '../components/settings/SettingsLink';
import { jumpRoute } from '../components/settings/jump';
import { ExerciseRow } from '../components/forge/ExerciseRow';
import { MuscleWeekEntry } from '../components/forge/MuscleWeekEntry';
import { MilestonesEntry } from '../components/forge/MilestonesEntry';
import { ForgeBlockRows } from '../components/forge/BlockEndProposal';
import { ForgeKnowsYou } from '../components/forge/ForgeKnowsYou';
import { LeftTargetNotice } from '../components/forge/LeftTargetNotice';
import { ExerciseHistorySheet } from '../components/forge/ExerciseHistorySheet';
import { ForgeFilters } from '../components/forge/ForgeFilters';
import { exerciseHistories, exerciseViews, legsTiredAt } from '../engine/strengthHistory';
import { loadBodyKg } from '../engine/weightTrend';
import { isRepsBased, splitByRecency, trainingFilters, visibleViews } from '../engine/forgeHistory';
import { compareMoments, resolveStrengthSettings, strengthModelKey, type OneRmView } from '../engine/strengthSettings';
import { useAppData } from '../state/AppDataContext';
import { todayISO } from '../utils/dates';
import { useForgeWords } from '../components/useForgeWords';
import { emptyForgeNeed } from '../engine/forgeWords';
import { usePageState } from '../components/usePageState';
import { TextButton } from '../components/TextButton';
import { effectiveStrengthData } from '../engine/exerciseCorrection';
import { otherDevices } from '../engine/otherDevice';

export function ForgePage() {
  const forgeWords = useForgeWords();
  const navigate = useNavigate();
  const forgeSettings = jumpRoute('forge', { jumpTo: 'forge' });
  const { sessionLogs, templates, program, settings, updateSettings, injuryNotes } = useAppData();
  const today = todayISO();
  const bodyKg = loadBodyKg(settings);
  // "Deze oefening in Forge" in het logboek geeft de naam mee als zoekterm; anders begint het zoeken leeg.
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
  // A stored filter for a training that is no longer there counts as "Alles".
  const training = trainingChoice !== null && trainings.includes(trainingChoice) ? trainingChoice : null;
  const shown = useMemo(() => (model ? visibleViews(model.views, { query, training, sort: choices.listSort }) : []), [model, query, training, choices.listSort]);
  // Wat je de laatste weken (tot het verste vergelijkingsmoment) nog deed staat bovenaan;
  // oefeningen uit een oud schema staan weggeklapt onder Eerder gedaan. Een zoekterm
  // zoekt in alles.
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

      {/* Alleen met Kracht meerekenen aan (het rekenmodel staat er). */}
      {model && <MuscleWeekEntry place="forge" />}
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
          <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
            Telt stil mee. Getallen zijn rekengetallen om je eigen trainingen te vergelijken, geen maximum dat je moet halen. Het verschil staat tegenover {weeks[0]} en {weeks[1]} weken geleden.
          </p>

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
                {filtering ? `${shown.length} van ${model.views.length} oefeningen` : `${model.views.length} oefeningen`}
              </p>
              <InfoButton onClick={() => setListInfo((v) => !v)} label={listInfo ? 'Uitleg over de getallen sluiten' : 'Uitleg over de getallen'} />
            </div>
            {listInfo && (
              <p className="pb-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
                Het getal rechts is de stand na je laatste training. De kleine regel eronder is het verschil met {weeks[0]} weken geleden. Open je een oefening, dan staat het verschil met nu onder elk getal. Een moment telt alleen als je toen binnen een even lange periode getraind hebt; anders staat er Niet gedaan.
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
