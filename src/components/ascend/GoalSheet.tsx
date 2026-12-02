import { effectiveGoalKind } from '../../engine/journeyAccess';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { goalKindName } from '../../engine/trekShelter';
import { getGR5MilestoneDetail, GR5_TRACK_DESCRIPTION } from '../../data/gr5Details';
import { changeLabel } from '../../engine/goalReadiness';
import { raceWeightSentence } from '../../engine/raceReadiness';
import { computeGoalProgress } from '../../engine/progression';
import { goalDetailsOf } from '../../engine/goalLabels';
import { raceTimeText } from '../../engine/raceTimeInput';
import { labelLine } from '../../engine/goalList';
import type { NextKeySession } from '../../engine/keySession';
import { formatDateNL } from '../../utils/dates';
import { AscentLadder } from '../AscentLadder';
import { Icon } from '../icons';
import { MilestoneDetailSheet } from '../MilestoneDetailSheet';
import { OnCourseCard } from '../OnCourseCard';
import { TextButton } from '../TextButton';
import { Eyebrow, Meter, Ring } from '../ui';
import { Sheet } from '../settings/Sheet';
import { NextStep } from './GoalCard';
import { isTrekGoal, whenText } from './goalText';
import { LabelPill } from './GoalLabel';
import { JourneyRows } from './JourneyRows';
import type { GoalView } from './useGoalViews';
import { RaceFactsBlock } from './GoalCard';
import { RaceDayRow, RaceDaySheet } from '../RaceDay';
import { usesMilestoneReadiness } from '../../engine/goalReadinessFor';
import { Gr5ReadinessSheet } from '../Gr5ReadinessSheet';
import { useRaceDay } from '../useRaceDay';

