// Edge cases of the info sheet: a training without a watch link, with intervals.icu, a Forge training, a rest day and
// offline (no weather). Made-up trainings; the clock is set to Europe/Amsterdam before the imports.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { makeForecast } from '../../test/fixtures/weatherFixture';
import { resolveWatchModel } from './watchFields';
import { watchSheet, type WatchSheetInput } from './watchSheet';
import { BRIEFING_TEXT } from '../today/briefing/briefingText';
import { briefing } from '../today/briefing/briefing';
import type { BriefingInput } from '../today/briefing/briefingModel';
import { guideMenu } from '../today/guideMenu';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { showSpotsFor, spotsPageFor } from '../route/trainingSpots';
import { placeIsOutdoor } from '../route/trainingPlace';

const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;
const LONG = byId('tpl_long_run');
const HIKE = byId('tpl_mountain_hike');
const STRENGTH = byId('tpl_upper_a');
const REST = byId('tpl_herstel');
const HILLS = byId('tpl_hill_intervals');
const TODAY = '2026-11-11';
const NOW = new Date(2026, 10, 11, 8, 0);
const model = resolveWatchModel(undefined);
const plan = (templateId: string): PlannedSession => ({ id: 'p1', templateId, scheduledDate: TODAY, weekStartDate: '2026-11-09', status: 'planned', order: 0 });

function sheet(template: SessionTemplate, over: Partial<WatchSheetInput> = {}) {
  const garmin = buildWorkoutPlan(template, TODAY, null)?.garmin;
  return watchSheet({ template, garmin, status: 'sent', showStatus: true, fieldsShown: true, model, store: undefined, hasZonesNote: false, brand: 'garmin', ...over });
}

function brief(over: Partial<BriefingInput> = {}) {
  return briefing({
    template: LONG,
    session: plan(LONG.id),
    date: TODAY,
    now: NOW,
    program: null,
    logs: [],
    routeOn: true,
    watchLink: { linked: true, autoTick: true, activities: true },
    watch: { showStatus: true, fieldsShown: true, model, store: undefined, hasZonesNote: false, brand: 'garmin' },
    watchStatus: { kind: 'sent', sentAt: new Date(2026, 10, 11, 7, 18).toISOString() },
    forecast: makeForecast(TODAY, () => ({ tempC: 9, feelsC: 8 })),
    weatherOn: true,
    clothingOn: true,
    fuelOn: true,
    ...over,
  });
}

describe('Je horloge: both ways and first the advice', () => {
  it('with intervals.icu: the state at the top, below it building it yourself, then the data fields of the advice', () => {
    const view = sheet(LONG);
    expect(view.hasWatchSheet).toBe(true);
    expect(view.workout.parts.map((p) => p.kind)).toEqual(['status', 'manual']);
    expect(view.fields?.state).toBe('ready');
    expect(view.fields?.ownVersionLine).toBeUndefined();
  });

  it('without a connection: Vanzelf laten sturen at the top, building it yourself below; the data fields are simply there', () => {
    const view = sheet(LONG, { status: 'unlinked' });
    expect(view.workout.parts.map((p) => p.kind)).toEqual(['unlinked', 'manual']);
    expect(view.fields?.state).toBe('ready');
  });

  it('Forge training: strength does not go to the watch and has no data fields, so no sheet', () => {
    expect(sheet(STRENGTH, { status: 'none' }).hasWatchSheet).toBe(false);
  });

  it('rest day: no sheet', () => {
    expect(sheet(REST, { status: 'none' }).hasWatchSheet).toBe(false);
  });
});

describe('Waarom deze training: shorter, nothing twice', () => {
  it('a run: at most four rows, no steps or places', () => {
    const rows = guideMenu({ plan: buildWorkoutPlan(LONG, TODAY, null), easeOffCount: 1, modalityCount: 2, backgroundCount: 3, hasGear: true, sourceCount: 2 });
    expect(rows.length).toBeLessThanOrEqual(4);
    expect(rows.map((r) => r.id as string)).not.toContain('stappen');
    expect(rows.map((r) => r.id as string)).not.toContain('plekken');
  });

  it('rest day without a plan: only what the guide has', () => {
    const rows = guideMenu({ plan: buildWorkoutPlan(REST, TODAY, null), easeOffCount: 0, modalityCount: 0, backgroundCount: 1, hasGear: false, sourceCount: 0 });
    expect(rows.map((r) => r.id).filter((id) => id !== 'weken')).toEqual(['achtergrond']);
  });
});

