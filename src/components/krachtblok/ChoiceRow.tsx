// ASCEND: een rij waar je er één van kiest (stap 1 en 2 van de Krachtblok-pagina). De gekozen rij is stil: rand in
// control-border, vet en een vinkje, nooit mint (het ene mint accent is Volgende). Een rij die niet kan staat uit, met
// de reden in de rij zelf.
import type { ReactNode } from 'react';
import { Icon } from '../icons';

export function ChoiceRow({ title, sub, detail, selected, disabled, onClick, advice }: {
  title: string;
  sub?: string;
  // Een tweede, stille regel onder sub (wat de keuze doet).
  detail?: string;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  // "Het advies" voor de titel.
  advice?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-[56px] w-full items-center gap-3 border-t px-4 py-2 text-left first:border-t-0 disabled:opacity-40"
      style={{ borderColor: 'var(--color-card-border)', background: selected ? 'var(--color-track)' : undefined }}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-base leading-snug" style={{ color: 'var(--color-ink)', fontWeight: selected ? 600 : 400 }}>
          {title}
          {advice && <span className="ml-2 text-xs font-normal" style={{ color: 'var(--color-ink-dim)' }}>Het advies</span>}
        </span>
        {sub && <span className="mt-0.5 block text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{sub}</span>}
        {detail && <span className="mt-1 block text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{detail}</span>}
      </span>
      <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink)' }}>
        {selected ? <Icon name="vinkje" size={18} /> : null}
      </span>
    </button>
  );
}

// De rijen samen in één kaart, zoals SheetRows maar als keuzelijst voor schermlezers.
export function ChoiceRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label} className="overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }}>
      {children}
    </div>
  );
}
