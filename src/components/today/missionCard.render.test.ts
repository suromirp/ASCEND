import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { missionFacts } from '../../engine/today/missionFacts';
import { buildSessionBrief } from '../../engine/today/sessionBrief';
import { resolveEffectiveFullDuration, setStartBuild } from '../../engine/planning/substitutions';
import { layoutWaves } from '../../engine/planning/programLayout';
import type { Program } from '../../models/program';
import { zoneOfTemplate } from './yourDay/zone';
import missionSrc from './TodayMissionCard.tsx?raw';
import todaySrc from '../../pages/Today.tsx?raw';

// Made-up trainings from the demo program. The watch that ticks off is replayed with the outcome of `missionButton`.
const app = vi.hoisted(() => ({ watchTicks: false, paces: false }));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../forge/session/useForgeSession', () => ({ useSessionPill: () => undefined }));
vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../engine/today/briefing/briefing', async (orig) => {
  const real = await orig<typeof import('../../engine/today/briefing/briefing')>();
  return { ...real, missionButton: (input: Parameters<typeof real.missionButton>[0]) => (app.watchTicks && real.briefingEntry(input.template) ? 'briefing' : 'done') };
});
vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings: { overviews: {} },
    lighterWeekNow: () => undefined,
    advice: [],
    answeredAdviceIds: new Set(),
    sessionLogs: [],
    plannedSessions: [],
    templates: program.templates,
    program: program.program,
    weather: {},
    illnessEpisodes: [],
    trainingGoals: [],
    goalMilestones: [],
    leavePeriods: [],
    journeyTasks: [],
    updateSettings: async () => undefined,
  }),
}));

const program = (() => {
  const data = buildDefaultProgramData();
  return { templates: data.templates, program: data.program };
})();
const TODAY = '2026-11-12';
const tpl = (id: string) => program.templates.find((t) => t.id === id)!;

const { TodayMissionCard } = await import('./TodayMissionCard');
const { QuietDayCard, DoneTodayCard } = await import('./yourDay/QuietDayCard');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  app.watchTicks = false;
});
afterEach(() => {
  vi.useRealTimers();
});

function card(id: string, { quickComplete = false, plan = program.program, ill = false }: { quickComplete?: boolean; plan?: Program; ill?: boolean } = {}) {
  const template = tpl(id);
  const session: PlannedSession = { id: `ps-${id}`, templateId: id, scheduledDate: TODAY, status: 'planned' } as PlannedSession;
  const fullDuration = resolveEffectiveFullDuration(template, TODAY, plan);
  // With paces from a test run, so that the card has something to hide.
  const r = { fast: 330, slow: 360 };
  const paces = { test: { date: '2026-11-01' }, vdot: 45, easy: r, threshold: r, interval: r } as unknown as Parameters<typeof missionFacts>[2];
  const facts = missionFacts(id, buildSessionBrief(template, TODAY, plan, { templates: program.templates }), paces, fullDuration);
  return renderToStaticMarkup(
    createElement(MemoryRouter, null,
      createElement(TodayMissionCard, {
        session,
        template,
        fullDuration,
        chips: facts.chips,
        paceNote: facts.paceNote,
        zone: zoneOfTemplate(template, TODAY, plan, program.templates),
        quickComplete,
        ill,
        onStart: () => undefined,
        onLog: () => undefined,
        onShowPlan: () => undefined,
        onMove: () => undefined,
        onSkip: () => undefined,
        suggestions: [],
        onPickSuggestion: () => undefined,
      })),
  );
}

