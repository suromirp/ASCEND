import { useEffect, useRef, useState } from 'react';
import { ruleRecord } from '../../../data/scheduleRules';
import { climbGoalOf, twoGoals } from '../../../engine/today/why/whyMore';
import { templateSport } from '../../../engine/history/sports';
import type { WhyOfTraining } from '../../../engine/today/why/whyOfSession';
import type { WhyQuestion } from '../../../engine/today/why/whyTraining';
import { useAppData } from '../../../state/AppDataContext';
import { whyText as text } from '../../../text/why';
import { todayISO, weekdayLongNL } from '../../../utils/dates';
import { useBackToClose } from '../../../utils/useBackToClose';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Icon } from '../../core/icons';
import { Portal } from '../../core/Portal';
import { StatusStrip } from '../../core/StatusStrip';
import { TextButton } from '../../core/TextButton';
import { Card } from '../../core/ui';
import { PeakLegend, PeakMark } from './PeakMark';
import { WhyClimb } from './WhyClimb';
import { WhyGoals } from './WhyGoals';
import { WhyKinds } from './WhyKinds';
import { WhyPictureView } from './WhyPictures';
import { WhySource } from './WhySource';

// A full screen over everything, with its own pages behind it; the back button of the phone goes one page back first.

type Page = 'why' | 'source' | 'kinds' | 'climb' | 'goals';

export function WhyScreen({ why, start, onClose }: { why: WhyOfTraining; start?: WhyQuestion['id']; onClose: () => void }) {
  const { closing, requestClose } = useSheetClose(onClose);
  const { program, templates, plannedSessions, sessionLogs, trainingGoals } = useAppData();
  const [page, setPage] = useState<Page>('why');
  const [chosen, setChosen] = useState(start ?? why.questions[0].id);
  useBackToClose(page !== 'why', () => setPage('why'));
  const scrollRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    titleRef.current?.focus({ preventScroll: true });
  }, [page]);

  const question = why.questions.find((q) => q.id === chosen) ?? why.questions[0];
  const sport = templateSport(why.template);
  const today = todayISO();
  const goals = twoGoals({ goals: trainingGoals, today, sessions: plannedSessions, logs: sessionLogs, templates, program });
  const back = () => (page === 'why' ? requestClose() : setPage('why'));
  const HEAD: Record<Page, [title: string, sub: string]> = {
    why: [why.template.name, `${weekdayLongNL(why.date)}, ${why.minutes} min`],
    source: [question.origin ? text.source.title(question.origin.minutes) : question.ask, ruleRecord(question.rule).sources.length > 0 ? text.source.sub : text.source.subChoice],
    kinds: [text.kinds.title, text.kinds.sub],
    climb: [text.climb.title, text.climb.sub],
    goals: [text.goals.title, text.goals.sub],
  };
  const [title, sub] = HEAD[page];
  const more: { page: Page; label: string }[] = [
    ...(sport === 'running' ? [{ page: 'kinds' as const, label: text.kinds.open }] : []),
    ...(sport ? [{ page: 'climb' as const, label: text.climb.open }] : []),
    ...(goals ? [{ page: 'goals' as const, label: text.goals.open }] : []),
  ];

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-bar-layer=""
        className={`fixed inset-0 z-[60] flex flex-col bg-bg ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        // Escape taps the layer itself, so it goes one page back like the button.
        onClick={(e) => { if (e.target === e.currentTarget) back(); }}
      >
        <StatusStrip />
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 pt-3" style={{ color: 'var(--color-ink)', paddingBottom: 'calc(var(--edge-bottom) + 32px)' }}>
            <div className="-ml-3 flex items-start">
              <button type="button" onClick={back} aria-label={page === 'why' ? text.close : text.back} className="flex h-11 w-11 shrink-0 items-center justify-center">
                <Icon name="terug" size={22} />
              </button>
              <div key={page} className="mx-step-in min-w-0 flex-1 pt-1.5">
                <h2 ref={titleRef} tabIndex={-1} className="wrap-anywhere text-balance font-display text-[26px] leading-[30px] outline-none">{title}</h2>
                <p className="mt-0.5 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{sub}</p>
              </div>
            </div>
            <div key={`body ${page}`} className="mx-step-in flex flex-col gap-3">
              {page === 'why' && (
                <>
                  <Card className="grid grid-cols-[minmax(0,1fr)]">
                    {/* Every picture lies in the same cell, so the buttons below never move when another one shows. */}
                    {why.questions.map((q) => (
                      <div key={q.id} className="flex flex-col justify-between gap-4 [grid-area:1/1]" style={q === question ? undefined : { visibility: 'hidden' }} aria-hidden={q !== question} aria-live="polite">
                        <div className="flex flex-1 flex-col justify-center"><WhyPictureView picture={q.picture} /></div>
                        <p className="text-base leading-snug">{q.say}</p>
                      </div>
                    ))}
                  </Card>
                  <div className="flex flex-col gap-2">
                    {why.questions.map((q) => {
                      const on = q === question;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setChosen(q.id)}
                          className="flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-2 text-left text-base font-medium transition-colors"
                          style={{ borderColor: on ? 'var(--color-action)' : 'var(--color-card-border)', background: on ? 'var(--color-raised)' : 'var(--color-surface)' }}
                        >
                          <PeakMark mark={q.mark} named />
                          <span className="min-w-0 flex-1">{q.ask}</span>
                        </button>
                      );
                    })}
                  </div>
                  <TextButton icon="verder" className="self-start" onClick={() => setPage('source')}>{text.source.open}</TextButton>
                  {more.length > 0 && (
                    <Card className="!py-1">
                      {more.map((m, i) => (
                        <button key={m.page} type="button" onClick={() => setPage(m.page)} className={`flex min-h-12 w-full items-center justify-between gap-3 text-left text-base ${i > 0 ? 'border-t' : ''}`} style={{ borderColor: 'var(--color-card-border)' }}>
                          {m.label}<span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
                        </button>
                      ))}
                    </Card>
                  )}
                </>
              )}
              {page === 'source' && <WhySource question={question} />}
              {page === 'kinds' && <WhyKinds date={why.date} sessions={plannedSessions} logs={sessionLogs} templates={templates} today={today} />}
              {page === 'climb' && <WhyClimb start={climbGoalOf(trainingGoals, today, sport === 'hiking')} />}
              {page === 'goals' && goals && <WhyGoals data={goals} />}
              <div className="mt-2"><PeakLegend /></div>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}
