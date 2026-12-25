import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let settings: Record<string, unknown> = {};
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings, updateSettings: async () => undefined, program: null }) }));
vi.mock('../Sheet', () => ({ Sheet: ({ children }: { children: ReactNode | ((close: () => void) => ReactNode) }) => createElement('div', null, typeof children === 'function' ? children(() => undefined) : children) }));

async function render(s: Record<string, unknown>) {
  settings = s;
  const { WeekBudgetSheet } = await import('./WeekBudgetSheet');
  return renderToStaticMarkup(createElement(WeekBudgetSheet, { onClose: () => undefined }));
}

describe('Weekbudget and strength training', () => {
  it('strength on: the stepper Keer kracht per week is there', async () => {
    const html = await render({});
    expect(html).toContain('Keer kracht per week');
    expect(html).not.toContain('Krachttraining staat uit');
  });
  it('strength off: no stepper, but one line that says why', async () => {
    const html = await render({ strengthTraining: false });
    expect(html).not.toContain('Keer kracht per week');
    expect(html).toContain('Krachttraining staat uit');
  });
});
