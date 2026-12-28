import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { useStartSteps } from './useStartSteps';
import { useHorizonChange } from '../../goals/useHorizonChange';
import { ChoiceList, Sheet, SheetButtons } from '../../settings/Sheet';
import { GoalCaution } from '../../goals/ascend/GoalCaution';
import { GoalRunwayNote } from '../../goals/ascend/GoalRunwayNote';
import { goalRunway, longestFor } from '../../../engine/goals/goalRunway';
import { kindForShelter, SHELTER_ADVICE, SHELTER_OPTIONS, type TrekShelter } from '../../../engine/route/trekShelter';
import { buildFirstPlan, defaultAnswers, isDirectionKind, kindOfExistingGoals, RACE_OPTIONS, SESSION_CAP_CHOICES, START_GOALS, startsWalking, STRENGTH_EXPERIENCE_CHOICES, STRONGER_ADVICE, STRONGER_SESSIONS, startDateProblem, stepCounter, tapTooSoon, type StartAnswers, type StartRace, type StartStep } from '../../../engine/planning/firstPlan';
import { answerWeek, checkWeekStart } from '../../../engine/body/bodyCheck';
import { startComplaint, withTrekDay } from '../../../engine/planning/startNow';
import { adviceDays, maxDaysWithoutStrength, MIN_DAYS, type StartGoalKind } from '../../../engine/week/weekShape';
import { shortcutAnswers, startsCalm, withBeginnerStart, type StartAnswer } from '../../../engine/planning/beginnerQuestion';
import { knownAtStart, startSettingsPatch } from '../../../engine/settings/startPlanSettings';
import { writeStartLevel } from '../../../storage/forge/strengthLevelWrite';
import { RUN_NOW_MINUTES } from '../../../engine/running/ownRunStart';
import type { StrengthLevel } from '../../../data/goalGrowth';
import { addDays, longDayNL, mondayOfWeek, todayISO } from '../../../utils/dates';
import { haptics } from '../../../utils/haptics';
import { PROPOSAL_LINE } from '../../../data/proposalLine';
import { ladderText } from '../../../text/ladder';
import { startText } from '../../../text/start';
import { DaysQuestion, HikeQuestion, PainQuestion, RaceTimeQuestion, RunQuestion, Skip, TrekDayQuestion } from './startQuestions';

// One question per screen, with the advice as the default. The plan is made only at the end, by the ordinary
// planning run, and shown as a proposal with "Akkoord". "Liever niet" leaves the app empty.

const EXPLANATION = `Je doel of richting, je dagen en je keuze voor krachttraining bepalen je weken. ${PROPOSAL_LINE}`;

