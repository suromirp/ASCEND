import { useState } from 'react';
import { markOf, ruleRecord } from '../../../data/scheduleRules';
import { weekPlan } from '../../../engine/week/dayPlan';
import { changeLines, dayGuide, GUIDE } from '../../../engine/week/trainingDays';
import { useAppData } from '../../../state/AppDataContext';
import { settingsText } from '../../../text/settings';
import { trainingDaysText } from '../../../text/trainingDays';
import { whyText } from '../../../text/why';
import { addDays, todayISO } from '../../../utils/dates';
import { Icon } from '../../core/icons';
import { PrimaryButton } from '../../core/ui';
import { WeekdayPicker } from '../../planning/start/WeekdayPicker';
import { PeakLegend, PeakMark } from '../../today/why/PeakMark';
import { WeekStrip } from '../../today/yourDay/WeekStrip';
import { Sheet } from '../Sheet';
import { useTrainingDays } from './useTrainingDays';

// A Monday far from now, because the picture is an ordinary week and no week of the plan.
const MONDAY = '2026-01-05';

function OrdinaryWeek({ title, days }: { title?: string; days: Record<string, number> }) {
  const { templateById } = useAppData();
  const sessions = Object.entries(days).filter(([id]) => templateById.get(id)?.type !== 'recovery')
    .map(([templateId, day], order) => ({ id: templateId, templateId, scheduledDate: addDays(MONDAY, day - 1), weekStartDate: MONDAY, status: 'planned' as const, order }));
  return (
    <div>
      {title && <p className="mb-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{title}</p>}
      <WeekStrip plain today="" plan={weekPlan({ weekStart: MONDAY, sessions, logs: [], templateById, today: MONDAY })} emptyKind={() => 'rest'} />
    </div>
  );
}

function GuideRow({ rule, title, aim, value, good }: { rule: 'emptyDays' | 'daysInRow' | 'betweenHeavy'; title: string; aim: string; value: number; good: boolean }) {
  const [open, setOpen] = useState(false);
  const source = ruleRecord(rule).sources.at(0);
  const { said, unknown } = whyText.rules[rule];
  return (
    <li className="border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left">
        <span style={{ color: 'var(--color-ink)' }}><PeakMark mark={markOf(rule)} named /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{title}</span>
          <span className="flex items-center gap-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
            {!good && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
            {good ? aim : `${aim}, ${trainingDaysText.guide.allowed}`}
          </span>
        </span>
        <span className="text-xl font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{value}</span>
      </button>
      {open && (
        <div className="pb-3 pl-8">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{said}</p>
          {source && <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{`${whyText.source.unknown}: ${unknown}`}</p>}
          {source && (
            <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs underline underline-offset-2" style={{ color: 'var(--color-ink-dim)' }}>
              {`${whyText.source.read}, ${source.label}`}<Icon name="buiten" size={14} />
            </a>
          )}
        </div>
      )}
    </li>
  );
}

/** Your training days: tap them, see the week they give and what your rest thinks of it, then a proposal. */
export function TrainingDaysSheet({ onClose }: { onClose: () => void }) {
  const text = trainingDaysText;
  const { templates } = useAppData();
  const { days: stored, week, changeFor, propose, busy, note, sheet } = useTrainingDays();
  const [days, setDays] = useState(stored);
  const same = days.join() === stored.join();
  const change = same ? undefined : changeFor(days);
  const shown = same ? week : change?.shape.days;
  const guide = shown && dayGuide(shown, templates);
  const names = (ids: string[]) => ids.map((id) => templates.find((t) => t.id === id)?.name ?? id).join(', ');
  const say = { goes: () => text.goes(names(change?.removed ?? [])), comes: () => text.comes(names(change?.added ?? [])), oneLeft: () => text.oneLeft, tight: () => text.tight, loose: () => text.loose };
  const lines = !shown ? [text.tooFew] : change ? changeLines(change, week).map((l) => say[l]()) : [];
  return (
    <>
      <Sheet eyebrow={settingsText.groups.week} title={text.title} line={text.line} onClose={onClose}>
        {(close) => (
        <div className="flex flex-col gap-4">
          <WeekdayPicker label={text.group} days={days} today={todayISO()} onChange={setDays} />
          <div className="flex flex-col gap-3 rounded-2xl border p-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}>
            <OrdinaryWeek title={same ? undefined : text.now} days={week} />
            {!same && shown && <OrdinaryWeek title={text.then} days={shown} />}
            <div role="status" className="flex flex-col gap-1 empty:hidden">
              {lines.map((l) => <p key={l} className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{l}</p>)}
            </div>
          </div>
          {guide && (
            <ul className="rounded-2xl border px-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}>
              <GuideRow rule="emptyDays" title={text.guide.empty} aim={text.guide.emptyAim(GUIDE.empty)} value={guide.empty} good={guide.empty >= GUIDE.empty} />
              <GuideRow rule="daysInRow" title={text.guide.inRow} aim={text.guide.inRowAim(GUIDE.inRow)} value={guide.inRow} good={guide.inRow <= GUIDE.inRow} />
              {guide.between !== undefined && <GuideRow rule="betweenHeavy" title={text.guide.between} aim={text.guide.betweenAim(GUIDE.between)} value={guide.between} good={guide.between >= GUIDE.between} />}
            </ul>
          )}
          <PeakLegend />
          {note && <p className="text-sm leading-relaxed" role="status" style={{ color: 'var(--color-ink)' }}>{note}</p>}
          {!same && (
            <div>
              <PrimaryButton disabled={busy || !change} onClick={() => { if (change) void propose(change, close); }}>{busy ? text.busy : text.show}</PrimaryButton>
              <p className="mt-2 text-center text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.after}</p>
            </div>
          )}
        </div>
        )}
      </Sheet>
      {sheet}
    </>
  );
}
