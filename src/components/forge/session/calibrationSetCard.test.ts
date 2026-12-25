import { describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { CalibrationNotice } from './CalibrationNotice';

// The card has a way to the setting, only in the state open.
type Phase = 'open' | 'added' | 'gone';
interface Found { label: string; onClick?: () => void }
const tree = (phase: Phase, onSettings: () => void): ReactElement =>
  CalibrationNotice({ name: 'Barbell Bench Press', phase, onAccept: async () => undefined, onLater: () => undefined, onSettings }) as ReactElement;

function buttons(node: ReactNode, out: Found[] = []): Found[] {
  if (Array.isArray(node)) { node.forEach((n) => buttons(n, out)); return out; }
  if (!node || typeof node !== 'object') return out;
  const el = node as ReactElement<{ children?: ReactNode; onClick?: () => void }>;
  if (typeof el.props.onClick === 'function') out.push({ label: ([] as ReactNode[]).concat(el.props.children ?? '').join(''), onClick: el.props.onClick });
  buttons(el.props.children, out);
  return out;
}

describe('CalibrationNotice, the way to the setting', () => {
  it('is only in the open state, next to Niet nu and Akkoord, and calls the jump', () => {
    const jump = vi.fn();
    const open = buttons(tree('open', jump));
    expect(open.map((b) => b.label)).toEqual(['Niet nu', 'Akkoord', 'IJkset aanpassen']);
    open[2].onClick?.();
    expect(jump).toHaveBeenCalledTimes(1);
    expect(buttons(tree('added', jump))).toEqual([]);
    expect(buttons(tree('gone', jump))).toEqual([]);
  });

  it('the card has one mint accent: Akkoord; heading and Niet nu are muted', () => {
    const src = Object.values(import.meta.glob<string>('./CalibrationNotice.tsx', { query: '?raw', import: 'default', eager: true }))[0] ?? '';
    const code = src.split('\n').filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('{/*') && !l.trim().startsWith('per scherm')).join('\n');
    expect(code).toContain('<Eyebrow tone="var(--color-ink-dim)">IJkset</Eyebrow>');
    expect(code).toContain('<TextButton tone="dim" onClick={onLater}>Niet nu</TextButton>');
    expect(code.match(/SecondaryButton onClick/g)).toHaveLength(1);
    expect(code).not.toMatch(/tone="action"/);
  });

  it('ForgeWorkout closes first, jumps to the row in Forge and remembers the way back', () => {
    const src = Object.values(import.meta.glob<string>('./forgeWorkout/calibrationProposal.ts', { query: '?raw', import: 'default', eager: true }))[0] ?? '';
    expect(src).not.toBe('');
    const jump = "jumpRoute('forge', { jumpTo: 'forge-ijkset', openSheet: true })";
    expect(src).toContain(jump);
    expect(src.indexOf('onClose();')).toBeGreaterThan(-1);
    expect(src.indexOf(jump)).toBeGreaterThan(src.indexOf('rememberTrainingReturn({'));
    expect(src.indexOf(jump)).toBeGreaterThan(src.lastIndexOf('onClose();', src.indexOf(jump)));
  });
});
