// The questions of the start about what you do and feel now. Each shows its answers and passes a change on; the wizard
// around them has the buttons, and the engine decides what an answer does (engine/planning/startNow.ts).

import { useCallback, type ReactNode } from 'react';
import { EXAMPLE_DAYS, EXAMPLE_TREK_DAYS, type TrekDayKind } from '../../../data/trekDays';
import { estimatedHikingMinutes } from '../../../engine/goals/goalRoute';
import { painSeverity } from '../../../engine/body/painComplaint';
import { RACE_OPTIONS, startsWalking, WEEKDAY_SHORT, type StartAnswers } from '../../../engine/planning/firstPlan';
import { aboutTime, HIKE_NOW, LEAST_KM, PAIN_SPOTS, runNowFrom, startRange, WEEK_KM, type WeekKm } from '../../../engine/planning/startNow';
import { adviceDays, MAX_DAYS, MIN_DAYS, trainableDays } from '../../../engine/week/weekShape';
import { asksThirdRun } from '../../../engine/running/thirdRun';
import { SAID_KM } from '../../../engine/running/saidRaceTime';
import { startText } from '../../../text/start';
import { addDays, mondayOfWeek, weekdayLongNL } from '../../../utils/dates';
import { haptics } from '../../../utils/haptics';
import { formatNumberNL } from '../../../utils/number';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { TextButton } from '../../core/TextButton';
import { Stepper } from '../../core/ui';
import { RaceTimeField } from '../../goals/ascend/RaceTimeField';
import { ChoiceList } from '../../settings/Sheet';

const kmOf = (race: StartAnswers['race']): number => RACE_OPTIONS.find((o) => o.id === race)?.km ?? 10;

interface Question {
  answers: StartAnswers;
  set: (patch: Partial<StartAnswers>) => void;
  today: string;
}

const Label = ({ children }: { children: ReactNode }) => <p className="st-lab">{children}</p>;
// Room for what an answer opens, or the sheet grows under your finger and a second tap lands on something else.
const Room = ({ rem, children }: { rem: number; children: ReactNode }) => <div className="flex flex-col gap-4" style={{ minHeight: `${rem}rem` }}>{children}</div>;
const Line = ({ children }: { children: ReactNode }) => <p className="text-sm leading-relaxed" role="status" style={{ color: 'var(--color-ink-dim)', minHeight: '3em' }}>{children}</p>;

/** Under the buttons: the way on without an answer. */
export function Skip({ label, busy, onClick }: { label: string; busy: boolean; onClick: () => void }) {
  return (
    <div className="mt-1 flex justify-center">
      <TextButton tone="dim" disabled={busy} onClick={onClick}>{busy ? 'Even rekenen…' : label}</TextButton>
    </div>
  );
}

// `existing`: the goal was there already, and the distance here is not the one of that goal.
function daysLine({ allowedDays, daysPerWeek, goal, race, tapped }: StartAnswers, existing: boolean): string {
  const text = startText.days;
  const n = allowedDays.length;
  if (n === 0) return tapped?.days ? text.chosen(daysPerWeek) : text.none;
  if (n < MIN_DAYS) return text.one;
  const trained = trainableDays(allowedDays);
  if (n > trained) return text.more(n, trained);
  const words = existing ? text.goals.other : goal === 'race' ? text.goals[race] : goal === 'trek' ? text.goals.trek : text.goals.other;
  const advice = adviceDays(goal).days;
  // A longer race asks a third run, and three days have no room for it beside strength.
  const longer = !existing && goal === 'race' && asksThirdRun(kmOf(race));
  return n < (longer ? advice : advice - 1) ? text.few(n, words, advice) : text.enough(n, words);
}

export function DaysQuestion({ answers, set, today, existing }: Question & { existing: boolean }) {
  const monday = mondayOfWeek(today);
  return (
    <>
      <div role="group" aria-label={startText.days.group} className="grid grid-cols-7 gap-0.5">
        {WEEKDAY_SHORT.map((_name, i) => {
          const day = i + 1;
          const date = addDays(monday, i);
          const on = answers.allowedDays.includes(day);
          return (
            <button
              key={day}
              type="button"
              role="checkbox"
              aria-checked={on}
              aria-label={weekdayLongNL(date)}
              onClick={() => {
                haptics.tap();
                const allowedDays = on ? answers.allowedDays.filter((d) => d !== day) : [...answers.allowedDays, day].sort((a, b) => a - b);
                set({ allowedDays, daysPerWeek: Math.min(MAX_DAYS, Math.max(MIN_DAYS, allowedDays.length)), tapped: { ...answers.tapped, days: allowedDays.length > 0 ? true : undefined } });
              }}
              className="flex min-h-[48px] min-w-[44px] items-center justify-center rounded-xl border text-sm font-medium"
              style={{
                borderColor: on ? 'var(--color-action)' : 'var(--color-control-border)',
                background: on ? 'var(--color-action-muted)' : 'transparent',
                color: on ? 'var(--color-ink)' : 'var(--color-ink-dim)',
              }}
            >
              {weekdayLongNL(date).slice(0, 2)}
            </button>
          );
        })}
      </div>
      <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, minHeight: '3em' }} role="status">{daysLine(answers, existing)}</p>
    </>
  );
}

