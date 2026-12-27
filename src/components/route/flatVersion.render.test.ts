// The flat version on the screens: the offer, what comes first, a saved route and the sheet behind the i. Made-up data.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { TRAINING_GUIDES } from '../../data/trainingGuide';
import type { PlannedSession, SessionLog } from '../../models/training';
import { routeTarget } from '../../engine/route/routeTarget';
import { todayISO } from '../../utils/dates';
import { TrainingGuideSheet } from '../today/TrainingGuideSheet';
import { FlatSaved, FlatVersion } from './FlatVersion';
import type { RouteSearchModel } from './search/routeSearchModel';

const { templates, program } = buildDefaultProgramData();
const HILLS = templates.find((t) => t.id === 'tpl_hill_intervals')!;
const TODAY = todayISO();
const session: PlannedSession = { id: 'p1', templateId: HILLS.id, scheduledDate: TODAY, weekStartDate: TODAY, status: 'planned', order: 0 };
const state = { logs: [] as SessionLog[], place: undefined as string | undefined };

vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: {}, sessionLogs: state.logs, plannedSessions: [session], templates, program, trainingGoals: [], goalMilestones: [], strengthProgramStrategies: [], strengthExternal: [] }),
}));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('./useTrainingPlaces', () => ({ useTrainingPlaces: () => (state.place ? { p1: state.place } : {}) }));

const model = (over: Partial<RouteSearchModel> = {}) => ({ trainingTarget: routeTarget({ template: HILLS, date: TODAY, program }), bestAscentM: 6, ...over }) as RouteSearchModel;
const offer = (over: Partial<Parameters<typeof FlatVersion>[0]> = {}) =>
  renderToStaticMarkup(createElement(FlatVersion, { template: HILLS, sessionId: 'p1', date: TODAY, minutes: 35, ownKey: undefined, advice: { kind: 'advice', state: 'home', rule: 'A', reason: 'r' }, model: model(), onAccept: () => undefined, onUndo: () => undefined, onOther: () => undefined, ...over }));

beforeEach(() => {
  state.logs = [];
  state.place = undefined;
});

describe('the flat version in the Briefing', () => {
  it('asks in one line with Akkoord and Niet nu; what you keep and miss comes after Akkoord', () => {
    const html = offer();
    expect(html).toContain('Geen heuvel in de buurt?');
    expect(html).toContain('Je kunt deze 35 minuten ook vlak lopen.');
    for (const word of ['>Akkoord<', '>Niet nu<']) expect(html).toContain(word);
    for (const word of ['Houd je', 'Mis je', 'Vlakke versie<']) expect(html).not.toContain(word);
    const chosen = offer({ ownKey: 'hill_blocks_flat' });
    for (const word of ['Houd je', 'Hart en longen', 'Mis je', 'Klimkracht']) expect(chosen).toContain(word);
    expect(html).not.toMatch(/[\u2013\u2014]/);
  });
  it('gives way to a loop here with some climb, so there is one question at a time', () => {
    const ascent = { view: { kind: 'offer' as const, from: 110, to: 60, question: 'Vraag voor deze training 60 m?', ways: ['Rijden.'] }, accept: () => undefined, later: () => undefined, undo: () => undefined };
    const html = offer({ model: model({ ascent, bestAscentM: 60 }) });
    expect(html).toContain('Hier haal je ongeveer 60 m omhoog en je training vraagt 110 m. Wil je deze training op 60 m zetten?');
    expect(html).toContain('Zoek een plek met meer klim');
    expect(html).not.toContain('vlak lopen');
    expect(html).not.toContain('Rijden.');
  });
  it('stays away with logged knee pain, also when there is no advice', () => {
    state.logs = [{ id: 'l', templateId: 'tpl_easy_run', completedDate: TODAY, completedAt: `${TODAY}T08:00:00.000Z`, type: 'cardio', title: 't', durationMinutes: 30, variant: 'full', source: 'manual', painReports: [{ area: 'Knie', score: 7 }] } as SessionLog];
    expect(offer()).toBe('');
    expect(offer({ advice: undefined })).toBe('');
    state.logs = [{ ...state.logs[0], painReports: [{ area: 'Heup of lies', score: 7 }] } as SessionLog];
    expect(offer()).toBe('');
  });
  it('after Akkoord: the way back, and no question any more', () => {
    const html = offer({ ownKey: 'hill_blocks_flat' });
    expect(html).toContain('>Terugzetten<');
    expect(html).not.toContain('>Akkoord<');
  });
  it('a saved route keeps the way back and says when it is of the other version', () => {
    const html = renderToStaticMarkup(createElement(FlatSaved, { template: HILLS, chosen: true, mismatch: 'Deze route heeft heuvels.', onUndo: () => undefined, onOther: () => undefined }));
    expect(html).toContain('>Terugzetten<');
    expect(html).toContain('Deze route heeft heuvels.');
    expect(renderToStaticMarkup(createElement(FlatSaved, { template: HILLS, chosen: false, mismatch: undefined, onUndo: () => undefined, onOther: () => undefined }))).toBe('');
  });
});

describe('the sheet behind the i', () => {
  const sheet = () => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(TrainingGuideSheet, { title: HILLS.name, guide: TRAINING_GUIDES[HILLS.id], dayLabel: 'Vandaag', template: HILLS, dateIso: TODAY, onClose: () => undefined })));
  it('says uphill for the hill and not for the flat version', () => {
    expect(sheet()).toMatch(/bergop/i);
    state.place = 'hill_blocks_flat';
    expect(sheet()).not.toMatch(/bergop|klimtraining/i);
  });
});
