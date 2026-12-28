import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { useStartSteps } from './useStartSteps';
import { useHorizonChange } from '../../goals/useHorizonChange';
import { ChoiceList, Sheet, SheetButtons } from '../../settings/Sheet';
import { TextButton } from '../../core/TextButton';
import { GoalCaution } from '../../goals/ascend/GoalCaution';
import { GoalRunwayNote } from '../../goals/ascend/GoalRunwayNote';
import { goalRunway, longestFor } from '../../../engine/goals/goalRunway';
import { kindForShelter, SHELTER_ADVICE, SHELTER_OPTIONS, type TrekShelter } from '../../../engine/route/trekShelter';
import { buildFirstPlan, defaultAnswers, isDirectionKind, kindOfExistingGoals, GOAL_OPTIONS, RACE_OPTIONS, RUN_NOW_CHOICES, runNowOf, runNowPatch, SESSION_CAP_CHOICES, startsWalking, STRENGTH_EXPERIENCE_CHOICES, STRONGER_ADVICE, STRONGER_SESSIONS, TARGET_OPTIONS, startDateProblem, stepCounter, tapTooSoon, WEEKDAY_SHORT, type StartAnswers, type StartRace, type StartStep } from '../../../engine/planning/firstPlan';
import { adviceDays, maxDaysWithoutStrength, MAX_DAYS, MIN_DAYS, type StartGoalKind } from '../../../engine/week/weekShape';
import { shortcutAnswers, startsCalm, withBeginnerStart, type StartAnswer } from '../../../engine/planning/beginnerQuestion';
import { knownAtStart, startSettingsPatch } from '../../../engine/settings/startPlanSettings';
import { resolveFigure, type Figure } from '../../../engine/settings/figureSettings';
import { writeStartLevel } from '../../../storage/forge/strengthLevelWrite';
import { RUN_NOW_MINUTES, type RunNow } from '../../../engine/running/ownRunStart';
import type { StrengthLevel } from '../../../data/goalGrowth';
import { addDays, longDayNL, mondayOfWeek, todayISO, weekdayLongNL } from '../../../utils/dates';
import { haptics } from '../../../utils/haptics';
import { PROPOSAL_LINE } from '../../../data/proposalLine';
import { ladderText } from '../../../text/ladder';
import { startText } from '../../../text/start';

// One question per screen, with the advice as the default. The plan is made only at the end, by the ordinary
// planning run, and shown as a proposal with "Akkoord". "Liever niet" leaves the app empty.

const EXPLANATION = `Je doel of richting, je dagen en je keuze voor krachttraining bepalen je weken. ${PROPOSAL_LINE}`;

const DAY_LABELS = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'];

