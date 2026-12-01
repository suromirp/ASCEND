import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AddExtraButton } from './ExtraSheets';
import { sessionExtrasOf } from './forgeDraft';

vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));

// I-237: een oefening erbij, alleen in deze sessie. Het concept draagt de lijst, zodat hij herladen overleeft.
const raw = import.meta.glob<string>(['./ForgeWorkout.tsx', './useForgeDraft.ts', './ForgeSheets.tsx'], { query: '?raw', import: 'default', eager: true });

describe('oefening erbij in Forge', () => {
  it('het concept: alleen bekende oefeningen, zonder veld geen', () => {
    expect(sessionExtrasOf(undefined)).toEqual([]);
    expect(sessionExtrasOf({})).toEqual([]);
    expect(sessionExtrasOf({ extra: ['plank', 'bestaat-niet', 'plank'] })).toEqual(['plank']);
  });

  it('het concept bewaart de lijst en Forge plant hem bij het openen achter de training', () => {
    expect(raw['./useForgeDraft.ts']).toContain('...(extra.length > 0 ? { extra: [...extra] } : {})');
    expect(raw['./ForgeWorkout.tsx']).toContain('planWorkout([...slots, ...extraSlots], ctx)');
    expect(raw['./ForgeWorkout.tsx']).toContain('extra: sessionExtras });');
  });

  it('de vraag komt pas na een gelukt log, en het plan verandert alleen bij Ja', () => {
    const src = raw['./ForgeSheets.tsx'];
    expect(src.indexOf('if (saved) {')).toBeLessThan(src.indexOf('moreQuestion(workout'));
    expect(src).toContain('onYes={() => updateSettings({ strengthModel: withMoreAccepted(');
  });

  it('de knop: pictogram en één woord, tikdoel 44 px, zonder hoofdletters', () => {
    const html = renderToStaticMarkup(createElement(AddExtraButton, { onClick: () => undefined }));
    expect(html).toContain('min-h-[44px]');
    expect(html).toContain('Oefening');
    expect(html).not.toContain('uppercase');
  });
});