const DAY_KINDS: readonly TrekDayKind[] = ['easy', 'normal', 'hard'];
const MOST_DAYS = 30;

export function TrekDayQuestion({ answers, set }: Question) {
  const text = startText.trekDay;
  const days = answers.trekDays ?? EXAMPLE_TREK_DAYS;
  // To the half hour: an example says no more than that.
  const time = (km: number, metres: number) => {
    const minutes = Math.round((estimatedHikingMinutes(km, metres, metres) ?? 0) / 30) * 30;
    return formatNumberNL(minutes / 60, minutes % 60 ? 1 : 0);
  };
  return (
    <div className="flex flex-col gap-4">
      <ChoiceList<TrekDayKind>
        label={text.title}
        options={DAY_KINDS.map((value) => { const { km, metres } = EXAMPLE_DAYS[value].value; return { value, label: text[value], note: text.note(km, formatNumberNL(metres, 0), time(km, metres)) }; })}
        value={answers.trekDay}
        onPick={(trekDay) => set({ trekDay, trekDays: days })}
      />
      <Stepper
        label={text.days} display={text.count(days)} decLabel={text.less} incLabel={text.more}
        decDisabled={days <= 2} incDisabled={days >= MOST_DAYS}
        onDec={() => set({ trekDays: days - 1 })} onInc={() => set({ trekDays: days + 1 })}
      />
    </div>
  );
}

export function HikeQuestion({ answers, set }: Question) {
  const text = startText.hike;
  return (
    <div>
      <Label>{text.longest}</Label>
      <ChoicePills label={text.longest} options={HIKE_NOW.map(({ id }) => ({ value: id, label: text[id] }))} value={answers.hikeNow} onChange={(hikeNow) => set({ hikeNow })} />
    </div>
  );
}

export function RunQuestion({ answers, set }: Question) {
  const text = startText.run;
  const { weekKm, longestKm } = answers;
  const notYet = !weekKm && answers.tapped?.notRunning === true;
  // Who runs has a plan that starts at their own runs; the beginner answer is then "no".
  const runs = (week: WeekKm, longest: number) => set({ weekKm: week, longestKm: longest, running: runNowFrom({ weekKm: week, longestKm: longest }), beginner: false, tapped: { ...answers.tapped, notRunning: undefined } });
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Label>{text.week}</Label>
        <ChoicePills<WeekKm | 'none'>
          label={text.week}
          options={[{ value: 'none', label: text.notYet }, ...WEEK_KM.map(({ id }) => ({ value: id, label: text[id] }))]}
          value={notYet ? 'none' : weekKm}
          onChange={(v) => (v === 'none'
            ? set({ weekKm: undefined, longestKm: undefined, running: undefined, beginner: undefined, tapped: { ...answers.tapped, notRunning: true } })
            : WEEK_KM.filter((w) => w.id === v).forEach((w) => runs(w.id, w.longest)))}
        />
      </div>
      <Room rem={10.5}>
        {notYet && (
          <div>
            <Label>{text.sport}</Label>
            <ChoicePills<'yes' | 'no'>
              label={text.sport}
              options={[{ value: 'yes', label: text.sportYes }, { value: 'no', label: text.sportNo }]}
              value={answers.beginner === undefined ? undefined : answers.beginner ? 'no' : 'yes'}
              onChange={(v) => set(v === 'yes' ? { beginner: false, running: 'none' } : { beginner: true, running: undefined })}
            />
          </div>
        )}
        {weekKm && longestKm !== undefined && (
          <Stepper
            label={text.longest} display={text.km(longestKm)} decLabel={text.less} incLabel={text.plus}
            decDisabled={longestKm <= LEAST_KM} incDisabled={longestKm >= (WEEK_KM.find((w) => w.id === weekKm)?.most ?? longestKm)}
            onDec={() => runs(weekKm, longestKm - 1)} onInc={() => runs(weekKm, longestKm + 1)}
          />
        )}
        {startsWalking(answers) && <Line>{text.short}</Line>}
      </Room>
    </div>
  );
}

