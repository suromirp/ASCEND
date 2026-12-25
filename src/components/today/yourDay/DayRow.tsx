import { Fragment, useState, type ReactNode } from 'react';
import { Eyebrow } from '../../core/ui';
import { arrangeYourDay, moreRowText, type YourDayItem } from '../../../engine/today/yourDay';
import { TodaySheet } from './TodaySheet';
import type { IconName } from '../../core/icons';
import type { SessionTemplate } from '../../../models/training';
import { blockReviewText } from '../../../text/blockReview';
import { creatineText } from '../../../text/creatine';
import { IconDisc, SportDisc } from '../../history/SportDisc';
import { ChevronGlyph } from './glyphs';

export type DayRowState = 'todo' | 'now' | 'done' | 'skipped';

export type YourDayEntry = YourDayItem & { node: ReactNode };

const LIST_CLASS = 'overflow-hidden rounded-2xl border';
const LIST_STYLE = { background: 'var(--color-card)', borderColor: 'var(--color-card-border)' };

// The creatine reminder where no notification can come: nothing to tap and nothing to tick off.
export function CreatineRow({ line }: { line: string }) {
  return (
    <li className="flex min-h-[56px] items-center gap-3 border-t px-3 py-2 first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
      <IconDisc icon="wekker" tone="neutral" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{creatineText.title}</span>
        <span className="block text-xs leading-4" style={{ color: 'var(--color-ink-dim)' }}>{line}</span>
      </span>
    </li>
  );
}

// A finished strength block, on its way to the review.
export const BlockEndRow = ({ onClick }: { onClick: () => void }) => <DayRow label={blockReviewText.eyebrow} icon="vlag" onClick={onClick}>{blockReviewText.title}</DayRow>;

// At most four rows; the rest is behind a row that opens the whole list.
export function YourDay({ items }: { items: YourDayEntry[] }) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  const { shown, more } = arrangeYourDay(items);
  const moreText = moreRowText(more);
  return (
    <section aria-label="Je dag" data-your-day-rows={shown.length + (more.length > 0 ? 1 : 0)}>
      <div className="mb-2"><Eyebrow>Je dag</Eyebrow></div>
      <ol className={LIST_CLASS} style={LIST_STYLE}>
        {shown.map((i) => <Fragment key={i.key}>{i.node}</Fragment>)}
        {more.length > 0 && (
          <DayRow label={moreText.line} icon="meer" onClick={() => setOpen(true)} sheetFrom>{moreText.title}</DayRow>
        )}
      </ol>
      {open && (
        <TodaySheet eyebrow="Je dag" onClose={() => setOpen(false)}>
          <ol className={LIST_CLASS} style={LIST_STYLE}>
            {[...shown, ...more].map((i) => <Fragment key={i.key}>{i.node}</Fragment>)}
          </ol>
        </TodaySheet>
      )}
    </section>
  );
}

const ICON_BY_LABEL: Record<string, IconName | 'maan'> = {
  Gedaan: 'vinkje',
  Gevoel: 'vandaagStip',
  Gewicht: 'schijf',
  Reis: 'vlag',
  Vraag: 'info',
  Ochtend: 'rekken',
  Avond: 'rekken',
  Rekken: 'rekken',
  Morgen: 'week',
};

export function DayRow({
  label,
  state = 'todo',
  onClick,
  children,
  trailing,
  action,
  chevron = true,
  icon,
  template,
  sheetFrom = false,
  alert = false,
}: {
  // The line below the title, such as "Gedaan" or "Morgen".
  label: string;
  state?: DayRowState;
  onClick: () => void;
  children: ReactNode;
  // Small text beside the label, such as the duration.
  trailing?: ReactNode;
  // An own button to the right of the row, such as a check mark.
  action?: ReactNode;
  chevron?: boolean;
  icon?: IconName | 'maan';
  // A training shows the pictogram of its sport, with a check mark when done.
  template?: SessionTemplate;
  // The sheet that this row opens grows out of it.
  sheetFrom?: boolean;
  // A notice that asks for attention: an amber dot before the arrow.
  alert?: boolean;
}) {
  const shown = icon ?? ICON_BY_LABEL[label] ?? 'gepland';
  const tone = state === 'now' ? 'status' : state === 'done' ? 'progress' : 'neutral';
  return (
    <li className="flex min-h-[56px] items-center border-t first:border-t-0" data-state={state} style={{ borderColor: 'var(--color-card-border)', opacity: state === 'skipped' ? 0.6 : 1 }}>
      <button onClick={onClick} data-sheet-from={sheetFrom ? '' : undefined} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left">
        {template ? <SportDisc template={template} size={40} done={state === 'done'} /> : <IconDisc icon={state === 'done' && shown === 'gepland' ? 'vinkje' : shown} tone={tone} />}
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-snug" style={{ color: state === 'done' || state === 'skipped' ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>{children}</span>
          <span className="block text-xs leading-4" style={{ color: state === 'now' ? 'var(--color-status)' : 'var(--color-ink-dim)' }}>
            {label}
            {trailing && <span className="tabular-nums"> · {trailing}</span>}
          </span>
        </span>
        {alert && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" data-alert-dot="" style={{ background: 'var(--color-warning)' }} />}
        {!action && chevron && <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><ChevronGlyph /></span>}
      </button>
      {action && <span className="pr-1">{action}</span>}
    </li>
  );
}
