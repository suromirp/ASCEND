import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { restartWorkoutLine } from '../../../engine/forge/program/lightWeek';
import { RESTART_STOP } from '../../../engine/forge/program/restartAfterBreak';
import { ForgeIntro } from './ForgeIntro';

// Stopping the calm restart: the line in ice blue, and the button only when the training passes it (nothing ticked,
// not only looking).
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: { strengthModel: {} } }) }));

const render = (restartStop?: { busy: boolean; note?: string; stop: () => Promise<void> }, label = RESTART_STOP) => renderToStaticMarkup(createElement(ForgeIntro, {
  templateId: 'kracht_a', date: '2026-12-09', preview: false, readOnly: false, mountainNotice: false, stepNotice: false, capLine: undefined,
  lightLine: restartWorkoutLine(0.5), ...(restartStop ? { restartStop: { ...restartStop, label } } : {}), legLine: undefined, legPanel: null,
}));

describe('Rustig terug at the top of the training', () => {
  it('the line in ice blue with Stoppen below it', () => {
    const html = render({ busy: false, stop: async () => undefined });
    expect(html).toContain('Rustig terug: de helft van je sets.');
    expect(html).toContain('var(--color-status)');
    expect(html).toContain('Stoppen met rustig terug');
  });

  it('without a button only the line; busy and an error visible', () => {
    expect(render()).not.toContain('Stoppen met rustig terug');
    expect(render({ busy: true, stop: async () => undefined })).toContain('Bezig…');
    const html = render({ busy: false, note: 'Opslaan lukte niet. Er is niets veranderd.', stop: async () => undefined });
    expect(html).toContain('role="alert"');
    expect(html).toContain('var(--color-warning)');
  });
});
