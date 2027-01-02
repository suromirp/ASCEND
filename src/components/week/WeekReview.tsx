import { heartRateByDay } from '../../engine/body/heartAnchors';
import { resolveIntensityCounting } from '../../engine/settings/intensitySettings';
import { useKeyFocus } from '../core/useKeyFocus';
import { useState } from 'react';
import { logDay, plannedByIdOf } from '../../engine/history/logDay';
import { useAppData } from '../../state/AppDataContext';
import { buildWeekReview, type WeekReview } from '../../engine/week/weekReview';
import { weekReviewCardShown } from '../../engine/settings/overviewSettings';
import { weekHighlights } from '../../engine/week/weekHighlights';
import { attentionLines, hasWeekTally, nextWeekLine, sportLines, weekCardLine, weekCountLine, weekRestLines } from '../../engine/week/weekGlance';
import { looseLogsOfWeek, weekLogsOf } from '../../engine/week/weekLogs';
import { intentionForWeek } from '../../engine/week/weeklyQuestion';
import { addDays, formatDateNL, formatHoursMinutesNL, formatShortDayNL, todayISO, weekdayLongNL } from '../../utils/dates';
import { useSheetClose } from '../../utils/useSheetClose';
import { SettingsLinkRow } from '../settings/SettingsLink';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { Card, Eyebrow, InfoButton, PrimaryButton, SecondaryButton, SheetGrip } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { useMountainMuscleProposal } from '../forge/muscles/useMountainMuscleProposal';
import { useSleepPattern } from '../goals/standing/useSleepPattern';
import { sleepPatternSentence, sleepPatternWarn } from '../../engine/body/sleepPattern';
import { reviewShowsMuscleProposal } from '../../engine/forge/muscles/mountainMuscles';
import { useBackToClose } from '../../utils/useBackToClose';
import { WeekStrip } from '../today/yourDay/WeekStrip';
import { useEmptyDays } from '../../state/usePublicHolidays';
import { weekPlan } from '../../engine/week/dayPlan';
import { LogView } from '../history/LogView';
import type { SessionLog } from '../../models/training';

// The week in review states every fact once. A proposal is the first row and opens its own view in the same sheet, with
// Akkoord as the only mint button.

function useWeekReviewFor(weekStart: string): WeekReview | null {
  const { plannedSessions, sessionLogs, templates, program, planChangeLog, settings, openDraftId, injuryNotes } = useAppData();
  const keyFocus = useKeyFocus();
  return buildWeekReview({ weekStart, plannedById: plannedByIdOf(plannedSessions), plannedSessions, logs: sessionLogs, templates, program, planChangeLog, asOf: todayISO(), illnessEpisodes: settings.illnessEpisodes, leavePeriods: settings.leavePeriods, openDraft: openDraftId, weeklyChecks: settings.weeklyHealthChecks, heartRate: heartRateByDay(settings), intensityCounting: resolveIntensityCounting(settings), keyFocus, injuries: injuryNotes });
}

/**
 * The short version on Vandaag, on Sunday and Monday. On Sunday it waits until everything planned for today is
 * done, because a week with work left is not over.
 */
export function WeekReviewCard({ weekStart }: { weekStart: string }) {
  const review = useWeekReviewFor(weekStart);
  const { settings } = useAppData();
  const [open, setOpen] = useState(false);
  if (!hasWeekTally(review)) return null;
  if (!weekReviewCardShown(review, settings.overviews)) return null;
  const first = weekHighlights(review)[0]?.text ?? review.advice[0];
  return (
    <Card className="flex flex-col gap-2">
      <Eyebrow>Weekterugblik</Eyebrow>
      <p className="text-sm" style={{ color: 'var(--color-ink)' }}>
        {weekCardLine(review)}
      </p>
      {first && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{first}</p>}
      <div className="-mb-2"><TextButton onClick={() => setOpen(true)} icon="verder">{review.running ? 'Bekijk je week tot nu' : 'Bekijk je week'}</TextButton></div>
      {open && <WeekReviewSheet review={review} onClose={() => setOpen(false)} />}
    </Card>
  );
}

/** The head of a week in the Logboek. A week without planned trainings has no review and gets no button. */
export function WeekHeaderRow({ weekStart }: { weekStart: string }) {
  const review = useWeekReviewFor(weekStart);
  const [open, setOpen] = useState(false);
  const canReview = hasWeekTally(review) && weekStart <= todayISO();
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-3">
      <Eyebrow>Week van {formatDateNL(weekStart)}</Eyebrow>
      {canReview && <TextButton onClick={() => setOpen(true)} icon="verder" data-sheet-from>Bekijk je week</TextButton>}
      {open && review && <WeekReviewSheet review={review} onClose={() => setOpen(false)} />}
    </div>
  );
}

