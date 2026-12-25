// The frame of a live goal screen: the questions that come first, the road, what you can change and what Akkoord does.
// The screen of a kind fills in its hero, its road, its facts and its rows.

import { useState, type ReactNode } from 'react';
import { clashLine } from '../../../engine/goals/clashLine';
import { PRIORITY_NAME } from '../../../engine/goals/goalLabels';
import { goalsText } from '../../../text/goals';
import { ladderText } from '../../../text/ladder';
import { runGoalText } from '../../../text/runGoal';
import { formatWeekdayDayMonthNL } from '../../../utils/dates';
import { joinNL } from '../../../utils/joinNL';
import { haptics } from '../../../utils/haptics';
import { Icon } from '../../core/icons';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { HeroCard } from '../../core/stage/HeroCard';
import { FactRow, OpenRow } from '../../core/stage/rows';
import { Stage } from '../../core/stage/Stage';
import { StageBar } from '../../core/stage/StageBar';
import { DataTile, ListTile, NoteTile } from '../../core/stage/tiles';
import { TextButton } from '../../core/TextButton';
import type { RaceAnswer } from '../horizonOutcome';
import { HorizonSheet } from '../HorizonSheet';
import { clashAsks, type ClashAnswer } from './goalPlan';
import { StartChoice } from './goalRows';
import type { GoalScreen } from './useGoalScreen';

// The rest of the lines of the plan are one tap away; the row says how many.
const FIRST_NOTES = 2;
const Note = ({ children }: { children: string }) => <p className="border-t py-3 pr-4 text-sm tabular-nums first:border-t-0" style={{ color: 'var(--color-ink)', borderColor: 'var(--color-card-border)' }}>{children}</p>;

