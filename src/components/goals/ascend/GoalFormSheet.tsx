import { useMemo, useState } from 'react';
import type { GoalDetails, GoalKindId, GoalPriority, TrainingGoal } from '../../../models/goals';
import { GOAL_PRIORITIES } from '../../../models/goals';
import { PRIORITY_NAME } from '../../../engine/goals/goalLabels';
import { labelLine, weeksWord } from '../../../engine/goals/goalList';
import {
  ADD_TILES, applyGoalEdit, buildGoalDraft, defaultDetails, detailsFromGoal, draftProblems, hasOwnScreen, kindOfTile, limitText, MAX_GOAL_NAME, paceText, questionsFor, suggestPriority, tileOfGoal, type AddTileId, type ScreenTileId,
} from '../../../engine/goals/goalDraft';
import { daysBetween, todayISO, weekdayLongNL } from '../../../utils/dates';
import { makeId } from '../../../utils/id';
import { Pictogram } from '../../core/pictograms';
import { Chip, Eyebrow, PrimaryButton } from '../../core/ui';
import { NumberField } from '../../core/NumberField';
import { RaceTimeField } from './RaceTimeField';
import { TextButton } from '../../core/TextButton';
import { RACE_KM } from '../../../data/goalKinds';
import { Sheet } from '../../settings/Sheet';
import { LabelBars } from './GoalLabel';
import { StrengthTargetsField } from './StrengthTargetsField';
import { GoalCaution } from './GoalCaution';
import { GoalRunwayNote } from './GoalRunwayNote';
import { changedDetails } from '../../../engine/goals/runGoalView';
import { goalRunway, longestFor, noBuildUpText } from '../../../engine/goals/goalRunway';
import type { SessionLog } from '../../../models/training';
import { BODYWEIGHT_PICTOGRAM } from '../../history/sportKind';
import { finishStrengthTargets, type StrengthTargetInput } from '../../../engine/forge/program/strengthTargetsDraft';
import { PROPOSAL_LINE } from '../../../data/proposalLine';
import { START_ANSWERS, startsCalm, type StartAnswer } from '../../../engine/planning/beginnerQuestion';
import { ladderText } from '../../../text/ladder';
import { runGoalText } from '../../../text/runGoal';

// Adding a goal takes three steps: the kind, a few questions and the proposal. Editing shows only the questions,
// filled in. The questions come from data/goalKinds.ts. This sheet only builds the goal and never stores it; the page
// turns it into a proposal.
const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' };

// Not in ADD_TILES, because a calisthenics goal is no TrainingGoal. A tap closes this sheet and opens its own
// choice.
const SKILL_TILE = { label: 'Calisthenics', summary: 'Algemeen sterk met eigen gewicht, of één vaardigheid halen.' } as const;

// Where a long word may break when the tile is too narrow for it (360 px wide, or a larger font size): a soft hyphen.
const tileLabel = (label: string) => label.replace('Hardloopwedstrijd', 'Hardloop\u00adwedstrijd').replace('Mountaineering', 'Mountain\u00adeering');