type View = 'main' | 'trainings' | 'answer' | 'proposal';

// The same form as `StandingSummaryCard`. It is read only, and the amber dot is the only mark for attention.
function GlanceLine({ label, value, sub, warn = false }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <li className="flex min-h-[44px] items-start gap-3 border-t px-4 py-2.5 first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }} aria-label={`${label}: ${value}${warn ? ', let op' : ''}`}>
      <span className="flex min-w-[92px] shrink-0 items-center gap-2 whitespace-nowrap text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
        {warn && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
        {label}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-snug tabular-nums" style={{ color: 'var(--color-ink)' }}>{value}</span>
        {sub && <span className="mt-0.5 block text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{sub}</span>}
      </span>
    </li>
  );
}

function GlanceList({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <ul aria-label={label} className="mt-5 overflow-hidden rounded-2xl border" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
      {children}
    </ul>
  );
}

const VIEW_TITLE: Record<Exclude<View, 'main'>, string> = { trainings: 'Je trainingen', answer: 'Je antwoord deze week', proposal: 'Voorstel' };

export function WeekReviewSheet({ review, onClose }: { review: WeekReview; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const { settings, plannedSessions, sessionLogs, templates, templateById } = useAppData();
  const [view, setView] = useState<View>('main');
  // The back button of the device returns to the main view first, and only then closes the sheet.
  useBackToClose(view !== 'main', () => setView('main'));
  const [picked, setPicked] = useState<SessionLog | null>(null);
  const [proposalInfo, setProposalInfo] = useState(false);
  const today = todayISO();
  // The same week and the same function as Forge use.
  const muscle = useMountainMuscleProposal({ active: reviewShowsMuscleProposal(review.weekStart, today) });
  const intention = intentionForWeek(settings.weeklyIntentions, review.weekStart);
  // One sentence as a fact, up to the end of this week, and only when there is a pattern.
  const sleep = useSleepPattern(addDays(review.weekStart, 6));
  const sleepSaid = sleep && (sleep.state === 'enough' || sleep.state === 'short') ? sleepPatternSentence(sleep) : undefined;
  const attention = attentionLines(review);
  const restLines = weekRestLines(review, { missedShown: attention.some((a) => a.key === 'missed') });
  const next = review.next ? nextWeekLine(review.next) : null;
  const plannedById = plannedByIdOf(plannedSessions);
  const weekLogs = weekLogsOf(sessionLogs, new Map(templates.map((t) => [t.id, t])), review.weekStart, plannedById)
    .sort((a, b) => a.completedDate.localeCompare(b.completedDate));
  const sports = sportLines(review);
  // A day with one done training opens that training, a day with more opens Je trainingen. It counts on the day of
  // doing, from the same logs as that row: a loose training is included, recovery is not.
  const stripTap = new Map<string, { hint: string; open: () => void }>();
  for (const day of new Set(weekLogs.map((l) => logDay(l, plannedById)))) {
    const ofDay = weekLogs.filter((l) => logDay(l, plannedById) === day);
    stripTap.set(day, ofDay.length === 1
      ? { hint: `Open ${templateById.get(ofDay[0].templateId)?.name ?? 'de training'}`, open: () => setPicked(ofDay[0]) }
      : { hint: `Open je ${ofDay.length} trainingen van ${weekdayLongNL(day)}`, open: () => setView('trainings') });
  }
  const title = review.running ? 'Je week tot nu' : 'Je week';
  const header = view === 'main'
    ? <SheetHeader eyebrow={`Week van ${formatDateNL(review.weekStart)}`} title={title} facts={review.label} onClose={requestClose} />
    : <SheetHeader
        eyebrow={`Week van ${formatDateNL(review.weekStart)}`}
        title={view === 'proposal' && muscle.state === 'done' ? 'Toegevoegd' : VIEW_TITLE[view]}
        info={view === 'proposal' && muscle.text ? <InfoButton onClick={() => setProposalInfo((v) => !v)} label="Meer over dit voorstel" /> : undefined}
        onBack={() => setView('main')}
        onClose={requestClose}
      />;
  const hasRows = !!muscle.proposal || weekLogs.length > 0 || !!intention?.answer;

  function decline() {
    muscle.decline();
    setView('main');
  }

  const emptyKind = useEmptyDays(settings, today);

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-8">
            <div className="-mt-2">{header}</div>

            {view === 'main' && (
              <>
                <div className="mt-4 flex flex-col gap-3">
                  <WeekStrip plain loose={looseLogsOfWeek(sessionLogs, plannedSessions, review.weekStart)} plan={weekPlan({ weekStart: review.weekStart, sessions: plannedSessions, logs: sessionLogs, templateById, today, illness: settings.illnessEpisodes })} today={today} tap={stripTap} emptyKind={emptyKind} />
                  <div>
                    <p className="font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{weekCountLine(review)}</p>
                    {restLines.map((line) => <p key={line} className="mt-0.5 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>)}
                  </div>
                </div>

                {attention.length > 0 && (
                  <GlanceList label="Let op">
                    {attention.map((a) => <GlanceLine key={a.key} label={a.label} value={a.value} warn={a.warn} />)}
                  </GlanceList>
                )}

                {sleepSaid && sleep && (
                  <GlanceList label="Slaap">
                    <GlanceLine label="Slaap" value={sleepSaid} warn={sleepPatternWarn(sleep)} />
                  </GlanceList>
                )}

                {next && (
                  <GlanceList label="Volgende week">
                    <GlanceLine label="Volgende week" value={next.value} sub={next.sub} />
                  </GlanceList>
                )}

                {hasRows && (
                  <div className="mt-5">
                    <SheetRows>
                      {muscle.proposal && muscle.text && <SheetRow title={muscle.state === 'done' ? 'Toegevoegd' : 'Voorstel'} sub={muscle.text.name} onClick={() => setView('proposal')} sheetFrom />}
                      {weekLogs.length > 0 && <SheetRow title="Je trainingen" sub={`${weekLogs.length} ${weekLogs.length === 1 ? 'training' : 'trainingen'}`} onClick={() => setView('trainings')} sheetFrom />}
                      {intention?.answer && <SheetRow title="Je antwoord deze week" onClick={() => setView('answer')} sheetFrom />}
                    </SheetRows>
                  </div>
                )}

                <SettingsLinkRow page="laat-zien" row="weekterugblik" />
              </>
            )}

            {view === 'proposal' && (
              muscle.proposal && muscle.text ? (
                <div className="mt-4 flex flex-col gap-3" role="group" aria-label={muscle.text.heading}>
                  <div>
                    <p className="font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{muscle.text.name}</p>
                    <p className="mt-0.5 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{muscle.text.where}</p>
                    {muscle.text.forgeName && muscle.state !== 'done' && <p className="mt-0.5 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{muscle.text.forgeName}</p>}
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{muscle.text.how}</p>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{muscle.text.why}</p>
                  {muscle.text.unknown && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{muscle.text.unknown}</p>}
                  {proposalInfo && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{muscle.text.info}</p>}
                  {muscle.state === 'done' ? (
                    <p role="status" className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{muscle.text.done}</p>
                  ) : (
                    <>
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{muscle.text.after}</p>
                      {muscle.state === 'failed' && <p role="status" className="text-xs" style={{ color: 'var(--color-warning)' }}>Opslaan lukte niet op tijd. Probeer het nog eens; hij komt er hoogstens één keer in.</p>}
                      <div className="mt-1 flex gap-3">
                        <SecondaryButton disabled={muscle.state === 'busy'} onClick={decline} className="min-h-[52px]">Liever niet</SecondaryButton>
                        <PrimaryButton disabled={muscle.state === 'busy'} onClick={() => void muscle.accept()} fullWidth={false}>Akkoord</PrimaryButton>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <p className="mt-4 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Er staat geen voorstel meer open.</p>
              )
            )}

            {view === 'trainings' && (
              <div className="mt-4">
                {sports.length > 0 && <p className="mb-3 font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{sports.join(' · ')}</p>}
                <SheetRows label="Je trainingen">
                  {weekLogs.map((l) => (
                    <SheetRow
                      key={l.id}
                      title={templateById.get(l.templateId)?.name ?? l.templateId}
                      sub={`${formatShortDayNL(l.completedDate)} · ${formatHoursMinutesNL(l.durationMinutes)}${l.rpe !== undefined ? ` · zwaarte ${l.rpe} van 10` : ''}`}
                      onClick={() => setPicked(l)} sheetFrom
                    />
                  ))}
                </SheetRows>
              </div>
            )}

            {view === 'answer' && intention?.answer && (
              <div className="mt-4">
                {intention.question && <p className="mb-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{intention.question}</p>}
                <blockquote className="border-l-2 pl-3 text-sm italic leading-relaxed" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>{intention.answer}</blockquote>
              </div>
            )}
          </Card>
        </div>
      </div>
      {picked && <LogView log={picked} templateName={templateById.get(picked.templateId)?.name ?? picked.templateId} onClose={() => setPicked(null)} />}
    </Portal>
  );
}