/** What is within reach as a piece of the line, with your goal time as a mark on it. */
function RangeBar({ from, to, goal, line }: { from: number; to: number; goal?: number; line: string }) {
  const margin = (to - from) * 0.8;
  const lo = Math.min(from, goal ?? from) - margin;
  const hi = Math.max(to, goal ?? to) + margin;
  const at = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  return (
    <div>
      <div aria-hidden className="relative h-2 rounded-full" style={{ background: 'var(--color-track)' }}>
        <span className="absolute inset-y-0 rounded-full" style={{ left: at(from), width: `calc(${at(to)} - ${at(from)})`, background: 'var(--color-action)' }} />
        {goal !== undefined && <span className="absolute -inset-y-1.5 w-1 -translate-x-1/2 rounded-full" style={{ left: at(goal), background: 'var(--color-ink)' }} />}
      </div>
      <p className="mt-2 text-center text-sm tabular-nums" role="status" style={{ color: 'var(--color-ink)' }}>{line}</p>
    </div>
  );
}

export function RaceTimeQuestion({ answers, set, today, onProblem }: Question & { onProblem: (field: 'recent' | 'goal', problem: string | undefined) => void }) {
  const text = startText.time;
  // The field reports again when these change, so they stay the same.
  const recentProblem = useCallback((p: string | undefined) => onProblem('recent', p), [onProblem]);
  const goalProblem = useCallback((p: string | undefined) => onProblem('goal', p), [onProblem]);
  const km = kmOf(answers.race);
  const chosen = answers.recentKm;
  const range = startRange({ recent: answers.recent, goalMinutes: answers.goalMinutes, km, date: answers.goalDate, today });
  const name = (of: number) => (of === SAID_KM[2] ? text.half : `${of} km`);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div>
          <Label>{text.recent}</Label>
          <ChoicePills<number>
            label={text.recent}
            options={SAID_KM.map((of) => ({ value: of, label: name(of) }))}
            value={chosen}
            onChange={(of) => set({ recentKm: of === chosen ? undefined : of, recent: undefined })}
          />
        </div>
        <Room rem={4.25}>
          {chosen !== undefined && (
            <RaceTimeField
              key={chosen} label={text.field(chosen === SAID_KM[2] ? text.halfFull : name(chosen))} km={chosen} value={answers.recent?.minutes}
              onChange={(minutes) => set({ recent: minutes === undefined ? undefined : { km: chosen, minutes } })}
              onProblem={recentProblem}
            />
          )}
        </Room>
      </div>
      <RaceTimeField label={text.goal[answers.race]} km={km} value={answers.goalMinutes} onChange={(goalMinutes) => set({ goalMinutes })} onProblem={goalProblem} />
      <Room rem={4}>
        {range && <RangeBar from={range.from} to={range.to} goal={answers.goalMinutes} line={text.range(aboutTime(range.from), aboutTime(range.to))} />}
        {range?.tooFast && <p className="st-hint warn" role="status" style={{ marginLeft: 0, marginRight: 0 }}>{text.fast}</p>}
      </Room>
    </div>
  );
}

const FIRST_SCORE = 3;

export function PainQuestion({ answers, set }: Question) {
  const text = startText.pain;
  const { pain } = answers;
  const spot = pain?.spot;
  const score = pain?.score ?? 0;
  const severity = spot && painSeverity({ area: spot, score });
  return (
    <div className="flex flex-col gap-4">
      <ChoicePills<string>
        label={text.title}
        options={[{ value: 'none', label: text.none }, ...PAIN_SPOTS.map((s) => ({ value: s, label: text.spots[s] }))]}
        value={pain ? spot ?? 'none' : undefined}
        onChange={(v) => { const next = PAIN_SPOTS.find((s) => s === v); set({ pain: next ? { spot: next, score: score || FIRST_SCORE } : { score: 0 } }); }}
      />
      <Room rem={9.75}>
        {spot && (
          <>
            <Stepper
              label={text.score} display={score} decLabel={text.less} incLabel={text.more} decDisabled={score <= 1} incDisabled={score >= 10}
              onDec={() => set({ pain: { spot, score: score - 1 } })} onInc={() => set({ pain: { spot, score: score + 1 } })}
            />
            <Line>{severity === 'ernstig' ? text.stops : severity === 'matig' ? text.holds : text.light}</Line>
          </>
        )}
      </Room>
    </div>
  );
}