export function StartWizard({ answers, onAnswers, startAt, onStep, onStored, onClose }: { answers: StartAnswers; onAnswers: (next: StartAnswers) => void; startAt?: StartStep; onStep?: (step: StartStep) => void; onStored?: () => void; onClose: () => void }) {
  const { templates, planHorizonChange, trainingGoals, goalMilestones, sessionLogs, settings: stored, updateSettings } = useAppData();
  const hasGoal = trainingGoals.some((g) => g.status !== 'archived');
  const existing = useMemo(() => (hasGoal ? { kind: kindOfExistingGoals(trainingGoals, goalMilestones) } : undefined), [hasGoal, trainingGoals, goalMilestones]);
  const horizon = useHorizonChange();
  const today = todayISO();
  const { steps, step, index, shortcut, goalAsks, move, advance: advanceSteps, skipToBeginner } = useStartSteps(answers, hasGoal, today, startAt);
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
    // Fewer days tapped than you now want to train: that question says how many are missing.
    if (answers.allowedDays.length > 0 && answers.allowedDays.length < answers.daysPerWeek) return go(1);
    const next = shortcutAnswers({ ...answers, goal: existing?.kind ?? answers.goal });
    onAnswers(next);
    if (!skipToBeginner(next.beginner)) void makePlan(close, next);
  };
  const advice = adviceDays(existing?.kind ?? answers.goal);

  async function makePlan(close: () => void, withAnswers: StartAnswers = answers) {
    // Goals that were there already can come too soon for a start next week.
    const planAnswers = steps.includes('begin') ? withAnswers : { ...withAnswers, startOn: undefined };
    const first = buildFirstPlan(planAnswers, templates, today, undefined, existing, { figureSource: resolveFigure(stored).source, ...knownAtStart(stored, sessionLogs) });
    // For a goal that was already there `buildFirstPlan` leaves the start as it is.
    const setup = goalAsks && startsWalking(withAnswers) ? withBeginnerStart(first, { settings: stored, goals: trainingGoals, logs: sessionLogs, templates, today, milestones: goalMilestones }) : first;
    const level = setup.levelEntry;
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
      { eyebrow: 'Je eerste week', notesTitle: 'Wat je koos', ask: 'always', alwaysAsk: true, trainingsOnly: true, declined: 'Er is niets ingepland.', onStored: () => { if (level) saveStartLevel(level); onStored?.(); close(); }, onDeclined: close },
    );
  }

  // The level is written apart, after "Akkoord". The plan already stands then: when this fails, the app takes the
  // level from your trainings and you can choose it in the sheet "Je niveau".
  function saveStartLevel(entry: NonNullable<ReturnType<typeof buildFirstPlan>['levelEntry']>) {
    void writeStartLevel(entry).then(() => updateSettings({})).catch((err: unknown) => console.warn('Je niveau van de start kon niet worden bewaard:', err));
  }

  const last = index === steps.length - 1;
  const stronger = answers.goal === 'stronger';
  // Toward a race it counts what you run, and not only whether you train.
  const asksRunning = answers.goal === 'race';
  const title: Record<StartStep, string> = {
    goal: 'Wat wil je?',
    target: 'Een tocht of een wedstrijd?',
    shelter: 'Waar slaap je onderweg?',
    beginner: asksRunning ? ladderText.running.title : ladderText.ask.title,
    race: 'Welke afstand?',
    date: answers.goal === 'trek' ? 'Wanneer begint je tocht?' : 'Wanneer is je wedstrijd?',
    begin: startText.begin.title,
    days: 'Hoeveel dagen per week wil je trainen?',
    which: startText.which.title,
    time: 'Hoeveel tijd heb je per training?',
    strength: stronger ? 'Hoeveel keer kracht?' : 'Wil je ook krachttraining?',
    strengthExperience: 'Hoeveel ervaring heb je met krachttraining?',
    figure: 'Ben je een man of een vrouw?',
  };
  const line: Record<StartStep, string> = {
    goal: 'Kies wat het best past. Je kunt het later nog veranderen.',
    target: 'Met een datum reken ik terug vanaf die dag.',
    shelter: 'Je rugzak, de paklijst en de taken in de Reisplanner volgen je keuze.',
    beginner: asksRunning ? (shortcut ? ladderText.running.last : ladderText.running.line) : shortcut ? ladderText.lastQuestion : 'Dan begin je rustig: de eerste weken alleen makkelijk.',
    race: 'Je kiest er één. Een andere afstand kun je later bij je doelen zetten.',
    date: 'Met een datum bouwt je plan naar die dag toe. Zonder datum loopt het rustig door.',
    begin: startText.begin.line,
    days: advice.reason,
    which: startText.which.line,
    time: 'Een bovengrens. Past je doel er niet in, dan zeg ik dat eerlijk.',
    strength: stronger ? 'Kracht staat voorop. Tussen beendagen houd ik 48 uur rust.' : 'Bovenlichaam en benen, ingepland tussen je andere trainingen.',
    strengthExperience: 'Zo kies ik je eerste sets en je mijlpalen. Je kunt het later veranderen.',
    figure: 'Voor je figuur en voor de gewichten van je mijlpalen. Blijft op je toestel.',
  };

  const dateProblem = startDateProblem(answers, today);
  const goalKind = answers.goal === 'race' ? 'run_race' as const : kindForShelter(answers.shelter ?? SHELTER_ADVICE);
  // What you run comes later in the start. Here it only warns when the time is short for everybody, without saying what does fit; the proposal counts with your answer.
  const runningOpen = asksRunning && steps.includes('beginner');
  const runway = step !== 'date' || dateProblem ? undefined : goalRunway({
    kind: goalKind, details: answers.goal === 'race' ? { distanceKm: RACE_OPTIONS.find((o) => o.id === answers.race)?.km } : {}, date: answers.goalDate, today,
    longest: runningOpen ? { minutes: Math.max(RUN_NOW_MINUTES.long ?? 0, longestFor(goalKind, sessionLogs, today)?.minutes ?? 0) } : longestFor(goalKind, sessionLogs, today),
  });
  const needDays = Math.min(answers.daysPerWeek, MAX_DAYS);
  // No day chosen is no preference; from the first tap on it has to be enough of them.
  const names = answers.allowedDays.map((d) => weekdayLongNL(addDays(mondayOfWeek(today), d - 1)));
  const chosen = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${startText.which.and} ${names.at(-1)}`;
  const tooFewDays = answers.allowedDays.length > 0 && answers.allowedDays.length < needDays;
  const monday = addDays(mondayOfWeek(today), 7);
  const sunday = addDays(today, 1) === monday;

  return (
    <>
      {/* The next question can be lower than this one, so a second tap lands beside the sheet. */}
      <Sheet eyebrow={stepCounter(index)} title={title[step]} line={line[step]} onClose={onClose} canClose={() => !tooSoon()}>
        {(close) => (
          // Every tap in a question is ignored right after it appears, or a double tap on "Volgende" lands on
          // whatever stands there now.
          <div style={{ display: 'contents' }} onClickCapture={(e) => { if (tooSoon()) { e.preventDefault(); e.stopPropagation(); } }}>
            {step === 'goal' && (
              <>
                <ChoiceList<StartGoalKind>
                  label={title.goal}
                  options={GOAL_OPTIONS.map((o) => ({ value: o.id, label: o.label, note: o.note }))}
                  // A race belongs to the tile "Een tocht of wedstrijd".
                  value={!answers.tapped?.goal ? undefined : answers.goal === 'race' ? 'trek' : answers.goal}
                  onPick={(goal) => {
                    const keep = goal === 'trek' && answers.goal === 'race' ? 'race' : goal;
                    // The same answer again keeps what you chose after it.
                    pick({ ...(keep === answers.goal ? answers : { ...defaultAnswers(keep), race: answers.race, startOn: answers.startOn, goalDate: isDirectionKind(keep) ? undefined : answers.goalDate }), tapped: { ...answers.tapped, goal: true } });
                  }}
                />
              </>
            )}

            {step === 'target' && (
              <>
                <ChoiceList<'trek' | 'race'>
                  label={title.target}
                  options={TARGET_OPTIONS.map((o) => ({ value: o.id, label: o.label, note: o.note }))}
                  value={!answers.tapped?.target ? undefined : answers.goal === 'race' ? 'race' : 'trek'}
                  onPick={(goal) => pick({ ...(goal === answers.goal ? answers : { ...defaultAnswers(goal), race: answers.race, startOn: answers.startOn, goalDate: answers.goalDate }), tapped: { ...answers.tapped, target: true } })}
                />
                <SheetButtons>
                  <button type="button" className="st-btn" onClick={() => go(-1)}>Terug</button>
                </SheetButtons>
              </>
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
                <SheetButtons>
                  <button type="button" className="st-btn" onClick={() => go(-1)}>Terug</button>
                  <button type="button" className="st-btn gold" onClick={() => go(1)}>Volgende</button>
                </SheetButtons>
              </>
            )}

            {step === 'race' && (
              <>
                <ChoiceList<StartRace>
                  label={title.race}
                  options={RACE_OPTIONS.map((o) => ({ value: o.id, label: o.label }))}
                  value={answers.tapped?.race ? answers.race : undefined}
                  onPick={(race) => pick({ ...answers, race, tapped: { ...answers.tapped, race: true } })}
                />
                {index > 0 && (
                  <SheetButtons>
                    <button type="button" className="st-btn" onClick={() => go(-1)}>Terug</button>
                  </SheetButtons>
                )}
              </>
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
                <GoalRunwayNote runway={runway} open={answers.goal === 'trek' ? 'days' : runningOpen ? 'running' : undefined} className="mt-3 empty:mt-0" />
                <SheetButtons>
                  {index > 0 && <button type="button" className="st-btn" onClick={() => go(-1)}>Terug</button>}
                  <button type="button" className="st-btn gold" disabled={!answers.goalDate || !!dateProblem} onClick={() => go(1)}>Volgende</button>
                </SheetButtons>
                <div className="mt-1 flex justify-center">
                  <TextButton tone="dim" onClick={() => pick({ ...answers, goalDate: undefined })}>Nog geen datum</TextButton>
                </div>
              </>
            )}

            {step === 'begin' && (
              <>
                <ChoiceList<'now' | 'next'>
                  label={title.begin}
                  options={[
                    { value: 'now', label: sunday ? startText.begin.nowSunday : startText.begin.now, note: sunday ? startText.begin.nowSundayNote : startText.begin.nowNote },
                    { value: 'next', label: sunday ? startText.begin.nextSunday : startText.begin.next, note: startText.begin.nextNote(longDayNL(monday)) },
                  ]}
                  value={!answers.tapped?.begin ? undefined : answers.startOn === monday ? 'next' : 'now'}
                  onPick={(v) => pick({ ...answers, startOn: v === 'next' ? monday : undefined, tapped: { ...answers.tapped, begin: true } })}
                />
                {index > 0 && (
                  <SheetButtons>
                    <button type="button" className="st-btn" onClick={() => go(-1)}>Terug</button>
                  </SheetButtons>
                )}
              </>
            )}

            {step === 'days' && (
              <>
                <ChoiceList<number>
                  label={title.days}
                  options={Array.from({ length: MAX_DAYS - MIN_DAYS + 1 }, (_, i) => MIN_DAYS + i).map((n) => ({ value: n, label: `${n} dagen` }))}
                  value={answers.daysPerWeek}
                  advice={advice.days}
                  onPick={(daysPerWeek) => set({ daysPerWeek })}
                />
                <SheetButtons>
                  {index > 0 && <button type="button" className="st-btn" onClick={() => go(-1)}>Terug</button>}
                  <button type="button" className="st-btn gold" onClick={() => go(1)}>Volgende</button>
                </SheetButtons>
                <div className="mt-1 flex justify-center">
                  <TextButton tone="dim" disabled={horizon.busy} onClick={() => skipRest(close)}>
                    {horizon.busy ? 'Even rekenen…' : 'De rest overslaan, het advies gebruiken'}
                  </TextButton>
                </div>
              </>
            )}

            {step === 'which' && (
              <>
                <div role="group" aria-label="Dagen waarop je kunt trainen" className="grid grid-cols-7 gap-0.5">
                  {DAY_LABELS.map((name, i) => {
                    const day = i + 1;
                    const on = answers.allowedDays.includes(day);
                    return (
                      <button
                        key={name}
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        aria-label={name}
                        onClick={() => {
                          haptics.tap();
                          set({ allowedDays: on ? answers.allowedDays.filter((d) => d !== day) : [...answers.allowedDays, day].sort((a, b) => a - b), tapped: { ...answers.tapped, days: true } });
                        }}
                        className="flex min-h-[48px] min-w-[44px] items-center justify-center rounded-xl border text-sm font-medium"
                        style={{
                          borderColor: on ? 'var(--color-action)' : 'var(--color-control-border)',
                          background: on ? 'var(--color-action-muted)' : 'transparent',
                          color: on ? 'var(--color-ink)' : 'var(--color-ink-dim)',
                        }}
                      >
                        {WEEKDAY_SHORT[i]}
                      </button>
                    );
                  })}
                </div>
                <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, minHeight: '3em' }} role="status">
                  {answers.allowedDays.length === 0 ? startText.which.none
                    : tooFewDays ? startText.which.few(needDays - answers.allowedDays.length)
                    : answers.allowedDays.length > answers.daysPerWeek ? startText.which.more(answers.allowedDays.length, answers.daysPerWeek)
                    : startText.which.exact(chosen)}
                </p>
                <SheetButtons>
                  {index > 0 && <button type="button" className="st-btn" onClick={() => go(-1)}>Terug</button>}
                  <button type="button" className="st-btn gold" disabled={tooFewDays} onClick={() => go(1)}>Volgende</button>
                </SheetButtons>
              </>
            )}

            {step === 'time' && (
              <>
                <ChoiceList<number>
                  label={title.time}
                  options={SESSION_CAP_CHOICES.map((c) => ({ value: c.minutes, label: c.label, ...(c.note ? { note: c.note } : {}) }))}
                  value={answers.sessionCap ?? 0}
                  advice={0}
                  onPick={(sessionCap) => pick({ ...answers, sessionCap })}
                />
                {index > 0 && (
                  <SheetButtons>
                    <button type="button" className="st-btn" onClick={() => go(-1)}>Terug</button>
                  </SheetButtons>
                )}
              </>
            )}

            {step === 'strength' && (
              <>
                {stronger ? (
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
                )}
                {last && horizon.note && <p className="st-hint warn" role="status" style={{ marginLeft: 0, marginRight: 0 }}>{horizon.note}</p>}
                <SheetButtons>
                  {index > 0 && <button type="button" className="st-btn" disabled={horizon.busy} onClick={() => go(-1)}>Terug</button>}
                  {last && (
                    <button type="button" className="st-btn gold" disabled={horizon.busy} onClick={() => { if (!tooSoon()) void makePlan(close); }}>
                      {horizon.busy ? 'Even rekenen…' : 'Bekijk je plan'}
                    </button>
                  )}
                </SheetButtons>
              </>
            )}

            {step === 'strengthExperience' && (
              <>
                <ChoiceList<StrengthLevel>
                  label={title.strengthExperience}
                  options={STRENGTH_EXPERIENCE_CHOICES.map((c) => ({ value: c.level, label: c.label, note: c.note }))}
                  value={answers.strengthExperience}
                  onPick={(strengthExperience) => pick({ ...answers, strengthExperience })}
                />
                {last && horizon.note && <p className="st-hint warn" role="status" style={{ marginLeft: 0, marginRight: 0 }}>{horizon.note}</p>}
                <SheetButtons>
                  <button type="button" className="st-btn" disabled={horizon.busy} onClick={() => go(-1)}>Terug</button>
                  {last && (
                    <button type="button" className="st-btn gold" disabled={horizon.busy} onClick={() => { if (!tooSoon()) void makePlan(close); }}>
                      {horizon.busy ? 'Even rekenen…' : 'Bekijk je plan'}
                    </button>
                  )}
                </SheetButtons>
                <div className="mt-1 flex justify-center">
                  <TextButton tone="dim" disabled={horizon.busy} onClick={() => { const next = { ...answers, strengthExperience: undefined }; onAnswers(next); if (last) void makePlan(close, next); else go(1); }}>Niet nu</TextButton>
                </div>
              </>
            )}

            {step === 'figure' && (
              <>
                <ChoiceList<Figure>
                  label={title.figure}
                  options={[{ value: 'man', label: 'Man' }, { value: 'vrouw', label: 'Vrouw' }]}
                  value={answers.figure}
                  onPick={(figure) => pick({ ...answers, figure })}
                />
                {last && horizon.note && <p className="st-hint warn" role="status" style={{ marginLeft: 0, marginRight: 0 }}>{horizon.note}</p>}
                <SheetButtons>
                  <button type="button" className="st-btn" disabled={horizon.busy} onClick={() => go(-1)}>Terug</button>
                  {last && (
                    <button type="button" className="st-btn gold" disabled={horizon.busy} onClick={() => { if (!tooSoon()) void makePlan(close); }}>
                      {horizon.busy ? 'Even rekenen…' : 'Bekijk je plan'}
                    </button>
                  )}
                </SheetButtons>
                <div className="mt-1 flex justify-center">
                  <TextButton tone="dim" disabled={horizon.busy} onClick={() => { const next = { ...answers, figure: undefined }; onAnswers(next); if (last) void makePlan(close, next); else go(1); }}>Niet nu</TextButton>
                </div>
              </>
            )}

            {step === 'beginner' && (
              <>
                {asksRunning ? (
                <ChoiceList<'new' | RunNow>
                  label={title.beginner}
                  options={RUN_NOW_CHOICES.map((c) => ({ value: c, ...ladderText.running.choices[c] }))}
                  value={runNowOf(answers)}
                  onPick={(c) => set(runNowPatch(c))}
                />
                ) : (
                <ChoiceList<StartAnswer>
                  label={title.beginner}
                  options={[
                    // A goal gets the calm start, a direction without a goal gets the beginner start; the notes
                    // differ for that reason.
                    { value: 'regular' as const, label: ladderText.ask.regular, note: isDirectionKind(answers.goal) ? 'Meteen het gewone ritme van je richting' : 'Meteen het gewone ritme van je plan' },
                    ...(['fresh', 'back'] as const).map((value) => ({ value, label: ladderText.ask[value], note: isDirectionKind(answers.goal) ? 'De eerste weken alleen makkelijk, en hoogstens vier dagen per week' : ladderText.startNote })),
                  ]}
                  value={answers.beginner === undefined ? undefined : answers.regular ?? (answers.beginner ? 'fresh' : 'regular')}
                  onPick={(v) => set({ beginner: startsCalm(v), regular: v })}
                />
                )}
                {horizon.note && <p className="st-hint warn" role="status" style={{ marginLeft: 0, marginRight: 0 }}>{horizon.note}</p>}
                <SheetButtons>
                  <button type="button" className="st-btn" disabled={horizon.busy} onClick={() => go(-1)}>Terug</button>
                  <button type="button" className="st-btn gold" disabled={horizon.busy || answers.beginner === undefined} onClick={() => { if (!tooSoon()) void makePlan(close); }}>
                    {horizon.busy ? 'Even rekenen…' : 'Bekijk je plan'}
                  </button>
                </SheetButtons>
              </>
            )}
          </div>
        )}
      </Sheet>
      {horizon.sheet}
    </>
  );
}