// Het blad van één doel: de meters achter het percentage, de volgende stap, de coach, bij een
// tocht de tochtmodule en de mijlpalen, en onderaan "Dit doel": label, plek in de lijst (Hoger en
// Lager, voor wie niet wil slepen), aanpassen en archiveren. De mijlpalenladder hoort alleen bij een
// tocht en staat hier.
export function GoalSheet({
  view, index, next, onLabel, onMenu, onClose,
}: {
  view: GoalView;
  index: number;
  next?: NextKeySession;
  onLabel: () => void;
  // De drie puntjes: aanpassen, label, plek in de lijst en archiveren.
  onMenu: () => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  // Eerst het blad sluiten, dan pas navigeren, zodat de terugknop geen halve laag overhoudt.
  const pending = useRef<string | null>(null);
  const { sessionLogs, goalMilestones, goalMilestoneProgress, clearMilestoneManually } = useAppData();
  const { item, readiness, timing } = view;
  const goal = item.goal;
  const kind = effectiveGoalKind(goal, item.isMain);
  const kindName = goalKindName(goal, item.isMain);
  const when = whenText(view);
  const [ladderOpen, setLadderOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  // Racedag: alleen bij een 10 km in de laatste week en de dag erna (engine/raceDay.ts).
  const raceDay = useRaceDay(goal.id);
  const [raceDayOpen, setRaceDayOpen] = useState(false);
  // Het doel met de mijlpalen (de GR5, een tocht): "Waar staat dit op?" opent per meter jouw beste naast wat het doel
  // vraagt. Stond op de kaart; sinds de hartkaart (besluit 2026-11-29-ascend-en-logboek-minimaal.md) hier.
  const [metersOpen, setMetersOpen] = useState(false);
  const milestones = useMemo(() => goalMilestones.filter((m) => m.goalId === goal.id), [goalMilestones, goal.id]);
  const progress = useMemo(
    () => (milestones.length > 0 ? computeGoalProgress(goal.id, goal.name, milestones, goalMilestoneProgress, sessionLogs) : null),
    [milestones, goal.id, goal.name, goalMilestoneProgress, sessionLogs],
  );
  const selectedMilestone = progress?.milestones.find((m) => m.definition.id === selected);
  const selectedDetail = selectedMilestone ? getGR5MilestoneDetail(selectedMilestone.definition.order) : undefined;
  const percent = readiness?.percent;
  const metersSheet = item.isMain && usesMilestoneReadiness(goal) && !!readiness && percent !== undefined && readiness.meters.length > 0;
  const change = readiness ? changeLabel(readiness.change) : undefined;
  const goalTime = goalDetailsOf(goal).targetMinutes;
  const line = [goal.targetDate ? formatDateNL(goal.targetDate) : undefined, when.text, goalTime ? `doeltijd ${raceTimeText(goalTime)}` : undefined].filter(Boolean).join(' · ');

  return (
    <>
      <Sheet eyebrow={kindName && kindName !== goal.name ? kindName : 'Doel'} title={goal.name || 'Naamloos doel'} line={line} action={(
        <button type="button" onClick={onMenu} aria-label="Meer voor dit doel" className="flex h-11 w-11 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="meer" size={24} />
        </button>
      )} onClose={() => {
        onClose();
        const to = pending.current;
        pending.current = null;
        if (to) navigate(to);
      }}>
        {(close) => (
          <div className="flex flex-col gap-4 pb-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Hoe belangrijk dit doel voor jou is</span>
              <LabelPill priority={item.priority} onClick={onLabel} strong={item.priority === 'top'} />
            </div>
            {/* De rij Sleuteltraining op de hartkaart opent dit blad: dan staat de training bovenaan. */}
            {index === 0 && next && <NextStep next={next} />}
            <div className="flex items-center gap-4 rounded-2xl border p-4" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}>
              <Ring value={percent === undefined ? 0 : percent / 100} label={percent === undefined ? 'Nog niet te meten' : `Klaar voor je doel: ${percent}%`} size={84} stroke={8}>
                <span className="font-sans text-2xl font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{percent === undefined ? '-' : percent}{percent !== undefined && <span className="text-xs font-medium">%</span>}</span>
              </Ring>
              <div className="min-w-0 flex-1">
                <Eyebrow>Klaar voor je doel</Eyebrow>
                {change && <p className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{change}</p>}
                <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>
                  {readiness?.race?.weighted
                    ? raceWeightSentence()
                    : readiness && percent !== undefined
                    ? `Het gemiddelde van ${readiness.meters.length === 1 ? 'deze meter' : `deze ${readiness.meters.length} meters`}. Elke meter stopt bij 100%, dus een zware rugzak redt een korte dag niet.`
                    : 'Nog niets te meten. Dat komt met trainingen die meetellen.'}
                </p>
              </div>
            </div>

            {raceDay && <RaceDayRow view={raceDay} onOpen={() => setRaceDayOpen(true)} />}
            {readiness?.race && <RaceFactsBlock race={readiness.race} withBasis />}
            {/* Wat van de hartkaart af ging: de zin achter de meters en wat het label doet. */}
            {readiness && percent !== undefined && !readiness.race?.nowLine && readiness.sentence && (
              <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{readiness.sentence}</p>
            )}
            {kind && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{labelLine(goal, item.priority)}</p>}
            {metersSheet && <div className="-my-2"><TextButton onClick={() => setMetersOpen(true)} data-sheet-from icon="verder">Waar staat dit op?</TextButton></div>}

            {readiness && readiness.meters.length > 0 && (
              <div className="st-list">
                {readiness.meters.map((m) => (
                  <div key={m.key} className="flex flex-col gap-1.5 border-b px-4 py-3 last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-base" style={{ color: 'var(--color-ink)' }}>{m.label}</span>
                      <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{m.text}</span>
                    </div>
                    <Meter value={m.share} label={m.label} />
                    {m.parts.length > 1 && <p className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{m.parts.map((p) => `${p.name} ${p.text}`).join(', ')}</p>}
                    <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{m.why}</p>
                  </div>
                ))}
              </div>
            )}
            {readiness?.weakestSentence && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{readiness.weakestSentence}</p>}
            {readiness?.missingSentence && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{readiness.missingSentence}</p>}
            {readiness?.derivedNote && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{readiness.derivedNote}</p>}

            {goal.targetDate && goal.status === 'active' && timing.state === 'ahead' && <OnCourseCard goalName={goal.name} goalDate={goal.targetDate} />}

            {kind && isTrekGoal(kind) && <JourneyRows onNavigate={(to) => { pending.current = to; close(); }} />}

            {progress && progress.milestones.length > 0 && (
              <section className="flex flex-col gap-2">
                <Eyebrow>Kampen</Eyebrow>
                {ladderOpen ? (
                  <>
                    <AscentLadder
                      progress={progress}
                      description={GR5_TRACK_DESCRIPTION}
                      onMarkCleared={(milestoneId) => clearMilestoneManually(goal.id, milestoneId)}
                      onSelectMilestone={setSelected}
                    />
                    <TextButton tone="dim" onClick={() => setLadderOpen(false)} icon="omlaag" flipped className="self-start">Inklappen</TextButton>
                  </>
                ) : (
                  <button type="button" onClick={() => setLadderOpen(true)} className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border px-4 text-left" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}>
                    <span className="min-w-0">
                      <span className="block text-base" style={{ color: 'var(--color-ink)' }}>{progress.currentMilestone ? progress.currentMilestone.definition.title : 'Alle kampen'}</span>
                      <span className="block text-sm" style={{ color: 'var(--color-ink-dim)' }}>Alle {progress.milestones.length} kampen bekijken</span>
                    </span>
                    <Icon name="omlaag" size={18} />
                  </button>
                )}
              </section>
            )}

            <TextButton tone="dim" onClick={close} className="self-center">Sluiten</TextButton>
          </div>
        )}
      </Sheet>
      {metersOpen && metersSheet && readiness && percent !== undefined && (
        <Gr5ReadinessSheet readiness={{ percent, meters: readiness.meters, weakest: readiness.weakest, sentence: readiness.sentence, weakestSentence: readiness.weakestSentence, change: readiness.change }} title="Klaar voor je doel" onClose={() => setMetersOpen(false)} />
      )}
      {raceDayOpen && raceDay && <RaceDaySheet view={raceDay} onClose={() => setRaceDayOpen(false)} />}
      {selectedMilestone && selectedDetail && (
        <MilestoneDetailSheet title={selectedMilestone.definition.title} detail={selectedDetail} onClose={() => setSelected(null)} />
      )}
    </>
  );
}
