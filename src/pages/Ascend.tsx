import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppData } from '../state/AppDataContext';
import type { GoalDetails, GoalPriority, TrainingGoal } from '../models/goals';
import { Icon } from '../components/core/icons';
import { Card, Chip, Eyebrow, PrimaryButton } from '../components/core/ui';
import { SkyBand } from '../components/core/SkyBand';
import { TextButton } from '../components/core/TextButton';
import { ImpactSheet } from '../components/planning/ImpactSheet';
import { TrekGoalsCard } from '../components/goals/TrekGoals';
import { strengthBlockRowLine } from '../engine/forge/program/strengthTraining';
import { StrengthBlockSheet } from '../components/forge/program/StrengthBlockSheet';
import { useStrengthBlock } from '../components/forge/program/useStrengthBlock';
import { Sheet } from '../components/settings/Sheet';
import { WalkPlanSheet } from '../components/route/WalkPlanSheet';
import { useHorizonChange } from '../components/goals/useHorizonChange';
import { APPLIED_NOTE } from '../components/goals/horizonOutcome';
import { SeasonStripCard } from '../components/goals/ascend/SeasonStrip';
import { GoalList } from '../components/goals/ascend/GoalList';
import { GoalLabelSheet } from '../components/goals/ascend/GoalLabelSheet';
import { GoalSheet } from '../components/goals/ascend/GoalSheet';
import { GoalFormSheet } from '../components/goals/ascend/GoalFormSheet';
import { RunGoalScreen } from '../components/goals/run/RunGoalScreen';
import { StrongerGoalScreen } from '../components/goals/stronger/StrongerGoalScreen';
import { TrekGoalScreen } from '../components/goals/trek/TrekGoalScreen';
import { YourWeekCard, YourWeekSheet, DirectionSheet } from '../components/goals/ascend/YourWeek';
import { useDirectionChange } from '../components/goals/ascend/useDirectionChange';
import { GoalMenuSheet } from '../components/goals/ascend/GoalMenuSheet';
import { EarlierGoalsSheet, type EarlierClosing } from '../components/goals/ascend/EarlierGoalsSheet';
import { useGoalClosing } from '../components/goals/ascend/useGoalClosing';
import { closingLogOffer, closingRecoveryLine, closingResultLine } from '../engine/goals/goalClosing';
import { closingRecoveries } from '../engine/goals/goalClosingState';
import { useGoalViews } from '../components/goals/ascend/useGoalViews';
import { goalsText } from '../text/goals';
import { ladderText } from '../text/ladder';
import { listedGoals, moveGoal, moveOutcome, seasonStrip, stepAvailability, type MoveResult } from '../engine/goals/goalList';
import { needsFirstPlan } from '../engine/planning/freshStart';
import { countOptions, plannedRestFor, startBudgetsFor, yourWeek } from '../engine/week/yourWeek';
import { waveReviewCard } from '../engine/planning/waveReviewCard';
import { WaveReviewCard } from '../components/goals/ascend/WaveReview';
import { hasOwnScreen, tileOfGoal, type AddTileId, type ScreenTileId } from '../engine/goals/goalDraft';
import { useGoalInputs } from '../components/goals/ascend/useGoalInputs';
import { SkillGoalCard } from '../components/goals/ascend/SkillGoalCard';
import { SkillGoalSheet } from '../components/goals/ascend/SkillGoalSheet';
import { CalisthenicsChoiceSheet } from '../components/goals/ascend/CalisthenicsChoiceSheet';
import { GeneralStrengthCard } from '../components/goals/ascend/GeneralStrengthCard';
import { useSkillGoals } from '../components/goals/ascend/useSkillGoals';
import { useLadderAddProposal } from '../components/goals/ascend/useLadderAddProposal';
import { buildGeneralGoal, liveGeneralGoal, liveSkillGoals, planStartSteps, takenSkillSteps } from '../engine/goals/skillGoal';
import { TimeoutError } from '../utils/withTimeout';
import { skillLadderById } from '../data/skillLadders';
import { generalReadinessFor, skillReadinessFor } from '../engine/goals/goalReadinessFor';
import { steeringGoals } from '../engine/goals/wishGoal';
import type { SkillGoal } from '../models/skillGoals';
import { makeId } from '../utils/id';
import { todayISO } from '../utils/dates';
import { PROPOSAL_LINE } from '../data/proposalLine';