const mint = (html: string) => (html.match(/mx-primary/g) ?? []).length;
// An outlined mint button.
const outlinedMint = (html: string) => (html.match(/border:1\.5px solid color-mix\(in srgb, var\(--color-action\)/g) ?? []).length;

describe('the mission card: one mint, the rest quiet', () => {
  for (const [name, id, opts] of [
    ['een loop zonder horloge dat afvinkt', 'tpl_easy_run', {}],
    ['kracht in ASCEND', 'tpl_upper_a', {}],
    ['kracht in MacroFactor', 'tpl_upper_a', { quickComplete: true }],
    ['een tocht', 'tpl_mountain_hike', {}],
    ['een testloop', 'tpl_test_run', {}],
  ] as const) {
    it(`${name}: exactly one filled mint button, Verplaatsen and Niet fit without mint rim`, () => {
      const html = card(id, opts);
      expect(mint(html)).toBe(1);
      expect(outlinedMint(html)).toBe(0);
      expect(html).toContain('>Verplaatsen<');
      expect(html).toContain(">Niet fit<");
      // No mint word inside a sentence: the zone is in normal ink.
      expect(html).not.toContain('color:var(--color-progress)');
    });
  }

  it('while an illness is reported: Verplaatsen stays, Niet fit is absent', () => {
    const html = card('tpl_easy_run', { ill: true });
    expect(html).toContain('>Verplaatsen<');
    expect(html).not.toContain('>Niet fit<');
    expect(mint(html)).toBe(1);
  });

  it('with a watch that ticks off: the button is Briefing, still one mint', () => {
    app.watchTicks = true;
    const html = card('tpl_long_run');
    expect(mint(html)).toBe(1);
    expect(html).toMatch(/mx-primary[^>]*>Briefing</);
    expect(html).toContain('Wordt na afloop vanzelf afgevinkt.');
  });

  it('without a watch that ticks off: the button is Gedaan', () => {
    expect(card('tpl_long_run')).toMatch(/mx-primary[^>]*>.*Gedaan/);
  });

  it('strength in ASCEND: Training starten; strength in MacroFactor: the short form', () => {
    expect(card('tpl_upper_a')).toMatch(/mx-primary[^>]*>Training starten</);
    expect(card('tpl_upper_a', { quickComplete: true })).not.toContain('Training starten');
  });
});

describe('the name opens the Briefing, with a visible sign', () => {
  for (const id of ['tpl_easy_run', 'tpl_long_run', 'tpl_mountain_hike', 'tpl_test_run', 'tpl_ruck_walk']) {
    it(`${id}: the name is a button with a little arrow`, () => {
      const html = card(id);
      expect(html).toContain('data-mission-name-opens=""');
      expect(html).toMatch(/aria-label="Briefing: [^"]+"[^>]*>[\s\S]*?<h2[\s\S]*?<\/h2><span[^>]*aria-hidden="true"><svg/);
    });
  }
  it('strength has no Briefing and so no little arrow at the name', () => {
    expect(card('tpl_upper_a')).not.toContain('data-mission-name-opens');
    expect(card('tpl_upper_a', { quickComplete: true })).not.toContain('data-mission-name-opens');
  });
});

describe('no repeat of what the Briefing shows (rule 1)', () => {
  for (const id of ['tpl_easy_run', 'tpl_long_run', 'tpl_test_run', 'tpl_mountain_hike']) {
    it(`${id}: no zone bar, no zone sentence and no talk test; the pace at most as a quiet line`, () => {
      const html = card(id);
      expect(html).not.toContain('aria-label="Zone ');
      expect(html).not.toMatch(/Zone \d\./);
      expect(html).not.toMatch(/Praten kan|hele zinnen/i);
      // No pace on the card: neither as a large number nor as a chip.
      expect(html).not.toContain('/km');
      expect(html).not.toMatch(/text-\[28px\][^>]*>\d+:\d\d/);
      // What the card does say: the name and the minutes.
      expect(html).toContain(tpl(id).name);
      expect(html).toContain('minuten');
    });
  }
  it('a training without Briefing (cycling) keeps its zone, in plain ink', () => {
    const html = card('tpl_bike');
    const zone = zoneOfTemplate(tpl('tpl_bike'), TODAY, program.program, program.templates);
    if (zone) expect(html).toMatch(/<span class="font-semibold">Zone \d\.<\/span>/);
    expect(html).not.toContain('data-mission-name-opens');
  });
});

describe('the pace for a training with a Briefing', () => {
  // The pace and the sentence about the test run are in the Briefing, not on the card.
  it('an easy run with a test run: no pace and no test run sentence on the card', () => {
    const html = card('tpl_easy_run');
    expect(html).not.toMatch(/\d+:\d\d tot \d+:\d\d/);
    expect(html).not.toContain('Tempo uit je testloop van');
  });
  it('cycling without Briefing keeps the old block', () => {
    expect(card('tpl_bike')).not.toContain('text-sm tabular-nums" style="color:var(--color-ink-dim)">');
  });
});

describe('warm-up is under the button', () => {
  it('warm-up for strength after the button, with the flame muted', () => {
    const html = card('tpl_lower_a');
    expect(html.indexOf('Opwarmen')).toBeGreaterThan(html.indexOf('Training starten'));
    expect(html).toContain('stroke="var(--color-ink-dim)"');
  });
});

describe('the other missions: rest day and already done', () => {
  it('a rest day: no filled button; a recovery day with Gedaan: exactly one', () => {
    const rest = renderToStaticMarkup(createElement(QuietDayCard, { title: 'Rustdag', body: 'Rust.', linkLabel: 'Toch gewandeld?', onLink: () => undefined }));
    expect(mint(rest)).toBe(0);
    const active = renderToStaticMarkup(createElement(QuietDayCard, { title: 'Hersteldag', body: 'Licht.', doneLabel: 'Gedaan', onDone: () => undefined, linkLabel: 'Invullen wat je deed', onLink: () => undefined }));
    expect(mint(active)).toBe(1);
  });
  it('already done: a check, no button', () => {
    const done = renderToStaticMarkup(createElement(DoneTodayCard, { title: 'Vandaag zit erop', line: 'Rustige duurloop gedaan, 40 min' }));
    expect(mint(done)).toBe(0);
    expect(done).not.toContain('<button');
  });
});

describe('Beweging: Rustig and Uit', () => {
  // "Rustig" and "Uit" put everything at the end state through data-motion on <html>. This proves that the card adds
  // no motion of its own that could get stuck there; it does not prove those modes themselves.
  it('the card has no own animation or transition (the breath is in index.css and follows data-motion)', () => {
    expect(missionSrc).not.toMatch(/animate-|transition|mx-(?!primary)/);
  });
});

describe('Stand en morgen beside the mission', () => {
  it('Stand en morgen gets Morgen only next to the card of a training', () => {
    expect(todaySrc).toMatch(/<StandingSummaryCard\s+tomorrow=\{standingTomorrow\(tomorrow, !!\(primary && primaryTemplate && mission\)\)\}/);
  });
});

describe('walking and jogging: the turns are the mission, so they stand on the card', () => {
  // The first week of the very light start, on the ladder.
  const start: Program = { id: 'p', name: 'P', startDate: TODAY, phases: layoutWaves(TODAY, TODAY, 12, TODAY, 4, { length: 4, light: true }) };
  beforeEach(() => setStartBuild('ladder'));
  afterEach(() => setStartBuild('gewoon'));

  it.each([['Gedaan', false], ['Briefing', true]])('%s as the button: how to take turns needs no tap', (_button, watchTicks) => {
    app.watchTicks = watchTicks;
    for (const id of ['tpl_walk_jog', 'tpl_walk_jog_long']) {
      const html = card(id, { plan: start });
      expect(html).toContain('Wandel 2 min, jog 1 min');
      // The other loose facts stay in the Briefing.
      expect(html).not.toContain('Praten kan');
    }
  });
});

describe('the flat version on the card', () => {
  it('says flat beside the sport, and Vandaag passes the chosen way on', async () => {
    expect(card('tpl_hill_intervals')).not.toContain('· vlak');
    const { saveTrainingPlace } = await import('../../storage/route/trainingPlace');
    const saving = saveTrainingPlace('ps-tpl_hill_intervals', TODAY, 'hill_blocks_flat', TODAY);
    expect(card('tpl_hill_intervals')).toContain('· vlak');
    await saving;
    expect(todaySrc).toContain('place: trainingPlaces?.[primary.id] })');
  });
});
