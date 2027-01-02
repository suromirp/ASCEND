import { useState } from 'react';
import { formatDateNL, weekdayLongNL } from '../../utils/dates';
import type { FeverTraining } from '../../engine/body/feverMove';
import { coachText } from '../../text/coach';
import { Icon, type IconName } from '../core/icons';
import { TextButton } from '../core/TextButton';
import { TodaySheet } from '../today/yourDay/TodaySheet';

const SOURCE_URL = 'https://pubmed.ncbi.nlm.nih.gov/35863871/';
const REASONS: { icon: IconName; key: 'heart' | 'worse' }[] = [{ icon: 'hartslag', key: 'heart' }, { icon: 'gedaald', key: 'worse' }];

const dayOf = (iso: string) => `${weekdayLongNL(iso)} ${formatDateNL(iso)}`;

/** Why you do not train with a fever, and where your training goes. */
export function FeverWhy({ training }: { training?: FeverTraining }) {
  const text = coachText.illness.fever;
  return (
    <div className="mt-4 flex flex-col gap-4">
      {REASONS.map(({ icon, key }) => (
        <div key={key} className="flex items-start gap-3">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: 'color-mix(in srgb, var(--color-status) 16%, transparent)', color: 'var(--color-status)' }}>
            <Icon name={icon} size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{text[key].title}</span>
            <span className="mt-0.5 block text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text[key].body}</span>
          </span>
        </div>
      ))}
      {training && (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>
          {training.kind === 'move' ? text.moves(training.name, dayOf(training.to)) : text.again(training.name, dayOf(training.to))}
        </p>
      )}
      <div>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{coachText.illness.doctor}</p>
        <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs underline underline-offset-2" style={{ color: 'var(--color-ink-dim)' }}>
          {text.source}<Icon name="buiten" size={14} />
        </a>
      </div>
    </div>
  );
}

/** The same reasons later on, from the card that says you are ill. */
export function FeverWhyButton() {
  const [open, setOpen] = useState(false);
  const text = coachText.illness.fever;
  return (
    <>
      <TextButton onClick={() => setOpen(true)} className="self-start text-left">{text.ask}</TextButton>
      {open && <TodaySheet eyebrow={text.eyebrow} title={text.title} onClose={() => setOpen(false)}><FeverWhy /></TodaySheet>}
    </>
  );
}