// Ascend is the place of your goals: your season on the sky with a flag per goal, below it the goals in your
// order, the first as a hero card and the others as rows. Everything that changes the substance of your planning
// (a label, a new goal, an order that shifts a clash) goes through a proposal with Akkoord. The only filled mint
// button is the one of the empty state or of a proposal. Decision: 2026-10-26-ascend-tab-as-goals.md.

// A sheet closes first (200 ms) before the proposal opens, so the back button does not mix two layers.
const AFTER_SHEET_MS = 280;
const later = (fn: () => void) => { window.setTimeout(fn, AFTER_SHEET_MS); };
// A line at the bottom stays a few seconds, like the notice bar, and goes at the next action.
const NOTE_MS = 8000;
const RESTORED_NOTE = 'Teruggehaald, zonder datum. Geef het een datum om ernaartoe te trainen.';
const MAIN_STAYS_NOTE = 'Dat kon niet: je hoofddoel blijft bij de Top-doelen.';

const skillLadderName = (id: string) => skillLadderById(id)?.name ?? id;

const START_CHIPS: { label: string; tile: AddTileId; details?: GoalDetails }[] = [
  { label: 'Trektocht', tile: 'trek' },
  { label: 'Bergtocht', tile: 'day_hike' },
  { label: '10 km', tile: 'run_race', details: { variant: '10k' } },
  { label: 'Sterker worden', tile: 'stronger' },
  { label: 'Fit blijven', tile: 'fit' },
];

function AscentTabPlusButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Doel toevoegen" className="flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-on-light)' }}>
      <Icon name="plus" size={24} />
    </button>
  );
}

