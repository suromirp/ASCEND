import { useRef } from 'react';
import type { SkillStepView } from '../../engine/goalReadinessFor';
import { formatDayMonthNL } from '../../utils/dates';
import { Icon } from '../icons';
import { StatusPill } from '../ui';
import { TextButton } from '../TextButton';
import { Sheet } from '../settings/Sheet';

// Het blad van één ladder: wat eerder op de kaart stond. De stappen bij naam (gehaald met de dag), het werk met de toets
// en de ene regel. Weghalen woont hier; het voorstel daarvoor opent pas als dit blad dicht is.

const MARK = { cleared: 'vinkje', current: 'vandaagStip', ahead: 'gepland' } as const;

export function LadderSheet({ eyebrow, title, steps, work, line, removeLabel, onRemove, onClose }: {
  eyebrow: string;
  title: string;
  steps: readonly SkillStepView[];
  work: string;
  line: string;
  removeLabel: string;
  onRemove: () => void;
  onClose: () => void;
}) {
  const dim = { color: 'var(--color-ink-dim)' };
  const removing = useRef(false);
  return (
    <Sheet eyebrow={eyebrow} title={title} onClose={() => { onClose(); if (removing.current) onRemove(); }}>
      {(close) => (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{work}</p>
            <p className="text-sm leading-relaxed" style={dim}>{line}</p>
          </div>
          <ol className="flex flex-col" aria-label={`Ladder ${title}`}>
            {steps.map((s, i) => {
              const color = s.status === 'cleared' ? 'var(--color-progress)' : s.status === 'current' ? 'var(--color-ink)' : 'var(--color-ink-dim)';
              return (
                <li key={s.step} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className="mt-2.5 flex h-7 w-7 items-center justify-center rounded-full border" style={{ borderColor: color, color }}>
                      <Icon name={MARK[s.status]} size={16} />
                    </span>
                    {i < steps.length - 1 && <span className="mt-1 w-px flex-1" style={{ background: 'var(--color-card-border)', minHeight: '8px' }} />}
                  </div>
                  <div className="flex min-h-[44px] min-w-0 flex-1 flex-col justify-center py-1.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm tabular-nums" style={{ color: s.status === 'ahead' ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>
                        {s.step}. {s.name}
                      </span>
                      {s.target && <StatusPill tone="neutral">Doelstap</StatusPill>}
                    </span>
                    {s.status === 'cleared' && s.clearedDate && <span className="text-xs tabular-nums" style={dim}>gehaald op {formatDayMonthNL(s.clearedDate)}</span>}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="-mb-2 flex justify-start">
            <TextButton tone="dim" onClick={() => { removing.current = true; close(); }}>{removeLabel}</TextButton>
          </div>
        </div>
      )}
    </Sheet>
  );
}