export function GoalStage<Row extends string>({ screen: s, hero, countdown, road, runway, facts, adjust, told = [], onBack, scene, notes: warnings, more }: {
  screen: GoalScreen<Row>;
  hero: Parameters<typeof HeroCard>[0];
  /** The weeks to go stand above the title, because the hero says something else. */
  countdown: boolean;
  road?: ReactNode;
  /** Too little time. It informs and never stops you. */
  runway?: string;
  facts?: ReactNode;
  adjust: ReactNode;
  /** Lines of the plan that have a tile of their own here. */
  told?: readonly string[];
  onBack?: () => void;
  /** The road as a drawing under the sky. What you can change then stands right below it. */
  scene?: ReactNode;
  /** What you must know before Akkoord. It is always in sight, also when the rest is folded. */
  notes?: ReactNode;
  /** Folds the road and the facts behind one row, with these words. What changes is never folded. */
  more?: { open: string; close: string; rows?: ReactNode };
}) {
  const text = runGoalText;
  const [why, setWhy] = useState(false);
  const [allNotes, setAllNotes] = useState(false);
  const [all, setAll] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { plan, shown, weeks } = s;
  const eyebrow = s.goal ? text.eyebrowEdit : text.eyebrowNew;
  // The plan itself says it when it does not get you ready, where the weeks alone did not.
  const short = s.waitsForAnswer || s.blocked ? undefined : plan?.reach;
  const caution = [...(runway ? [runway] : []), ...(short ?? [])];
  const notes = s.notes.filter((n) => !told.includes(n) && !short?.includes(n));
  const raceDays = joinNL((shown?.races ?? []).map((r) => formatWeekdayDayMonthNL(r.date)));
  const changes = s.moves && !s.waitsForRaces && !s.clashOpen && (
    <ListTile title={text.changes}>
      {notes.slice(0, FIRST_NOTES).map((n) => <Note key={n}>{n}</Note>)}
      {notes.length > FIRST_NOTES && (
        <OpenRow title={allNotes ? text.fewerNotes : text.moreNotes(notes.length - FIRST_NOTES)} open={allNotes} onToggle={() => setAllNotes((v) => !v)}>
          {notes.slice(FIRST_NOTES).map((n) => <p key={n} className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{n}</p>)}
        </OpenRow>
      )}
      <FactRow title={text.everything} end={<TextButton tone="ink" onClick={() => setShowAll(true)}>{text.all}</TextButton>} />
    </ListTile>
  );
  return (
    <>
      <Stage
        eyebrow={weeks === undefined || !countdown ? eyebrow : weeks === 0 ? text.thisWeek(eyebrow) : text.inWeeks(eyebrow, weeks)}
        title={s.draft.name}
        hero={<HeroCard {...hero} bare={!!scene} />}
        scene={scene}
        closing={s.closing}
        onClose={s.requestClose}
        onBack={onBack}
        busy={s.saving}
        bar={(
          <StageBar
            line={s.line}
            {...(s.alert ? { alert: s.alert } : {})}
            main={s.failed ? { label: text.again, onClick: s.again } : { label: s.saving ? text.saving : text.agree, onClick: s.agree, disabled: !s.canAgree }}
            other={{ label: text.no, onClick: s.decline, disabled: s.saving }}
          />
        )}
      >
        <div inert={s.saving || s.closing} className="flex flex-col gap-3">
          {s.waitsForAnswer && (
            <div id={s.questionId} tabIndex={-1} className="scroll-mt-[calc(var(--edge-top)+1rem)] rounded-2xl">
              <DataTile title={ladderText.ask.title} caption={ladderText.ask.line}>
                <StartChoice onChange={s.pickStart} />
              </DataTile>
            </div>
          )}
          {shown?.races && (
            <DataTile title={shown.races.length === 1 ? goalsText.fixedRace.title(raceDays) : goalsText.fixedRace.titleMany(raceDays)} caption={text.races}>
              <ChoicePills<RaceAnswer> label={text.races} value={shown.answered} options={[{ value: 'keep', label: goalsText.fixedRace.keep }, { value: 'drop', label: goalsText.fixedRace.drop }]} onChange={s.pickRaces} />
            </DataTile>
          )}
          {s.clash.length > 0 && !s.waitsForRaces && (
            <div id={s.questionId} tabIndex={-1} className="scroll-mt-[calc(var(--edge-top)+1rem)] rounded-2xl">
              <DataTile
                title={text.clash.title}
                rows={(
                  <OpenRow title={text.clash.why} open={why} onToggle={() => setWhy((v) => !v)}>
                    <p className="text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{s.clash.join(' ')}</p>
                  </OpenRow>
                )}
              >
                <div className="flex flex-col gap-3">
                  <p className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{clashLine(s.conflicts, s.conflictGoal)}</p>
                  <ChoicePills<ClashAnswer> label={text.clash.title} value={s.answeredClash} options={[...(clashAsks(s.conflicts) ? [{ value: 'advice' as const, label: text.clash.advice }] : []), { value: 'both', label: text.clash.both }]} onChange={s.pickClash} />
                </div>
              </DataTile>
            </div>
          )}

          {more && adjust}

          <div aria-busy={!s.fresh} className={`flex flex-col gap-3 transition-opacity duration-150 empty:hidden ${shown && !s.fresh ? 'opacity-60' : ''}`}>
            {!more && road}
            <div data-goal-runway role="status" className="empty:hidden">
              {caution.length > 0 && <NoteTile warn title={goalsText.cautionTitle}>{caution.join(' ')}</NoteTile>}
            </div>
            {!more && facts}
            {warnings}
          </div>

          {!more && <>{adjust}{changes}</>}
          {more && (
            <>
              {!s.blocked && changes}
              <button type="button" aria-expanded={all} onClick={() => { haptics.tap(); setAll((v) => !v); }} className="flex min-h-12 w-full items-center justify-between gap-3 px-1 text-left text-base font-medium" style={{ color: 'var(--color-ink)' }}>
                <span className="min-w-0">
                  {all ? more.close : more.open}
                  {!all && s.priority && <span className="block text-sm font-normal" style={{ color: 'var(--color-ink-dim)' }}>{`${text.importance}: ${PRIORITY_NAME[s.priority]}`}</span>}
                </span>
                <span className="shrink-0 transition-transform duration-150" style={{ color: 'var(--color-ink-dim)', transform: all ? 'rotate(180deg)' : undefined }}><Icon name="omlaag" size={18} /></span>
              </button>
              {all && (
                <div className="mx-row-in flex flex-col gap-3">
                  <div className={`flex flex-col gap-3 transition-opacity duration-150 empty:hidden ${shown && !s.fresh ? 'opacity-60' : ''}`}>{road}{facts}</div>
                  {more.rows}
                </div>
              )}
            </>
          )}
        </div>
      </Stage>
      {showAll && plan && <HorizonSheet plan={plan} options={{ eyebrow }} onClose={() => setShowAll(false)} />}
    </>
  );
}
