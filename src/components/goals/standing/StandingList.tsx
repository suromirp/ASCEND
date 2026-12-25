import { legFactorsOf } from '../../../engine/body/legIndexLearning';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TextButton } from '../../core/TextButton';
import { StandingRow as Row, StandingRows } from './StandingParts';
import { WeightOverviewSheet } from './WeightOverviewSheet';
import { useRunTrendRows } from './useRunTrendRows';
import { usePaceCurve } from './usePaceCurve';
import { useStandingYourWeek } from './useStandingYourWeek';
import { useSleepPattern } from './useSleepPattern';
import { sleepPatternWarn, sleepRowValue } from '../../../engine/body/sleepPattern';
import { useInfluenceEffects } from '../../planning/influence/useInfluenceEffects';
import { useAppData } from '../../../state/AppDataContext';
import { loadBodyKg } from '../../../engine/body/weightTrend';
import { forgeEntryLine } from '../../../engine/forge/session/forgeEntry';
import { forgePoints } from '../../../engine/forge/session/forgeHistory';
import { exerciseHistories, exerciseViews, legsTiredAt } from '../../../engine/forge/program/strengthHistory';
import { compareMoments } from '../../../engine/forge/program/strengthSettings/strengthChoices';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { strengthModelKey } from '../../../engine/forge/program/strengthSettings/strengthModelKey';
import { weightsInUse } from '../../../engine/body/bodyWeight';
import { weightCardData, weightCardOn } from '../../../engine/body/weightCard';
import { hasAnythingToShow, recordedCounts } from '../../../engine/planning/influenceEffects';
import { hasStrength, influenceRowShown, influenceRowValue, runRowValue, standingListRows, type StandingListId, type StandingRowId } from '../../../engine/goals/standingPage';
import { todayISO } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { effectiveStrengthData } from '../../../engine/forge/exercises/exerciseCorrection';

// A row is only there when it leads somewhere. "Kracht" stays so that Forge can be found, with "Aanzetten" when
// strength is off; without any strength in the plan or the Logboek it is left out. "Kracht", "Lopen" and "Wat speelde er" follow the stored order; "Gewicht" is always last.

function useForgeEntry() {
  const { sessionLogs, templates, program, settings, injuryNotes } = useAppData();
  const today = todayISO();
  const bodyKg = loadBodyKg(settings);
  const strengthKey = strengthModelKey(settings.strengthModel);
  const legSafe = legFactorsOf(settings).safe;
  return useMemo(() => {
    const s = resolveStrengthSettings(JSON.parse(strengthKey) as typeof settings.strengthModel);
    if (!s.enabled) return forgeEntryLine({ enabled: false, series: [], proposals: 0, today, weeks: 8 });
    const strengthLogs = sessionLogs.filter((l) => (effectiveStrengthData(l)?.length ?? 0) > 0);
    const deps = { logs: sessionLogs, templates, program, bodyKg, sore: { injuries: injuryNotes, checkIns: settings.morningCheckIns ?? [] }, factor: legSafe };
    const histories = exerciseHistories(strengthLogs, templates, deps);
    const views = exerciseViews(histories, s, bodyKg, today, legsTiredAt(today, undefined, deps));
    const weeks = compareMoments(s.compareWeeks)[1];
    return forgeEntryLine({
      enabled: true,
      series: views.map((v) => forgePoints(v, s.showOneRm ? s.oneRmView : 'work_weight')),
      proposals: views.filter((v) => v.next && !v.weightMismatch).length,
      today,
      weeks,
    });
  }, [strengthKey, sessionLogs, templates, program, bodyKg, today, injuryNotes, settings.morningCheckIns, legSafe]);
}

export function StandingList({ order }: { order: StandingListId[] }) {
  const navigate = useNavigate();
  const { sessionLogs, plannedSessions, templates, settings, updateSettings } = useAppData();
  const [weightOpen, setWeightOpen] = useState(false);
  const today = todayISO();

  const week = useStandingYourWeek();
  const forge = useForgeEntry();
  const runValue = runRowValue(useRunTrendRows(), !!usePaceCurve());
  const sleep = useSleepPattern();
  const sleepValue = sleep ? sleepRowValue(sleep) : undefined;

  const { entries, effects } = useInfluenceEffects();
  const ownReasons = recordedCounts(entries).length;
  const influenceOn = influenceRowShown(settings.influenceOverview, ownReasons, hasAnythingToShow(effects));

  const weights = useMemo(
    () => weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect),
    [settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect],
  );
  const weight = useMemo(() => weightCardData(weights, settings.weightTrend, today), [weights, settings.weightTrend, today]);
  const weightOn = weightCardOn(settings.weightCard, weights) && !!weight;

  const rows = standingListRows({
    order,
    week: week?.minutesLine,
    forge: { off: forge.state === 'off', line: forge.line, none: forge.state !== 'off' && !hasStrength(sessionLogs, plannedSessions, templates, today) },
    run: runValue,
    influence: influenceOn ? influenceRowValue(ownReasons, effects.filter((e) => e.enough).length) : undefined,
    sleep: sleep && sleepValue ? { value: sleepValue, warn: sleepPatternWarn(sleep) } : undefined,
    weight: weightOn && weight ? `${formatNumberNL(weight.kg, 1)} kg${weight.isTrend ? ', trend' : ''}` : undefined,
  });
  const from = { state: { from: 'stand' } };
  const open: Record<StandingRowId, () => void> = {
    week: () => navigate('/ascend'),
    kracht: () => navigate('/forge'),
    lopen: () => navigate('/stand/lopen', from),
    invloed: () => navigate('/stand/invloed', from),
    slaap: () => navigate('/stand/slaap', from),
    gewicht: () => setWeightOpen(true),
  };

  return (
    <>
      {rows.length > 0 && <StandingRows label="Meer over je stand">
          {rows.map((r) => (r.off ? (
            <Row
              key={r.id}
              label={r.label}
              value={r.value}
              trailing={<TextButton onClick={() => void updateSettings({ strengthModel: { ...settings.strengthModel, enabled: true } })}>Aanzetten</TextButton>}
            />
          ) : (
            <Row key={r.id} label={r.label} value={r.value} onClick={open[r.id]} sheet={r.id === 'gewicht'} warn={r.warn} />
          )))}
      </StandingRows>}
      {weightOpen && <WeightOverviewSheet onClose={() => setWeightOpen(false)} />}
    </>
  );
}
