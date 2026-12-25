import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { draftKey, saveDraft } from '../../../utils/loggerDraft';

// Weather, hills and clothing are markers here: only whether the screen shows them is tested.
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../weather/WeatherLine', () => ({ WeatherLine: () => createElement('i', null, 'merk-weer') }));
vi.mock('../../route/HillsNearbyLine', () => ({ HillsNearbyLine: () => createElement('i', null, 'merk-heuvels') }));
vi.mock('../../weather/ClothingAdvice', () => ({ ClothingAdvice: () => createElement('i', null, 'merk-kleding') }));
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ logSession: async () => true, reportStorageError: () => undefined, settings: {}, weather: {}, sessionLogs: [], strengthExternal: false, templates: [], plannedSessions: [] }),
}));

const { ExerciseLogger } = await import('./ExerciseLogger');
const { templates, program } = buildDefaultProgramData();
const bike = templates.find((t) => t.id === 'tpl_bike')!;
// Recovery has a guide and no workout for a watch.
const rest = templates.find((t) => t.id === 'tpl_herstel')!;
const TODAY = '2026-11-12';

const store = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
  store.clear();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const render = (extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ExerciseLogger, { template: bike, scheduledDate: TODAY, program, onClose: () => undefined, ...extra })));

describe('the old training screen: weather, hills and clothing only outdoors', () => {
  it('outdoors (no place chosen counts as outdoors): all three', () => {
    const html = render();
    for (const mark of ['merk-weer', 'merk-heuvels', 'merk-kleding']) expect(html).toContain(mark);
  });

  it('indoors (on the bike trainer): none of the three', () => {
    saveDraft(draftKey('tpl_bike', undefined, TODAY), { modalityKey: 'bike_indoor', guidanceMode: 'ascend_guided' });
    const html = render();
    for (const mark of ['merk-weer', 'merk-heuvels', 'merk-kleding']) expect(html).not.toContain(mark);
  });
});

describe('the old training screen: the buttons at the bottom', () => {
  it('Waarom deze training next to Gedaan, invullen: the main button keeps its line, the other takes the rest', () => {
    const html = render({ template: rest });
    const why = html.match(/<button[^>]*>Waarom deze training<\/button>/)?.[0] ?? '';
    expect(why).not.toBe('');
    // It shares the space and may wrap at 360 px.
    expect(why).not.toContain('flex-none');
    expect(why).toContain('leading-tight');
    expect(html).toMatch(/<div class="flex min-w-max flex-1"><button[^>]*mx-primary[^>]*>.*Gedaan, invullen/);
    expect(html).not.toContain('>Uitleg<');
  });

  it('looking ahead: Waarom deze training and Sluiten, no form', () => {
    const html = render({ template: rest, preview: true });
    expect(html).toMatch(/>Waarom deze training<\/button>/);
    expect(html).toContain('>Sluiten<');
    expect(html).not.toContain('Gedaan, invullen');
  });

  it('with a workout for your watch: the button Horloge grows the sheet out of itself, the i is called Waarom deze training', () => {
    const html = render();
    expect(html).toMatch(/<div class="flex flex-none" data-sheet-from=""><button[^>]*>Horloge<\/button><\/div>/);
    expect(html).toContain('aria-label="Waarom deze training"');
    expect(html).not.toContain('>Info<');
    expect(html).not.toContain('>Waarom deze training</button>');
  });
});
