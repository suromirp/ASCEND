import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { restartWorkoutLine } from '../../engine/lightWeek';
import { ForgeIntro } from './ForgeIntro';

// Rustig terug beginnen bovenaan de training (Krachtblok-wizard fase 6, R47): de regel in ijsblauw, en Stoppen
// alleen als de training die knop meegeeft (niets afgevinkt, niet alleen kijken).
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ settings: { strengthModel: {} } }) }));

const render = (restartStop?: { busy: boolean; note?: string; stop: () => Promise<void> }) => renderToStaticMarkup(createElement(ForgeIntro, {
  templateId: 'kracht_a', date: '2026-12-09', preview: false, readOnly: false, mountainNotice: false, stepNotice: false, capLine: undefined,
  lightLine: restartWorkoutLine(0.5), ...(restartStop ? { restartStop } : {}), legLine: undefined, legPanel: null,
}));

describe('Rustig terug bovenaan de training', () => {
  it('de regel in ijsblauw met Stoppen eronder', () => {
    const html = render({ busy: false, stop: async () => undefined });
    expect(html).toContain('Rustig terug: de helft van je sets.');
    expect(html).toContain('var(--color-status)');
    expect(html).toContain('Stoppen met rustig terug');
  });

  it('zonder knop alleen de regel; bezig en een fout zichtbaar', () => {
    expect(render()).not.toContain('Stoppen met rustig terug');
    expect(render({ busy: true, stop: async () => undefined })).toContain('Bezig…');
    const html = render({ busy: false, note: 'Opslaan lukte niet. Er is niets veranderd.', stop: async () => undefined });
    expect(html).toContain('role="alert"');
    expect(html).toContain('var(--color-warning)');
  });
});