export function AscendPage() {
  const { trainingGoals, goalMilestones, unarchiveGoal, planGoalChange, planGoalPriority, planHorizonChange, setGoalOrder, program, plannedSessions, settings, sessionLogs, templates, strengthProgramStrategies, strengthExternal } = useAppData();
  // The strength row says the fact line of the strength block, and with strength off that it is off.
  const block = useStrengthBlock();
  const strengthLine = strengthBlockRowLine(settings, strengthProgramStrategies, strengthExternal, block.factLine);
  const navigate = useNavigate();
  const horizon = useHorizonChange();
  const direction = useDirectionChange();
  const today = todayISO();
  const ladder = useMemo(() => new Set(goalMilestones.map((m) => m.goalId)), [goalMilestones]);
  const listed = useMemo(() => listedGoals(trainingGoals, ladder, today, { withOpenClosing: true }), [trainingGoals, ladder, today]);
  const earlier = useMemo(() => listedGoals(trainingGoals, ladder, today, { earlier: true, withOpenClosing: true }).map((l) => l.goal), [trainingGoals, ladder, today]);
  const { views, next } = useGoalViews(listed);
  const strip = useMemo(() => seasonStrip(listed, today), [listed, today]);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [labelId, setLabelId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [extra, setExtra] = useState<'treks' | 'strength' | null>(null);
  const [walkOpen, setWalkOpen] = useState(false);
  const [adding, setAdding] = useState<{ tile?: AddTileId; details?: GoalDetails } | null>(null);
  const [earlierOpen, setEarlierOpen] = useState(false);
  const [weekSheet, setWeekSheet] = useState<'week' | 'direction' | null>(null);
  const [editing, setEditing] = useState<TrainingGoal | null>(null);
  // A race and a trek have a screen of their own; `chosen` when it came from the choice of the kind, so back goes there again.
  const [live, setLive] = useState<{ tile: ScreenTileId; goal?: TrainingGoal; details?: GoalDetails; chosen?: boolean } | null>(null);
  const [archiving, setArchiving] = useState<TrainingGoal | null>(null);
  const [orderNote, setOrderNote] = useState<{ before: { id: string; order: number | undefined }[] } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const openEdit = (g: TrainingGoal) => {
    // The main goal from before the kinds is a trek without one.
    const tile = tileOfGoal(g) ?? (listed.find((l) => l.goal.id === g.id)?.isMain ? 'trek' : undefined);
    if (hasOwnScreen(tile)) setLive({ tile, goal: g });
    else setEditing(g);
  };
  // Closing a goal: the button on the card, changing the result and taking the time from your log.
  const closing = useGoalClosing({ onNewGoal: () => setAdding({}), onMoveDate: (g) => later(() => openEdit(g)) });
  // From Vandaag: after Akkoord with a new goal, or "Verzet? Wijzig de datum.".
  const location = useLocation();
  const asked = location.state as { newGoal?: boolean; editGoalId?: string } | null;
  useEffect(() => {
    if (!asked?.newGoal && !asked?.editGoalId) return;
    if (asked.newGoal) setAdding({});
    const g = asked.editGoalId ? trainingGoals.find((x) => x.id === asked.editGoalId) : undefined;
    if (g) openEdit(g);
    navigate('.', { replace: true, state: null });
    // Only on a new request from Vandaag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);
  const closings = useMemo(() => new Map<string, EarlierClosing>(earlier.flatMap((g) => {
    const result = closingResultLine(g);
    return result ? [[g.id, { result, recovery: closingRecoveryLine(g, today), fromLog: !!closingLogOffer(g, sessionLogs, plannedSessions, templates) }] as const] : [];
  })), [earlier, today, sessionLogs, plannedSessions, templates]);
  // During recovery after closing: one line with the end date, no ring and no percentage.
  const recoveryLine = useMemo(() => trainingGoals.map((g) => closingRecoveryLine(g, today)).find(Boolean), [trainingGoals, today]);
  // Skills are not a TrainingGoal and plan nothing.
  const skillsOn = settings.showSkillGoals !== false;
  const skills = useSkillGoals(sessionLogs, today, skillsOn);
  const skillViews = useMemo(
    () => (skillsOn ? liveSkillGoals(skills.store).flatMap((g) => { const r = skillReadinessFor(g, sessionLogs, today, skills.store.progress); return r ? [{ goal: g, readiness: r }] : []; }) : []),
    [skillsOn, skills.store, sessionLogs, today],
  );
  // General bodyweight strength: one goal, five ladders.
  const generalGoal = skillsOn ? liveGeneralGoal(skills.store) : undefined;
  const ladderStarts = useMemo(() => planStartSteps(templates, settings.strengthModel, today), [templates, settings.strengthModel, today]);
  const generalView = useMemo(
    () => (generalGoal ? generalReadinessFor(generalGoal, sessionLogs, today, ladderStarts) : undefined),
    [generalGoal, sessionLogs, today, ladderStarts],
  );
  // A ladder that is in none of your trainings: one proposal with Akkoord.
  const ladderAdd = useLadderAddProposal(generalView ? generalGoal?.general?.ladderIds : undefined, today);
  const [calisthenicsChoosing, setCalisthenicsChoosing] = useState(false);
  const [generalProposal, setGeneralProposal] = useState<SkillGoal | null>(null);
  const [skillChoosing, setSkillChoosing] = useState(false);
  const [skillProposal, setSkillProposal] = useState<SkillGoal | null>(null);
  const [skillRemoving, setSkillRemoving] = useState<SkillGoal | null>(null);
  const [skillBusy, setSkillBusy] = useState(false);
  const skillWrite = (write: () => Promise<void>, done: string, close: () => void) => {
    setSkillBusy(true);
    write()
      .then(() => setFlash(done))
      // After a time-out the put may still finish; the hook rereads storage afterwards.
      .catch((err) => setFlash(err instanceof TimeoutError ? 'Dat lukte niet op tijd.' : 'Dat lukte niet. Er is niets veranderd.'))
      .finally(() => { setSkillBusy(false); close(); });
  };
  // Only the bar or the line: after an applied proposal the bar at the bottom shows the change, so the line above
  // stays away.
  const horizonNote = [horizon.note, direction.note, closing.note].find((n) => n && n !== APPLIED_NOTE) ?? null;
  const clearNotes = () => { horizon.clearNote(); direction.clearNote(); closing.clearNote(); setOrderNote(null); setFlash(null); };
  const shownNote = horizonNote ?? flash ?? (orderNote ? 'Volgorde opgeslagen.' : null);
  useEffect(() => {
    if (!shownNote) return;
    const t = window.setTimeout(clearNotes, NOTE_MS);
    return () => window.clearTimeout(t);
    // clearNotes changes every render; only a new line restarts the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownNote]);

  const detail = views.find((v) => v.item.goal.id === detailId);
  const labelView = views.find((v) => v.item.goal.id === labelId);
  const menuView = views.find((v) => v.item.goal.id === menuId);
  const emptyInstall = needsFirstPlan({ programs: program ? 1 : 0, plannedSessions: plannedSessions.length });

  const startAdd = (tile?: AddTileId, details?: GoalDetails) => {
    clearNotes();
    // A new install plans nothing before you say what you want: the questions are on Vandaag.
    if (emptyInstall && listed.length === 0) { navigate('/'); return; }
    if (hasOwnScreen(tile)) setLive({ tile, details });
    else setAdding({ tile, details });
  };

  const { asksBeginner, ownDay, newGoalInput, changedGoalInput } = useGoalInputs(today);
  const LiveScreen = live?.tile === 'trek' ? TrekGoalScreen : live?.tile === 'stronger' ? StrongerGoalScreen : RunGoalScreen;

  // Another label is always a proposal with Akkoord, even when planning does not change.
  const proposeLabel = (goalId: string, priority: GoalPriority, orderIds?: string[]) =>
    horizon.propose(() => planGoalPriority(goalId, priority, orderIds), { eyebrow: 'Label van je doel', ask: 'always', alwaysAsk: true, declined: goalsText.change.keep });

  // The result of dragging or "Hoger"/"Lager". Another label, or an order that shifts a clash between goals, is a
  // proposal; otherwise only the order is saved.
  const handleMove = (id: string, result: MoveResult) => {
    clearNotes();
    const outcome = moveOutcome(trainingGoals, listed, result, ladder, today);
    if (outcome.kind === 'label') { void proposeLabel(id, result.priority, result.ids); return; }
    if (outcome.kind === 'nothing') return;
    if (outcome.kind === 'proposal') {
      const now = new Date().toISOString();
      void horizon.propose(
        () => planHorizonChange({
          title: 'Volgorde van je doelen',
          why: 'Je koos een andere volgorde.',
          explanation: `Hebben twee doelen hetzelfde label, dan wijkt het doel dat lager staat. Een andere volgorde verandert dus wat er bij een botsing gebeurt. ${PROPOSAL_LINE}`,
          trigger: 'goal_changed',
          goals: outcome.goals.map((g) => ({ ...g, updatedAt: now })),
        }),
        { eyebrow: 'Volgorde van je doelen', ask: 'always', declined: goalsText.change.keep },
      );
      return;
    }
    void setGoalOrder(outcome.patch).then((before) => setOrderNote({ before }));
  };

  const archive = (g: TrainingGoal) => {
    clearNotes();
    setArchiving(null);
    void horizon.propose(() => planGoalChange(g.id, { archive: true }), { eyebrow: 'Doel archiveren', ask: 'always', declined: goalsText.change.keep });
  };

  const emptyList = listed.length === 0;
  // A wish (goal without date) steers nothing: with only wishes, "Je week" sits next to the list.
  const noSteering = steeringGoals(listed.map((l) => l.goal), settings).length === 0;
  // A plan without a goal shows "Je week" and your direction instead of the empty card; a new install without a
  // plan keeps the empty card.
  const week = useMemo(
    () => (noSteering && !emptyInstall
      ? yourWeek({
          settings, goals: listed.map((l) => l.goal), milestones: ladder, logs: sessionLogs, templates, plannedSessions, today,
          recoveries: closingRecoveries(trainingGoals), program,
          plannedRest: plannedRestFor({ plannedSessions, templates, logs: sessionLogs, program, settings, today }),
          startBudgets: startBudgetsFor({ plannedSessions, templates, program, settings, today }),
        })
      : undefined),
    [noSteering, emptyInstall, settings, listed, trainingGoals, ladder, sessionLogs, templates, plannedSessions, today, program],
  );
  const plain = emptyList && !week;
  // The review after a wave, only without a goal and in the first ten days of a new wave.
  const review = useMemo(
    () => (week ? waveReviewCard({ settings, logs: sessionLogs, today, noGoal: true, countOptions: countOptions(settings, templates, plannedSessions) }) : undefined),
    [week, settings, sessionLogs, today, templates, plannedSessions],
  );
  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-10">
      <SkyBand actions={plain ? undefined : <AscentTabPlusButton onClick={() => startAdd()} />}>
        <div className="min-w-0">
          <Eyebrow>Ascend</Eyebrow>
          <h1 className="font-display text-[28px] leading-[34px]" style={{ color: 'var(--color-ink)' }}>Waar je naartoe werkt</h1>
        </div>
        {/* With one goal the strip repeats the hero card's date; it shows from two goals. */}
        {strip && listed.length >= 2 && settings.showSeasonStrip !== false && <SeasonStripCard strip={strip} />}
        {week && <YourWeekCard week={week} onOpen={() => setWeekSheet('week')} />}
        {plain && (
          <Card className="flex flex-col gap-3">
            {/* Only an empty install: the questions are on Vandaag, with a direction or a goal. */}
            <p className="text-base" style={{ color: 'var(--color-ink)' }}>Nog niets gepland. Kies een richting of een doel, dan zie je je eerste week.</p>
            <PrimaryButton onClick={() => startAdd()}>Nieuw beginnen</PrimaryButton>
          </Card>
        )}
      </SkyBand>

      {recoveryLine && <p className="text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{recoveryLine}</p>}

      {review && (
        <WaveReviewCard
          review={review}
          busy={direction.busy}
          onChoose={(choice) => {
            clearNotes();
            void direction.reviewChoice(review, choice).then(() => { if (choice === 'goal') startAdd(); });
          }}
        />
      )}

      {plain && (
        <section className="flex flex-col gap-3" aria-label="Of pak er eentje">
          <p className="text-base" style={{ color: 'var(--color-ink-dim)' }}>Of pak er eentje</p>
          <div className="st-chips">
            {START_CHIPS.map((c) => <Chip key={c.label} onClick={() => startAdd(c.tile, c.details)}>{c.label}</Chip>)}
          </div>
        </section>
      )}

      {!emptyList && (
        <GoalList
          views={views}
          next={next}
          onDetails={(id) => { clearNotes(); setDetailId(id); }}
          onLabel={(id) => { clearNotes(); setLabelId(id); }}
          onMove={handleMove}
          onBlocked={() => setFlash(MAIN_STAYS_NOTE)}
          onClosing={(id) => { clearNotes(); closing.open(id); }}
        />
      )}

      {generalGoal && generalView && (
        <GeneralStrengthCard
          name={generalGoal.name}
          readiness={generalView}
          onRemove={() => { clearNotes(); setSkillRemoving(generalGoal); }}
          proposal={ladderAdd.proposal && ladderAdd.text ? { text: ladderAdd.text, state: ladderAdd.state, onAccept: () => void ladderAdd.accept(), onDecline: ladderAdd.decline, onUndo: () => void ladderAdd.undo() } : undefined}
        />
      )}

      {skillViews.map(({ goal, readiness }) => (
        <SkillGoalCard key={goal.id} name={goal.name || readiness.targetName} readiness={readiness} onRemove={() => { clearNotes(); setSkillRemoving(goal); }} />
      ))}

      {shownNote && (
        <p className="flex items-center justify-between gap-3 text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }} role="status">
          {shownNote}
          {!horizonNote && !flash && orderNote && <TextButton onClick={() => { void setGoalOrder(orderNote.before); setOrderNote(null); }}>Ongedaan maken</TextButton>}
        </p>
      )}

      <Card className="flex flex-col p-0! overflow-hidden">
        {/* One word per row; the explanation is at the top of the sheet it opens. Without a goal "Richting" is the first
           row. "Kracht" says the fact of your strength block. "Wandeling plannen" is a route without training, last and
           not mint. */}
        {([...(week ? [['direction', 'Richting', week.chosen ? week.label : 'Nog niet gekozen'] as const] : []), ['treks', 'Tochten', undefined] as const, ...(strengthLine ? [['strength', 'Kracht', strengthLine] as const] : []), ...(settings.routeProposal !== false ? [['walk', 'Wandeling plannen', undefined] as const] : [])]).map(([id, title, line]) => (
          <button key={id} type="button" onClick={() => (id === 'walk' ? setWalkOpen(true) : id === 'direction' ? setWeekSheet('direction') : setExtra(id))} data-sheet-from className="flex min-h-[56px] items-center justify-between gap-3 border-b px-4 py-2 text-left last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
            {id === 'direction' ? (
              <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                <span className="text-base" style={{ color: 'var(--color-ink)' }}>{title}</span>
                <span className="truncate text-sm" style={{ color: 'var(--color-ink-dim)' }}>{line}</span>
              </span>
            ) : (
              <span className="min-w-0">
                <span className="block text-base" style={{ color: 'var(--color-ink)' }}>{title}</span>
                {line && <span className="block text-sm" style={{ color: id === 'strength' && block.overSince ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{line}</span>}
              </span>
            )}
            <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
          </button>
        ))}
      </Card>

      {(earlier.length > 0 || !plain) && (
        <Card className="p-0! overflow-hidden">
          <button type="button" onClick={() => setEarlierOpen(true)} className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 text-left">
            <span className="text-base" style={{ color: 'var(--color-ink)' }}>
              Eerdere doelen
              {earlier.length > 0 && <span className="tabular-nums" style={{ color: 'var(--color-ink-dim)' }}> · {earlier.length} {earlier.length === 1 ? 'doel' : 'doelen'}</span>}
            </span>
            <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
          </button>
        </Card>
      )}

      {week && weekSheet === 'week' && <YourWeekSheet week={week} onClose={() => setWeekSheet(null)} />}
      {week && weekSheet === 'direction' && (
        <DirectionSheet
          current={week.chosen ? week.directionId : undefined}
          line={week.chosen ? week.line : week.adviceLine}
          hasPlan={!!program}
          onChoose={(id) => { clearNotes(); void direction.choose(id); }}
          onGoal={() => startAdd()}
          onClose={() => setWeekSheet(null)}
        />
      )}
      {direction.sheet}
      {closing.sheet}

      {detail && (
        <GoalSheet
          view={detail}
          index={views.indexOf(detail)}
          next={next}
          onLabel={() => setLabelId(detail.item.goal.id)}
          onMenu={() => setMenuId(detail.item.goal.id)}
          onClose={() => setDetailId(null)}
        />
      )}

      {menuView && (
        <GoalMenuSheet
          name={menuView.item.goal.name}
          index={views.indexOf(menuView)}
          count={views.length}
          up={stepAvailability(listed, menuView.item.goal.id, 'up')}
          down={stepAvailability(listed, menuView.item.goal.id, 'down')}
          onEdit={() => openEdit(menuView.item.goal)}
          onLabel={() => setLabelId(menuView.item.goal.id)}
          onStep={(dir) => {
            const result = moveGoal(listed, menuView.item.goal.id, dir);
            handleMove(menuView.item.goal.id, result);
            // A step that changes nothing says so instead of staying silent.
            if (!result.changed) {
              const can = stepAvailability(listed, menuView.item.goal.id, dir);
              setFlash(can.can ? 'De volgorde is niet veranderd.' : can.reason);
            }
          }}
          onArchive={() => setArchiving(menuView.item.goal)}
          onClose={() => setMenuId(null)}
        />
      )}

      {labelView && (
        <GoalLabelSheet
          goal={labelView.item.goal}
          priority={labelView.item.priority}
          isMain={labelView.item.isMain}
          onChoose={(priority, close) => { close(); later(() => void proposeLabel(labelView.item.goal.id, priority)); }}
          onClose={() => setLabelId(null)}
        />
      )}

      {adding && (
        <GoalFormSheet
          existing={trainingGoals}
          mainGoalId={listed.find((l) => l.isMain)?.goal.id}
          initialTile={adding.tile}
          initialDetails={adding.details}
          onSkill={skillsOn ? (close) => { close(); later(() => setCalisthenicsChoosing(true)); } : undefined}
          onScreen={(tile, close) => { close(); later(() => setLive({ tile, chosen: true })); }}
          logs={sessionLogs}
          ownDay={ownDay}
          asksBeginner={asksBeginner()}
          onSubmit={(draft, close, beginner) => {
            close();
            const input = newGoalInput(draft, beginner);
            later(() => void horizon.propose(
              () => planHorizonChange(input),
              { eyebrow: 'Doel toevoegen · stap 3 van 3', ask: 'always', alwaysAsk: true, notesTitle: input.notes && ladderText.setting.title, declined: goalsText.change.notAdded },
            ));
          }}
          onClose={() => setAdding(null)}
        />
      )}

      {live && (
        <LiveScreen
          goal={live.goal}
          initialDetails={live.details}
          mainGoalId={listed.find((l) => l.isMain)?.goal.id}
          asksBeginner={asksBeginner(live.goal)}
          inputFor={(next, beginner) => (live.goal ? changedGoalInput(live.goal, next, beginner) : newGoalInput(next, beginner))}
          onBack={live.chosen ? () => { setLive(null); setAdding({}); } : undefined}
          onDone={(note) => setFlash(note === APPLIED_NOTE ? null : note)}
          declined={live.goal ? goalsText.change.keep : goalsText.change.notAdded}
          onClose={() => setLive(null)}
        />
      )}

      {calisthenicsChoosing && (
        <CalisthenicsChoiceSheet
          generalTaken={!!liveGeneralGoal(skills.store)}
          onSubmit={(choice, close) => {
            close();
            later(() => {
              if (choice === 'skill') setSkillChoosing(true);
              else setGeneralProposal(buildGeneralGoal({ id: makeId('skill'), now: new Date().toISOString(), today, logs: sessionLogs }));
            });
          }}
          onClose={() => setCalisthenicsChoosing(false)}
        />
      )}

      {generalProposal && (
        <ImpactSheet
          eyebrow="Doel toevoegen · stap 3 van 3"
          title={`${generalProposal.name}?`}
          lines={['Ascend volgt vijf ladders: push-up, optrekken, dip, squat op één been en L-sit.', 'Je planning blijft zoals ze is.']}
          why="Dit doel heeft geen datum en wordt nooit je hoofddoel. Staat je stap van een ladder in een krachttraining, dan stelt Forge een zwaardere of lichtere stap voor (Stap voorstellen in Forge). Altijd met Akkoord."
          primaryLabel="Akkoord"
          secondaryLabel="Liever niet"
          onPrimary={() => { const g = generalProposal; skillWrite(() => skills.add(g), `${g.name} staat op Ascend.`, () => setGeneralProposal(null)); }}
          onSecondary={() => { setGeneralProposal(null); setFlash('Niets toegevoegd.'); }}
          onClose={() => setGeneralProposal(null)}
          busy={skillBusy}
        />
      )}

      {skillChoosing && (
        <SkillGoalSheet
          logs={sessionLogs}
          today={today}
          taken={takenSkillSteps(skills.store)}
          starts={ladderStarts}
          onSubmit={(goal, close) => { close(); later(() => setSkillProposal(goal)); }}
          onClose={() => setSkillChoosing(false)}
        />
      )}

      {skillProposal && (
        <ImpactSheet
          eyebrow="Doel toevoegen · stap 4 van 4"
          title={`${skillProposal.name} als vaardigheid?`}
          lines={[`Ladder ${skillLadderName(skillProposal.ladderId)}, doelstap ${skillProposal.targetStep}: ${skillProposal.name}.`, 'Je planning blijft zoals ze is.']}
          why="Een vaardigheid heeft geen datum en wordt nooit je hoofddoel. Ascend toont de ladder en wat je al haalde."
          primaryLabel="Akkoord"
          secondaryLabel="Liever niet"
          onPrimary={() => { const g = skillProposal; skillWrite(() => skills.add(g), `${g.name} staat op Ascend.`, () => setSkillProposal(null)); }}
          onSecondary={() => { setSkillProposal(null); setFlash('Niets toegevoegd.'); }}
          onClose={() => setSkillProposal(null)}
          busy={skillBusy}
        />
      )}

      {skillRemoving && (
        <ImpactSheet
          eyebrow={skillRemoving.general ? 'Doel weghalen' : 'Vaardigheid weghalen'}
          title={`${skillRemoving.name} weghalen?`}
          lines={[]}
          why={skillRemoving.general ? 'De kaart verdwijnt van Ascend. Je trainingen blijven bewaard.' : 'De kaart verdwijnt van Ascend. Je trainingen en de stappen die je haalde blijven bewaard.'}
          primaryLabel="Weghalen"
          secondaryLabel="Annuleren"
          onPrimary={() => { const g = skillRemoving; skillWrite(() => skills.remove(g.id), `${g.name} is weggehaald.`, () => setSkillRemoving(null)); }}
          onSecondary={() => setSkillRemoving(null)}
          onClose={() => setSkillRemoving(null)}
          busy={skillBusy}
        />
      )}

      {earlierOpen && (
        <EarlierGoalsSheet
          goals={earlier}
          note={flash ?? closing.note}
          onUnarchive={(id) => { clearNotes(); void unarchiveGoal(id).then(() => setFlash(RESTORED_NOTE)); }}
          onArchive={(g) => { setEarlierOpen(false); later(() => setArchiving(g)); }}
          closings={closings}
          onChangeResult={(id) => { setEarlierOpen(false); later(() => closing.open(id, 'result')); }}
          onTakeFromLog={(id) => { void closing.takeFromLog(id); }}
          onClose={() => setEarlierOpen(false)}
        />
      )}

      {editing && (
        <GoalFormSheet
          existing={trainingGoals}
          goal={editing}
          onScreen={(tile, close) => { close(); later(() => setLive({ tile, goal: editing })); }}
          logs={sessionLogs}
          ownDay={ownDay}
          asksBeginner={asksBeginner(editing)}
          onSubmit={(next, close, beginner) => {
            close();
            const input = changedGoalInput(editing, next, beginner);
            later(() => void horizon.propose(
              () => planHorizonChange(input),
              { eyebrow: 'Doel aanpassen', ask: 'always', alwaysAsk: true, notesTitle: input.notes && ladderText.setting.title, declined: goalsText.change.keep },
            ));
          }}
          onClose={() => setEditing(null)}
        />
      )}

      {extra === 'treks' && (
        <Sheet eyebrow="Ascend" title="Tochten" line="Een tocht erbij? Er komen vrije dagen omheen." onClose={() => setExtra(null)}>
          <TrekGoalsCard />
        </Sheet>
      )}
      {extra === 'strength' && <StrengthBlockSheet onClose={() => setExtra(null)} />}

      {walkOpen && <WalkPlanSheet onClose={() => setWalkOpen(false)} />}

      {archiving && (
        <ImpactSheet
          eyebrow="Doel archiveren"
          title={`${archiving.name} archiveren?`}
          lines={[]}
          why="Het doel telt dan niet meer mee in je planning. Raakt dat je trainingen, dan komt er eerst een voorstel. Terughalen kan, maar zonder datum."
          primaryLabel="Archiveren"
          secondaryLabel="Annuleren"
          onPrimary={() => archive(archiving)}
          onSecondary={() => setArchiving(null)}
          onClose={() => setArchiving(null)}
          busy={horizon.busy}
        />
      )}
      {horizon.sheet}
    </div>
  );
}