export function GoalFormSheet({
  existing, mainGoalId, goal, initialTile, initialDetails, logs, ownDay, asksBeginner, onSubmit, onSkill, onScreen, onClose,
}: {
  /** All goals, for the suggested label and the order of a new goal. */
  existing: TrainingGoal[];
  /** The goal with the milestones, which is always Top. */
  mainGoalId?: string;
  /** The goal to edit. Without it this is a new goal. */
  goal?: TrainingGoal;
  initialTile?: AddTileId;
  initialDetails?: GoalDetails;
  /** For whether there is time enough before the day. */
  logs: readonly SessionLog[];
  /** With this answer to the beginner question a trail run or triathlon has a day of its own in the plan. */
  ownDay?: (kind: GoalKindId, beginner: boolean | undefined) => boolean;
  /** A race or a trek first asks whether you are a beginner (engine/planning/beginnerQuestion.ts#goalNeedsAnswer). */
  asksBeginner?: (kind: GoalKindId, dated: boolean) => boolean;
  /** Closes the sheet and opens the proposal for this goal. `beginner` only when it was asked. */
  onSubmit: (result: TrainingGoal, close: () => void, beginner?: boolean) => void;
  /** Only for a new goal, and with the setting "Calisthenicsdoelen tonen" on. */
  onSkill?: (close: () => void) => void;
  /** A race and a trek have their own screen (components/goals/run/ and trek/). */
  onScreen?: (tile: ScreenTileId, close: () => void) => void;
  onClose: () => void;
}) {
  const today = todayISO();
  const editing = !!goal;
  // A goal that has no kind yet gets the given one; the startup step stores it the next time the app opens.
  const startTile = goal ? (tileOfGoal(goal) ?? initialTile) : initialTile;
  const [tileId, setTileId] = useState<AddTileId | undefined>(startTile);
  const [step, setStep] = useState<1 | 2>(startTile ? 2 : 1);
  const [details, setDetails] = useState<GoalDetails>(() => (goal ? { ...(startTile ? defaultDetails(startTile) : {}), ...detailsFromGoal(goal) } : { ...(initialTile ? defaultDetails(initialTile) : {}), ...(initialDetails ?? {}) }));
  const [date, setDate] = useState(goal?.targetDate ?? '');
  const [name, setName] = useState(goal?.name ?? '');
  const [strengthDraft, setStrengthDraft] = useState<StrengthTargetInput>({ exercise: '', kg: undefined, reps: undefined });
  const [picked, setPicked] = useState<GoalPriority | undefined>(undefined);
  const [timeProblem, setTimeProblem] = useState<string | undefined>();
  const [start, setStart] = useState<StartAnswer | undefined>();
  const beginner = start && startsCalm(start);
  // A goal behind you that keeps its date brings no training.
  const staysPast = !!goal?.targetDate && goal.targetDate < today && date === goal.targetDate;
  const askBeginner = !staysPast && !!tileId && !!asksBeginner?.(kindOfTile(tileId, details), !!date);
  const live = existing.filter((g) => g.status !== 'archived');
  const tile = ADD_TILES.find((t) => t.id === tileId);
  const dateValue = date || undefined;
  const priority = picked ?? (tileId ? suggestPriority(live, dateValue, mainGoalId, { tile: tileId, details }) : 'verkenning');
  // Strength fields that you filled in without tapping "Doel toevoegen" come along with Volgende, or a sentence says
  // what is missing.
  const strengthOn = !!tileId && questionsFor(tileId).some((q) => q.key === 'strengthTargets');
  const finished = strengthOn ? finishStrengthTargets(details.strengthTargets ?? [], strengthDraft) : undefined;
  const finalDetails: GoalDetails = finished && finished.list.length > 0 ? { ...details, strengthTargets: finished.list } : details;
  const problems = [
    ...(tileId ? draftProblems(tileId, finalDetails, dateValue, today, goal?.targetDate, goal && tileId === startTile ? detailsFromGoal(goal) : undefined) : []),
    ...(finished?.problem ? [finished.problem] : []),
    ...(timeProblem && tileId && questionsFor(tileId).some((q) => q.key === 'targetMinutes') ? ['Controleer je doeltijd.'] : []),
    ...(askBeginner && beginner === undefined ? [ladderText.ask.missing] : []),
  ];
  const nextOrder = live.reduce((m, g, i) => Math.max(m, (g.order ?? i) + 1), 0);
  const questions = useMemo(() => (tileId ? questionsFor(tileId).filter((q) => !q.showIf || q.showIf(details)) : []), [tileId, details]);

  const set = (key: keyof GoalDetails, value: unknown) => setDetails((d) => changedDetails(d, { [key]: value }, goal && detailsFromGoal(goal)));
  const needsDate = tileId ? tileId !== 'fit' && tileId !== 'stronger' : true;
  const km = details.variant && RACE_KM[details.variant] !== undefined ? RACE_KM[details.variant] : details.distanceKm;

  // A tap on a kind goes on at once: a button below eight tiles is off the screen.
  const pickTile = (id: AddTileId, close: () => void) => {
    if (onScreen && hasOwnScreen(id)) return onScreen(id, close);
    setTileId(id);
    setDetails((d) => ({ ...defaultDetails(id), ...d }));
    setStep(2);
  };

  if (step === 1 || !tile || !tileId) {
    return (
      <Sheet eyebrow={editing ? 'Doel aanpassen' : 'Doel toevoegen'} title="Wat wil je bereiken?" line="Kies een soort. Dan volgen er een paar vragen." screen="kind" onClose={onClose}>
        {(close) => (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3" role="group" aria-label="Soort doel">
              {ADD_TILES.map((t) => {
                const on = t.id === tileId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => pickTile(t.id, close)}
                    className="flex min-h-[108px] flex-col items-start gap-1.5 rounded-2xl border p-3 text-left"
                    style={{ borderColor: on ? 'var(--color-action)' : 'var(--color-card-border)', background: on ? 'var(--color-action-muted)' : 'var(--color-card)' }}
                  >
                    <Pictogram name={t.picto} size={28} />
                    <span className="text-base font-semibold leading-snug" style={{ color: 'var(--color-ink)' }}>{tileLabel(t.label)}</span>
                    <span className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{t.summary}</span>
                  </button>
                );
              })}
              {onSkill && !editing && (
                <button
                  type="button"
                  onClick={() => onSkill(close)}
                  className="flex min-h-[108px] flex-col items-start gap-1.5 rounded-2xl border p-3 text-left"
                  style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}
                >
                  <Pictogram name={BODYWEIGHT_PICTOGRAM} size={28} />
                  <span className="text-base font-semibold leading-snug" style={{ color: 'var(--color-ink)' }}>{SKILL_TILE.label}</span>
                  <span className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{SKILL_TILE.summary}</span>
                </button>
              )}
            </div>
            <TextButton tone="dim" onClick={close} className="self-center">Annuleren</TextButton>
          </div>
        )}
      </Sheet>
    );
  }

  const kind = kindOfTile(tileId, details);
  const withoutBuildUp = noBuildUpText(kind, ownDay?.(kind, askBeginner ? beginner : undefined));
  // Who starts again counts from nothing, whatever the log says.
  const runway = goalRunway({ kind, details, date: dateValue, today, longest: askBeginner && beginner ? undefined : longestFor(kind, logs, today) });
  const weeks = date ? Math.ceil(daysBetween(today, date) / 7) : undefined;
  const nameDefault = tileId ? buildGoalDraft({ id: 'concept', now: today, tile: tileId, details, date: dateValue, name: '', priority, order: 0 }).name : '';
  const concept = tileId ? buildGoalDraft({ id: 'concept', now: today, tile: tileId, details, date: dateValue, name: '', priority, order: 0 }) : undefined;
  const submit = (close: () => void) => {
    const now = new Date().toISOString();
    const answer = askBeginner ? beginner : undefined;
    if (goal) onSubmit(applyGoalEdit(goal, { tile: tileId, details: finalDetails, date: dateValue, name, now }), close, answer);
    else onSubmit(buildGoalDraft({ id: makeId('goal'), now, tile: tileId, details: finalDetails, date: dateValue, name, priority, order: nextOrder }), close, answer);
  };

  return (
    <Sheet
      eyebrow={editing ? 'Doel aanpassen' : 'Doel toevoegen · stap 2 van 3'}
      title={tile.label}
      line={editing ? PROPOSAL_LINE : 'Alles kun je later aanpassen.'}
      screen="questions"
      onClose={onClose}
    >
      {(close) => (
        <div className="flex flex-col gap-5">
          {/* On a trek it sits under the answer that decides the kind; elsewhere the tile already did. */}
          {tileId !== 'trek' && <GoalCaution kind={kindOfTile(tileId, details)} />}
          {withoutBuildUp && <p data-no-build-up className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{withoutBuildUp}</p>}
          {questions.map((q) => (
            <div key={q.key} className="flex flex-col gap-2">
              {q.key === 'strengthTargets' ? (
                <StrengthTargetsField value={details.strengthTargets ?? []} onChange={(next) => set('strengthTargets', next)} onDraft={setStrengthDraft} />
              ) : q.choices ? (
                <>
                  <span className="text-base" style={{ color: 'var(--color-ink)' }}>{q.label}{!q.required && <span style={{ color: 'var(--color-ink-dim)' }}> (mag leeg)</span>}</span>
                  <div className="st-chips">
                    {q.choices.map((c) => (
                      <Chip key={c.value} selected={details[q.key] === c.value} onClick={() => set(q.key, details[q.key] === c.value && !q.required ? undefined : c.value)}>{c.label}</Chip>
                    ))}
                  </div>
                  {tileId === 'trek' && q.key === 'shelter' && <GoalCaution kind={kindOfTile(tileId, details)} className="mt-1" />}
                </>
              ) : q.key === 'targetMinutes' ? (
                // Another distance empties it.
                <RaceTimeField
                  key={`${details.variant} ${km}`}
                  label={`${q.label} (mag leeg)`}
                  value={details.targetMinutes}
                  km={km}
                  onChange={(v) => set('targetMinutes', v)}
                  onProblem={setTimeProblem}
                  helper={paceText(km, details.targetMinutes) ?? runGoalText.timeExample}
                />
              ) : (
                <NumberField
                  label={`${q.label}${q.required ? '' : ' (mag leeg)'}`}
                  unit={q.unit === 'keuze' ? undefined : q.unit}
                  decimals={q.unit === 'km' || q.unit === 'kg' ? 1 : 0}
                  value={typeof details[q.key] === 'number' ? (details[q.key] as number) : undefined}
                  onChange={(v) => set(q.key, v)}
                  helper={q.key === 'timeLimitMinutes' || q.key === 'cutoffMinutes' ? limitText(details[q.key]) : undefined}
                  tall
                />
              )}
            </div>
          ))}

          <div className="flex flex-col gap-2">
            <label htmlFor="goal-date" className="text-base" style={{ color: 'var(--color-ink)' }}>{needsDate ? 'Wanneer is het?' : <>Datum<span style={{ color: 'var(--color-ink-dim)' }}> (mag leeg)</span></>}</label>
            <input id="goal-date" type="date" value={date} min={goal?.targetDate && goal.targetDate < today ? undefined : today} onChange={(e) => setDate(e.target.value)} className="min-h-[48px] w-full rounded-xl border px-3 text-base" style={fieldStyle} />
            {date && weeks !== undefined && weeks > 0 && <p className="text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{weekdayLongNL(date)}, over {weeksWord(weeks)}</p>}
            <GoalRunwayNote runway={runway} className="empty:-mt-2" />
          </div>

          {askBeginner && (
            <div className="flex flex-col gap-2" role="group" aria-label={ladderText.ask.title}>
              <span className="text-base" style={{ color: 'var(--color-ink)' }}>{ladderText.ask.title}</span>
              <div className="st-chips">
                {START_ANSWERS.map((a) => <Chip key={a} selected={start === a} onClick={() => setStart(a)}>{ladderText.ask[a]}</Chip>)}
              </div>
              <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{beginner === undefined ? ladderText.ask.line : beginner ? ladderText.ask.calmLine : withoutBuildUp ? ladderText.ask.noBuildUpLine : ladderText.ask.normalLine}</p>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor="goal-name" className="text-base" style={{ color: 'var(--color-ink)' }}>Hoe noem je dit doel?</label>
            <input id="goal-name" type="text" value={name} maxLength={MAX_GOAL_NAME} placeholder={goal ? goal.name : nameDefault} onChange={(e) => setName(e.target.value)} className="min-h-[48px] w-full rounded-xl border px-3 text-base" style={fieldStyle} />
          </div>

          {!editing && (
            <div className="flex flex-col gap-2">
              <Eyebrow>Hoe belangrijk is dit doel voor jou?</Eyebrow>
              <div className="st-list" role="radiogroup" aria-label="Label van dit doel">
                {GOAL_PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={priority === p}
                    onClick={() => setPicked(p)}
                    className="flex min-h-[64px] w-full items-start gap-3 border-b px-4 py-3 text-left last:border-b-0"
                    style={{ borderColor: 'var(--color-card-border)' }}
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2" style={{ borderColor: priority === p ? 'var(--color-action)' : 'var(--color-control-border)' }} aria-hidden="true">
                      {priority === p && <span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--color-action)' }} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-base font-semibold" style={{ color: 'var(--color-ink)' }}><LabelBars priority={p} />{PRIORITY_NAME[p]}</span>
                      <span className="mt-0.5 block text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{concept ? labelLine({ ...concept, kind: kindOfTile(tileId, details) }, p) : ''}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {problems.length > 0 && (
            <ul className="flex flex-col gap-0.5 text-sm" style={{ color: 'var(--color-ink-dim)' }} aria-live="polite">
              {problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}
          <div className="flex flex-col items-stretch gap-1">
            <PrimaryButton disabled={problems.length > 0} onClick={() => submit(close)}>Volgende</PrimaryButton>
            <TextButton tone="dim" onClick={() => (!editing && !initialTile ? setStep(1) : close())} className="self-center">{!editing && !initialTile ? 'Terug' : 'Annuleren'}</TextButton>
          </div>
        </div>
      )}
    </Sheet>
  );
}