describe('Waar kun je dit doen? on the training screen and in the Briefing', () => {
  it('the same condition as the old Info sheet: own filter, D+ or walking; not strength or rest', () => {
    expect(showSpotsFor(LONG)).toBe(true);
    expect(showSpotsFor(HIKE)).toBe(true);
    expect(showSpotsFor(STRENGTH)).toBe(false);
    expect(showSpotsFor(REST)).toBe(false);
    expect(showSpotsFor({ id: 'tpl_x', type: 'cardio' }, 'D+ 300 m')).toBe(true);
    expect(showSpotsFor(undefined)).toBe(false);
  });

  it('the page is filtered on the training if there is a filter', () => {
    expect(spotsPageFor(LONG.id)).toBe('/plekken?training=tpl_long_run');
    expect(spotsPageFor('tpl_bike')).toBe('/plekken');
  });

  it('Briefing outdoors: the row Plekken opens a page', () => {
    expect(brief()?.rows.find((r) => r.id === 'spots')).toEqual({ id: 'spots', label: BRIEFING_TEXT.spots, line: BRIEFING_TEXT.spotsLine, opens: true });
  });

  it('Briefing indoors (treadmill): no places', () => {
    expect(brief({ storedPlace: 'long_run_treadmill' })?.rows.some((r) => r.id === 'spots')).toBe(false);
  });
});

describe('weather and clothing', () => {
  it('offline: no weather, the Briefing says so in one line and the rest is simply there', () => {
    const view = brief({ forecast: undefined });
    expect(view?.rows.find((r) => r.id === 'weather')?.line).toBe(BRIEFING_TEXT.noWeather);
    expect(view?.rows.some((r) => r.id === 'watch')).toBe(true);
  });

  it('without a watch connection: the Briefing still shows weather', () => {
    const view = brief({ watchLink: { linked: false, autoTick: false, activities: false }, watchStatus: undefined });
    expect(view?.rows.some((r) => r.id === 'weather')).toBe(true);
  });
});

describe('outdoors or indoors: one line for the Briefing and the training screen', () => {
  it('without a chosen place outdoors; cycling indoors not; rest not', () => {
    expect(placeIsOutdoor('tpl_bike', undefined)).toBe(true);
    expect(placeIsOutdoor('tpl_bike', 'bike_outdoor')).toBe(true);
    expect(placeIsOutdoor('tpl_bike', 'bike_indoor')).toBe(false);
    expect(placeIsOutdoor('tpl_herstel', 'rest')).toBe(false);
    expect(placeIsOutdoor('tpl_long_run', 'long_run_treadmill')).toBe(false);
  });

  it('places follow the same rule: on the treadmill no places', () => {
    expect(showSpotsFor(LONG, undefined, 'long_run_outdoor')).toBe(true);
    expect(showSpotsFor(LONG, undefined, 'long_run_treadmill')).toBe(false);
  });
});

describe('the hill line is in the Briefing', () => {
  const hills = (over: Partial<BriefingInput> = {}) => brief({ template: HILLS, session: plan(HILLS.id), ...over });
  it('Heuvelintervallen outdoors: the hill line is there', () => {
    expect(hills({ storedPlace: 'hill_repeats_outdoor' })?.hills).toBe(true);
    expect(hills()?.hills).toBe(true);
  });
  it('Heuvelintervallen on the treadmill: no hill line', () => {
    expect(hills({ storedPlace: 'incline_treadmill_intervals' })?.hills).toBe(false);
  });
  it('already done: no hill line', () => {
    const log = { id: 'l1', plannedSessionId: 'p1', templateId: HILLS.id, date: TODAY, completedAt: NOW.toISOString(), durationMinutes: 45, variant: 'full' };
    expect(hills({ logs: [log as never] })?.hills).toBe(false);
  });
});
