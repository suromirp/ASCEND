import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './icons';

// For actions; a source link to another site stays an underlined <a>.
// `tone`: 'action' is the normal choice, 'dim' is for "Niet nu" and other refusals, 'danger' is for throwing
// something away.
const TONE: Record<'action' | 'ink' | 'dim' | 'danger', string> = {
  action: 'var(--color-action)',
  // Normal text colour: an "Akkoord" beside a mint main button, without a second accent.
  ink: 'var(--color-ink)',
  dim: 'var(--color-ink-dim)',
  danger: 'var(--color-danger-text)',
};

export function TextButton({
  children,
  tone = 'action',
  icon,
  flipped = false,
  size = 'sm',
  className = '',
  style,
  type = 'button',
  ...rest
}: {
  children: ReactNode;
  tone?: keyof typeof TONE;
  // An icon after the text, such as `verder`.
  icon?: IconName;
  // Turns the icon around, for a button that opens and closes something (`omlaag`).
  flipped?: boolean;
  size?: 'xs' | 'sm';
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1 ${size === 'xs' ? 'text-xs' : 'text-sm'} font-medium active:opacity-70 disabled:opacity-40 ${className}`}
      style={{ color: TONE[tone], ...style }}
      {...rest}
    >
      {children}
      {icon && <span className="transition-transform" style={{ transform: flipped ? 'rotate(180deg)' : undefined }}><Icon name={icon} size={16} /></span>}
    </button>
  );
}

// A link to another site that is an action ("Route ernaartoe"): no underline, with an arrow. A source stays an
// underlined link.
export function TextLink({
  children,
  tone = 'action',
  size = 'sm',
  className = '',
  style,
  ...rest
}: {
  children: ReactNode;
  tone?: keyof typeof TONE;
  size?: 'xs' | 'sm';
  className?: string;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children' | 'className'>) {
  return (
    <a
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-[44px] items-center gap-1 ${size === 'xs' ? 'text-xs' : 'text-sm'} font-medium active:opacity-70 ${className}`}
      style={{ color: TONE[tone], ...style }}
      {...rest}
    >
      {children}
      <Icon name="buiten" size={16} />
    </a>
  );
}
