import type { ReactNode } from 'react';
import { Card, Eyebrow, PrimaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import type { TomorrowLine } from './useDayTaps';
import { CheckGlyph, ValleyLines } from './glyphs';

// "Morgen: ..." opens that training when there is one to open; a rest day is only text.
function Tomorrow({ line: { text, open }, className = '' }: { line: TomorrowLine; className?: string }) {
  if (!open) return <p className={`text-balance text-[13px] ${className}`} style={{ color: 'var(--color-ink-dim)' }}>{text}</p>;
  return <TextButton tone="dim" icon="verder" onClick={open} data-sheet-from="" className={`text-balance text-left ${className}`}>{text.replace(/(\d) min/g, '$1\u00a0min')}</TextButton>;
}

// On a day without a training this is the mission card of the screen, so it is the only one with contour lines.
export function QuietDayCard({
  title,
  body,
  detail,
  doneLabel,
  onDone,
  linkLabel,
  onLink,
  tomorrow,
  action,
}: {
  title: string;
  body: string;
  // A second sentence, for example what a recovery day means.
  detail?: string;
  // Only on a recovery day: one tap ticks it off.
  doneLabel?: string;
  onDone?: () => void;
  // The one quiet action, such as "Toch gewandeld?".
  linkLabel?: string;
  onLink?: () => void;
  // Such as "Morgen: duurloop, 40 min".
  tomorrow?: TomorrowLine;
  // A button under the card, such as "Toch trainen".
  action?: ReactNode;
}) {
  return (
    <section
      className="topo-mission relative flex flex-col gap-3 overflow-hidden rounded-2xl border p-4"
      style={{ backgroundColor: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
      aria-label="Vandaag"
    >
      <Eyebrow>Vandaag</Eyebrow>
      <h2 className="font-display text-[28px] leading-tight" style={{ color: 'var(--color-ink)' }}>{title}</h2>
      <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{body}</p>
      {detail && <p className="text-[13px] leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{detail}</p>}
      <div className="my-1"><ValleyLines /></div>
      {doneLabel && onDone && <PrimaryButton onClick={onDone}>{doneLabel}</PrimaryButton>}
      {action}
      {(linkLabel || tomorrow) && (
        <div className="-mb-1 flex flex-wrap items-center justify-between gap-x-3">
          {linkLabel && onLink ? (
            <button onClick={onLink} className="inline-flex min-h-[44px] items-center whitespace-nowrap text-sm font-medium" style={{ color: 'var(--color-ink-dim)' }}>{linkLabel}</button>
          ) : <span />}
          {tomorrow && <Tomorrow line={tomorrow} className={tomorrow.open && !linkLabel ? '-mt-2 -mb-2' : ''} />}
        </div>
      )}
    </section>
  );
}

// After ticking off, the mission becomes small. The moment itself, right after "Gedaan", is another screen.
export function DoneTodayCard({ title, line, tomorrow, children }: { title: string; line: string; tomorrow?: TomorrowLine; children?: ReactNode }) {
  return (
    <Card className="flex items-start gap-3">
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border"
        style={{ borderColor: 'var(--color-action)', color: 'var(--color-action)' }}
        aria-hidden="true"
      >
        <CheckGlyph size={22} draw />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{title}</h2>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>
        {tomorrow && <Tomorrow line={tomorrow} className={tomorrow.open ? '-mb-2' : 'mt-2'} />}
        {children}
      </div>
    </Card>
  );
}
