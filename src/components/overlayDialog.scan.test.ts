// I-175 (Lookout, 28 november): het blad Rustiger instap stond als twee dialogen in de DOM. useOverlayA11y zette
// role="dialog" op de achtergrond terwijl het blad erin (FirstAdviceHost, SheetFrame en andere) al een eigen
// role="dialog" heeft. Nagespeeld in Chromium met de nagemaakte stand vakantie op 16 november: 2 dialogen, na
// het herstel 1. Deze test bewaakt dat de achtergrond de rol alleen krijgt als het blad er zelf geen heeft.
import { describe, expect, it } from 'vitest';
import src from './useOverlayA11y.ts?raw';

describe('één dialoog per blad', () => {
  it('de achtergrond krijgt role="dialog" alleen zonder eigen dialoog erin', () => {
    const guard = src.indexOf(`if (!el.querySelector('[role="dialog"]'))`);
    const set = src.indexOf(`el.setAttribute('role', 'dialog')`);
    expect(guard).toBeGreaterThan(-1);
    expect(set).toBeGreaterThan(guard);
    expect(src.match(/setAttribute\('role', 'dialog'\)/g)).toHaveLength(1);
  });
});
