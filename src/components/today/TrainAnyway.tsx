// "Toch trainen" on an empty day: pick a training of the coming days and see your week after it before you agree.

import { useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useEmptyDays } from '../../state/usePublicHolidays';
import { REST_DAY_COPY } from '../../data/restDayCopy';
import { afterProposal, trainAnywayOptions, type TrainAnywayOption } from '../../engine/today/trainAnyway';
import { restDayFollowAfterMove } from '../../engine/week/restDayFollows';
import { plannedRowMinutes } from '../../engine/week/weekRow';
import { weekPlan } from '../../engine/week/dayPlan';
import { weekText } from '../../text/week';
import { mondayOfWeek, todayISO, weekdayLongNL } from '../../utils/dates';
import { applyOrTeller } from '../core/scheduleOrTell';
import { PrimaryButton, SecondaryButton } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { AdHocLogFlow } from '../history/AdHocLogSheet';
import { SportDisc } from '../history/SportDisc';
import { TodaySheet } from './yourDay/TodaySheet';
import { WeekStrip } from './yourDay/WeekStrip';

function useTrainAnyway(): TrainAnywayOption[] {
  const { plannedSessions, sessionLogs, templateById, settings, program, moveContext, moveSession, legsCloseAt } = useAppData();
  const today = todayISO();
  return useMemo(
    () => (program && program.startDate > today ? [] : trainAnywayOptions({
      today, sessions: plannedSessions, logs: sessionLogs, templateById, context: moveContext(), propose: moveSession, legsClose: legsCloseAt,
      restFollow: (move) => (settings.restDayFollows === false ? undefined : restDayFollowAfterMove(move, { sessions: plannedSessions, templateById, logs: sessionLogs, today, leave: settings.leavePeriods, restTitle: REST_DAY_COPY[settings.restDayMode ?? 'rest'].title })),
    })),
    [today, program, plannedSessions, sessionLogs, templateById, settings.leavePeriods, settings.restDayFollows, settings.restDayMode, moveContext, moveSession, legsCloseAt],
  );
}

function TrainAnywaySheet({ options, live, onOther, onClose }: { options: TrainAnywayOption[]; live: TrainAnywayOption[]; onOther: () => void; onClose: () => void }) {
  const { plannedSessions, sessionLogs, templateById, settings, program, applyProposal, showFailure, refresh } = useAppData();
  const today = todayISO();
  const emptyKind = useEmptyDays(settings, today);
  const [pickedId, setPickedId] = useState(options[0]?.session.id);
  // What follows runs when this sheet is gone, so that two sheets never stand over each other.
  const after = useRef<(() => void) | undefined>(undefined);
  const text = weekText.trainAnyway;
  const choice = options.find((o) => o.session.id === pickedId);
  return (
    <TodaySheet eyebrow={text.today} title={text.title} onClose={() => (after.current ?? onClose)()}>
      {(close) => {
        const then = (action: () => void) => () => { after.current = action; close(); };
        return (
          <div className="flex flex-col gap-4">
            <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{text.intro}</p>
              <div className="flex flex-col gap-2" role="radiogroup" aria-label={text.title}>
                {options.map((o, i) => {
                  const on = o.session.id === pickedId;
                  return (
                    <div key={o.session.id} className="rounded-xl border" style={{ borderColor: on ? 'var(--color-ink)' : 'var(--color-card-border)', background: on ? 'var(--color-raised)' : 'transparent' }}>
                      <button type="button" role="radio" aria-checked={on} onClick={() => setPickedId(o.session.id)} className="flex min-h-[56px] w-full items-center gap-3 px-3 py-2 text-left active:opacity-70">
                        <SportDisc template={o.template} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{o.template.name}</span>
                          <span className="block text-[13px] leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{text.from(plannedRowMinutes(o.session, o.template, program), weekdayLongNL(o.session.scheduledDate))}</span>
                        </span>
                      </button>
                      {on && (
                        <div className="flex flex-col gap-2 px-3 pb-3">
                          <WeekStrip plain plan={weekPlan({ weekStart: mondayOfWeek(today), sessions: afterProposal(plannedSessions, o.proposal), logs: sessionLogs, templateById, today, illness: settings.illnessEpisodes })} today={today} emptyKind={emptyKind} />
                          <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{i === 0 && options.length > 1 ? `${text.best} ` : ''}{o.line}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            {choice && <PrimaryButton onClick={then(() => {
              onClose();
              // Done or moved in the meantime, for example by the watch: then the old proposal no longer holds.
              if (live.some((o) => o.session.id === choice.session.id)) void applyOrTeller(applyProposal, showFailure, refresh)(choice.proposal);
              else showFailure(weekText.failed, weekText.changedMeanwhile);
            })}>{text.place}</PrimaryButton>}
            <div className="-my-1 flex flex-wrap items-center justify-between gap-x-3">
              <TextButton tone="dim" onClick={then(onOther)}>{text.other}</TextButton>
              <TextButton tone="dim" onClick={close}>{text.notNow}</TextButton>
            </div>
          </div>
        );
      }}
    </TodaySheet>
  );
}

/** The sheet, or at once the log of a training that was not planned when nothing fits today. */
export function TrainAnywayFlow({ onClose }: { onClose: () => void }) {
  const { templates, program } = useAppData();
  const options = useTrainAnyway();
  // What fitted at the moment of tapping: after the move there may be nothing left, and the sheet must not change then.
  const [shown] = useState(options);
  const [other, setOther] = useState(shown.length === 0);
  if (other) return <AdHocLogFlow templates={templates} program={program} date={todayISO()} onClose={onClose} />;
  return <TrainAnywaySheet options={shown} live={options} onOther={() => setOther(true)} onClose={onClose} />;
}

/** Only when something fits today. */
export function TrainAnywayButton() {
  const options = useTrainAnyway();
  const [open, setOpen] = useState(false);
  return (
    <>
      {options.length > 0 && <SecondaryButton tone="ink" onClick={() => setOpen(true)}>{weekText.trainAnyway.title}</SecondaryButton>}
      {open && <TrainAnywayFlow onClose={() => setOpen(false)} />}
    </>
  );
}