export function StartWizard({ answers, onAnswers, startAt, onStep, onStored, onClose }: { answers: StartAnswers; onAnswers: (next: StartAnswers) => void; startAt?: StartStep; onStep?: (step: StartStep) => void; onStored?: () => void; onClose: () => void }) {
  const { templates, planHorizonChange, trainingGoals, goalMilestones, sessionLogs, settings: stored, updateSettings, injuryNotes, addInjury } = useAppData();
  const hasGoal = trainingGoals.some((g) => g.status !== 'archived');
  const existing = useMemo(() => (hasGoal ? { kind: kindOfExistingGoals(trainingGoals, goalMilestones) } : undefined), [hasGoal, trainingGoals, goalMilestones]);
  const horizon = useHorizonChange();
  const today = todayISO();
  const { steps, step, index, goalAsks, move, advance: advanceSteps, skipToOwn } = useStartSteps(answers, hasGoal, today, startAt);
  useEffect(() => onStep?.(step), [step, onStep]);
  const set = (patch: Partial<StartAnswers>) => onAnswers({ ...answers, ...patch });
  // A double tap may not answer or skip a question: the second tap lands on the new one.
  const shownAt = useRef(0);
  useLayoutEffect(() => {
    shownAt.current = performance.now();
  }, [step]);
  const tooSoon = () => tapTooSoon(shownAt.current, performance.now());
  const go = (delta: number) => {
    if (tooSoon()) return;
    move(delta);
  };
  // One choice answers the question, so the tap goes on. Not from the last question: making the plan is a tap of
  // its own.
  const pick = (next: StartAnswers) => {
    // While the plan is being made the answers stand: the proposal is about these.
    if (horizon.busy) return;
    haptics.tap();
    onAnswers(next);
    advanceSteps(next);
  };
  const skipRest = (close: () => void) => {
    const next = shortcutAnswers({ ...answers, goal: existing?.kind ?? answers.goal });
    onAnswers(next);
    if (!skipToOwn(next)) void makePlan(close, next);
  };
  const advice = adviceDays(existing?.kind ?? answers.goal);

  async function makePlan(close: () => void, withAnswers: StartAnswers = answers) {
    // Goals that were there already can come too soon for a start next week.
    const planAnswers = steps.includes('begin') ? withAnswers : { ...withAnswers, startOn: undefined };
    const first = buildFirstPlan(planAnswers, templates, today, undefined, existing, knownAtStart(stored, sessionLogs));
    // For a goal that was already there `buildFirstPlan` leaves the start as it is.
    const setup = goalAsks && startsWalking(withAnswers) ? withBeginnerStart(first, { settings: stored, goals: trainingGoals, logs: sessionLogs, templates, today, milestones: goalMilestones }) : first;
    const level = setup.levelEntry;
    const complaint = startComplaint(planAnswers.pain, today);
    await horizon.propose(
      () => planHorizonChange({
        title: setup.title,
        why: 'Volgt je antwoorden.',
        explanation: EXPLANATION,
        trigger: 'goal_created',
        notes: setup.lines,
        program: setup.program,
        goals: setup.goals,
        settings: startSettingsPatch(setup),
        firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
      }),
      { eyebrow: 'Je eerste week', notesTitle: 'Wat je koos', ask: 'always', alwaysAsk: true, trainingsOnly: true, declined: 'Er is niets ingepland.', onStored: () => { if (level) saveStartLevel(level); if (complaint) saveComplaint(complaint); onStored?.(); close(); }, onDeclined: close },
    );
  }

  // The level is written apart, after "Akkoord". The plan already stands then: when this fails, the app takes the
  // level from your trainings and you can choose it in the sheet "Je niveau".
  function saveStartLevel(entry: NonNullable<ReturnType<typeof buildFirstPlan>['levelEntry']>) {
    void writeStartLevel(entry).then(() => updateSettings({})).catch((err: unknown) => console.warn('Je niveau van de start kon niet worden bewaard:', err));
  }

  // The complaint is written apart too. Without it the plan is as good, and you can still give it on Lichaam.
  function saveComplaint(complaint: NonNullable<ReturnType<typeof startComplaint>>) {
    if (injuryNotes.some((n) => !n.resolvedDate && n.bodyPart === complaint.bodyPart && n.severity === complaint.severity)) return;
    // As every report does, it answers how your body feels for this week, so Vandaag does not ask it again at once.
    const weeklyHealthChecks = answerWeek(stored.weeklyHealthChecks, checkWeekStart(today), { kind: 'melding', soreness: false, area: complaint.bodyPart, severity: complaint.severity });
    void addInjury(complaint).then(() => updateSettings({ weeklyHealthChecks })).catch((err: unknown) => console.warn('Je klacht van de start kon niet worden bewaard:', err));
  }

  const last = index === steps.length - 1;
  const leaveOut = (patch: Partial<StartAnswers>, close: () => void) => {
    const next = { ...answers, ...patch };
    onAnswers(next);
    if (last) void makePlan(close, next);
    else go(1);
  };
  const stronger = answers.goal === 'stronger';
  // Toward a race it counts what you run, and not only whether you train.
  const asksRunning = answers.goal === 'race';
  const title: Record<StartStep, string> = {
    goal: startText.goal.title,
    shelter: 'Waar slaap je onderweg?',
    trekDay: startText.trekDay.title,
    beginner: asksRunning ? startText.run.title : ladderText.ask.title,
    race: 'Welke afstand?',
    date: answers.goal === 'trek' ? 'Wanneer begint je tocht?' : 'Wanneer is je wedstrijd?',
    begin: startText.begin.title,
    days: startText.days.title,
    time: 'Hoeveel tijd heb je per training?',
    strength: stronger ? 'Hoeveel keer kracht?' : 'Wil je ook krachttraining?',
    strengthPlace: startText.place.title,
    strengthExperience: 'Hoeveel ervaring heb je met krachttraining?',
    hikeNow: startText.hike.title,
    raceTime: startText.time.title,
    pain: startText.pain.title,
  };
  const line: Record<StartStep, string> = {
    goal: startText.goal.line,
    shelter: 'Je rugzak, de paklijst en de taken in de Reisplanner volgen je keuze.',
    trekDay: startText.trekDay.line,
    beginner: asksRunning ? startText.run.line : ladderText.calmDepends,
    race: 'Je kiest er één. Een andere afstand kun je later bij je doelen zetten.',
    date: 'Met een datum bouwt je plan naar die dag toe. Zonder datum loopt het rustig door.',
    begin: startText.begin.line,
    days: startText.days.line,
    time: 'Een training duurt nooit langer dan je kiest. Past je doel daar niet in, dan lees je dat bij je plan.',
    strength: stronger ? 'Kracht staat voorop. Tussen twee beendagen zit minstens 48 uur rust.' : 'Bovenlichaam en benen, ingepland tussen je andere trainingen.',
    strengthPlace: startText.place.lead,
    strengthExperience: 'Je eerste gewichten en je mijlpalen passen daarbij. Je kunt het later veranderen.',
    hikeNow: startText.hike.line,
    raceTime: startText.time.line,
    pain: startText.pain.line,
  };

  const dateProblem = startDateProblem(answers, today);
  const trekDetails = answers.trekDay ? withTrekDay({ id: 'start', name: '', requirements: [], createdAt: '', updatedAt: '', status: 'paused' }, answers, answers.shelter).details : {};
  const goalKind = answers.goal === 'race' ? 'run_race' as const : kindForShelter(answers.shelter ?? SHELTER_ADVICE);
  // What you run comes later in the start. Here it only warns when the time is short for everybody, without saying what does fit; the proposal counts with your answer.
  const runningOpen = asksRunning && steps.includes('beginner');
  const runway = step !== 'date' || dateProblem ? undefined : goalRunway({
    kind: goalKind, details: answers.goal === 'race' ? { distanceKm: RACE_OPTIONS.find((o) => o.id === answers.race)?.km } : trekDetails, date: answers.goalDate, today,
    longest: runningOpen ? { minutes: Math.max(RUN_NOW_MINUTES.long ?? 0, longestFor(goalKind, sessionLogs, today)?.minutes ?? 0) } : longestFor(goalKind, sessionLogs, today),
  });
  const monday = addDays(mondayOfWeek(today), 7);
  const sunday = addDays(today, 1) === monday;
  const [timeProblems, setTimeProblems] = useState<{ recent?: string; goal?: string }>({});
  const noteTimeProblem = useCallback((field: 'recent' | 'goal', problem: string | undefined) => setTimeProblems((now) => (now[field] === problem ? now : { ...now, [field]: problem })), []);
  const timeProblem = !!timeProblems.recent || !!timeProblems.goal;
  const questions = { answers, set, today };
  // What still has to be answered before you can go on. The other questions have an answer to begin with.
  const open = step === 'days' ? answers.allowedDays.length < MIN_DAYS && !(answers.allowedDays.length === 0 && answers.tapped?.days)
    : step === 'date' ? !answers.goalDate || !!dateProblem
    : step === 'trekDay' ? !answers.trekDay
    : step === 'beginner' ? answers.beginner === undefined
    : step === 'hikeNow' ? !answers.hikeNow
    : step === 'raceTime' ? timeProblem || (answers.recentKm !== undefined && !answers.recent)
    : step === 'pain' ? !answers.pain
    : false;
  // A question with one choice goes on at the tap, so it has no "Volgende".
  const tapsOn = (step === 'beginner' && !asksRunning) || ['goal', 'race', 'begin', 'time', 'strength', 'strengthPlace', 'strengthExperience'].includes(step);

  return (
    <>
      {/* The next question can be lower than this one, so a second tap lands beside the sheet. */}
      <Sheet eyebrow={stepCounter(index)} title={title[step]} line={line[step]} onClose={onClose} canClose={() => !tooSoon()}>
        {(close) => (
          // Every tap in a question is ignored right after it appears, or a double tap on "Volgende" lands on
          // whatever stands there now.
          <div style={{ display: 'contents' }} onClickCapture={(e) => { if (tooSoon()) { e.preventDefault(); e.stopPropagation(); } }}>
            {step === 'goal' && (
              <ChoiceList<StartGoalKind>
                label={title.goal}
                options={START_GOALS.map((value) => ({ value, ...startText.goal[value] }))}
                value={answers.tapped?.goal ? answers.goal : undefined}
                onPick={(goal) => pick({
                  // The same answer again keeps what you chose after it.
                  ...(goal === answers.goal ? answers : { ...defaultAnswers(goal), race: answers.race, startOn: answers.startOn, goalDate: isDirectionKind(goal) ? undefined : answers.goalDate, ...(answers.pain ? { pain: answers.pain } : {}) }),
                  tapped: { ...answers.tapped, goal: true, days: goal === answers.goal ? answers.tapped?.days : undefined },
                })}
              />
            )}

            {step === 'shelter' && (
              <>
                <ChoiceList<TrekShelter>
                  label={title.shelter}
                  options={SHELTER_OPTIONS.map((o) => ({ value: o.id, label: o.label, note: o.note }))}
                  value={answers.shelter ?? SHELTER_ADVICE}
                  advice={SHELTER_ADVICE}
                  onPick={(shelter) => set({ shelter })}
                />
                {/* This one keeps "Volgende": the caution below changes with the choice, and you need to read it. */}
                <GoalCaution kind={kindForShelter(answers.shelter ?? SHELTER_ADVICE)} className="mt-3" />
              </>
            )}

            {step === 'trekDay' && <TrekDayQuestion {...questions} />}

            {step === 'race' && (
              <ChoiceList<StartRace>
                label={title.race}
                options={RACE_OPTIONS.map((o) => ({ value: o.id, label: o.label }))}
                value={answers.tapped?.race ? answers.race : undefined}
                // A goal time belongs to its distance.
                onPick={(race) => pick({ ...answers, race, ...(race === answers.race ? {} : { goalMinutes: undefined }), tapped: { ...answers.tapped, race: true } })}
              />
            )}

            {step === 'date' && (
              <>
                <label className="flex flex-col gap-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
                  Datum
                  <input
                    type="date"
                    value={answers.goalDate ?? ''}
                    min={addDays(today, 1)}
                    onChange={(e) => set({ goalDate: e.target.value || undefined })}
                    className="min-h-[48px] w-full rounded-xl border px-3 text-base"
                    style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
                  />
                </label>
                {dateProblem && <p className="st-hint warn" role="alert" style={{ marginLeft: 0, marginRight: 0 }}>{dateProblem}</p>}
                <GoalRunwayNote runway={runway} open={runningOpen ? 'running' : undefined} className="mt-3 empty:mt-0" />
              </>
            )}

            {step === 'begin' && (
              <ChoiceList<'now' | 'next'>
                label={title.begin}
                options={[
                  { value: 'now', label: sunday ? startText.begin.nowSunday : startText.begin.now, note: sunday ? startText.begin.nowSundayNote : startText.begin.nowNote },
                  { value: 'next', label: sunday ? startText.begin.nextSunday : startText.begin.next, note: startText.begin.nextNote(longDayNL(monday)) },
                ]}
                value={!answers.tapped?.begin ? undefined : answers.startOn === monday ? 'next' : 'now'}
                onPick={(v) => pick({ ...answers, startOn: v === 'next' ? monday : undefined, tapped: { ...answers.tapped, begin: true } })}
              />
            )}

            {step === 'days' && <DaysQuestion {...questions} answers={{ ...answers, goal: existing?.kind ?? answers.goal }} existing={!!existing} />}

            {step === 'time' && (
              <ChoiceList<number>
                label={title.time}
                options={SESSION_CAP_CHOICES.map((c) => ({ value: c.minutes, label: c.label, ...(c.note ? { note: c.note } : {}) }))}
                value={answers.sessionCap ?? 0}
                advice={0}
                onPick={(sessionCap) => pick({ ...answers, sessionCap })}
              />
            )}

            {step === 'strength' && (stronger ? (
              <ChoiceList<number>
                label={title.strength}
                options={STRONGER_SESSIONS.map((n) => ({ value: n, label: `${n} keer per week` }))}
                value={answers.strengthSessions ?? STRONGER_ADVICE}
                advice={STRONGER_ADVICE}
                onPick={(n) => pick({ ...answers, strength: true, strengthSessions: n })}
              />
            ) : (
              <ChoiceList<'ja' | 'nee'>
                label={title.strength}
                options={[
                  { value: 'ja', label: 'Ja, met krachttraining' },
                  { value: 'nee', label: 'Nee, zonder', note: `Dan hoogstens ${maxDaysWithoutStrength()} dagen per week: lopen en wandelen.` },
                ]}
                value={answers.strength ? 'ja' : 'nee'}
                advice="ja"
                onPick={(v) => pick({ ...answers, strength: v === 'ja' })}
              />
            ))}

            {step === 'strengthPlace' && (
              <ChoiceList<'gym' | 'home'>
                label={title.strengthPlace}
                options={(['gym', 'home'] as const).map((value) => ({ value, ...startText.place[value] }))}
                value={answers.strengthPlace}
                onPick={(strengthPlace) => pick({ ...answers, strengthPlace, ...(strengthPlace === 'home' ? { strengthExperience: undefined } : {}) })}
              />
            )}

            {step === 'strengthExperience' && (
              <ChoiceList<StrengthLevel>
                label={title.strengthExperience}
                options={STRENGTH_EXPERIENCE_CHOICES.map((c) => ({ value: c.level, label: c.label, note: c.note }))}
                value={answers.strengthExperience}
                onPick={(strengthExperience) => pick({ ...answers, strengthExperience })}
              />
            )}

            {step === 'beginner' && (asksRunning ? <RunQuestion {...questions} /> : (
              <ChoiceList<StartAnswer>
                label={title.beginner}
                options={[
                  // A goal gets the calm start, a direction without a goal gets the beginner start; the notes
                  // differ for that reason.
                  { value: 'regular' as const, label: ladderText.ask.regular, note: isDirectionKind(answers.goal) ? 'Meteen het gewone ritme van je richting' : 'Meteen het gewone ritme van je plan' },
                  ...(['fresh', 'back'] as const).map((value) => ({ value, label: ladderText.ask[value], note: isDirectionKind(answers.goal) ? 'De eerste weken alleen makkelijk, en hoogstens vier dagen per week' : ladderText.startNote })),
                ]}
                value={answers.beginner === undefined ? undefined : answers.regular ?? (answers.beginner ? 'fresh' : 'regular')}
                onPick={(v) => pick({ ...answers, beginner: startsCalm(v), regular: v })}
              />
            ))}

            {step === 'hikeNow' && <HikeQuestion {...questions} />}
            {step === 'raceTime' && <RaceTimeQuestion {...questions} onProblem={noteTimeProblem} />}
            {step === 'pain' && <PainQuestion {...questions} />}

            {last && horizon.note && <p className="st-hint warn" role="status" style={{ marginLeft: 0, marginRight: 0 }}>{horizon.note}</p>}
            {(index > 0 || last || !tapsOn) && (
              <SheetButtons>
                {index > 0 && <button type="button" className="st-btn" disabled={horizon.busy} onClick={() => go(-1)}>Terug</button>}
                {last ? (
                  <button type="button" className="st-btn gold" disabled={horizon.busy || open} onClick={() => { if (!tooSoon()) void makePlan(close); }}>
                    {horizon.busy ? 'Even rekenen…' : 'Bekijk je plan'}
                  </button>
                ) : !tapsOn && <button type="button" className="st-btn gold" disabled={open} onClick={() => go(1)}>Volgende</button>}
              </SheetButtons>
            )}
            {step === 'date' && <Skip label={'Nog geen datum'} busy={horizon.busy} onClick={() => pick({ ...answers, goalDate: undefined })} />}
            {step === 'days' && <Skip label={startText.days.pick} busy={horizon.busy} onClick={() => pick({ ...answers, allowedDays: [], daysPerWeek: advice.days, tapped: { ...answers.tapped, days: true } })} />}
            {step === 'time' && <Skip label={'De rest overslaan, het advies gebruiken'} busy={horizon.busy} onClick={() => skipRest(close)} />}
            {step === 'strengthExperience' && <Skip label={'Niet nu'} busy={horizon.busy} onClick={() => leaveOut({ strengthExperience: undefined }, close)} />}
            {step === 'raceTime' && <Skip label={startText.time.skip} busy={horizon.busy} onClick={() => leaveOut({ recentKm: undefined, recent: undefined, goalMinutes: undefined }, close)} />}
            {step === 'pain' && <Skip label={startText.pain.skip} busy={horizon.busy} onClick={() => leaveOut({ pain: undefined }, close)} />}
          </div>
        )}
      </Sheet>
      {horizon.sheet}
    </>
  );
}
