import { describe, expect, it } from 'vitest';
import type { SessionTemplate, PlannedSession } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { defaultPlace, placeChoices, placeHasRoute, plannedOn, resolvePlace, routeShownFor, shortPlaceLabels } from './trainingPlace';

const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;
const easy = byId('tpl_easy_run');

describe('Waar train je? for a planned training', () => {
  it('the choices come from data/modalities.ts, with their role', () => {
    const choices = placeChoices('tpl_easy_run');
    expect(choices.map((c) => c.key)).toContain('run_treadmill');
    expect(choices.find((c) => c.key === 'run_outdoor')).toMatchObject({ roleLabel: 'Beste keuze', environment: 'outdoor', locked: false });
    expect(placeChoices('tpl_upper_a')).toEqual([]);
  });
  it('the default is the best choice; on a rest day the walk', () => {
    expect(defaultPlace(easy)).toBe('run_outdoor');
    expect(defaultPlace({ id: 'tpl_herstel', type: 'recovery' })).toBe('recovery_walk');
  });
  it('a saved choice applies; a broken, unknown or locked one falls back on the default', () => {
    expect(resolvePlace(easy, 'run_treadmill')).toBe('run_treadmill');
    for (const stored of [undefined, null, 3, {}, 'bestaat_niet']) expect(resolvePlace(easy, stored)).toBe('run_outdoor');
    const locked = placeChoices('tpl_bergconditie').find((c) => c.locked);
    if (locked) expect(resolvePlace(byId('tpl_bergconditie'), locked.key)).toBe(defaultPlace(byId('tpl_bergconditie')));
  });
  it('a route belongs to Buiten, not to Loopband', () => {
    expect(placeHasRoute(easy, 'run_outdoor')).toBe(true);
    expect(placeHasRoute(easy, 'run_treadmill')).toBe(false);
  });
});

describe('routeShownFor: the same rule on Vandaag, in the sheet behind the i and in De avond ervoor', () => {
  it('Loopband saved: no route; Buiten, nothing or something broken: a route', () => {
    expect(routeShownFor(easy, 'run_treadmill')).toBe(false);
    for (const stored of ['run_outdoor', undefined, null, 7, 'bestaat_niet']) expect(routeShownFor(easy, stored)).toBe(true);
    expect(routeShownFor(undefined, 'run_outdoor')).toBe(false);
    expect(routeShownFor(byId('tpl_upper_a'), undefined)).toBe(false);
  });
  it('plannedOn finds the planned training of that day, skipped does not count', () => {
    const p = (id: string, date: string, status: PlannedSession['status'] = 'planned', order = 0): PlannedSession => ({ id, templateId: 'tpl_easy_run', scheduledDate: date, weekStartDate: '2026-11-09', status, order });
    expect(plannedOn([p('a', '2026-11-11', 'skipped'), p('b', '2026-11-11', 'planned', 1), p('c', '2026-11-12')], 'tpl_easy_run', '2026-11-11')?.id).toBe('b');
    expect(plannedOn([p('c', '2026-11-12')], 'tpl_easy_run', '2026-11-11')).toBeUndefined();
  });
});

describe('short names in the chips Waar train je?', () => {
  it('the name after the comma, and with the same name the first word of the sport', () => {
    expect(shortPlaceLabels(['Hardlopen, buiten', 'Wandelen met hoogtemeters, buiten', 'Hardlopen, loopband'])).toEqual(['Hardlopen', 'Wandelen', 'Loopband']);
  });
  it('the first word the same too: the full name', () => {
    expect(shortPlaceLabels(['Wandelen, buiten', 'Wandelen met rugzak, buiten'])).toEqual(['Wandelen, buiten', 'Wandelen met rugzak, buiten']);
  });
  it('Hardlopen en wandelen afgewisseld becomes Afwisselen, so that three choices fit at 360 px', () => {
    expect(shortPlaceLabels(['Buiten', 'Loopband', 'Hardlopen en wandelen afgewisseld'])).toEqual(['Buiten', 'Loopband', 'Afwisselen']);
  });
  it('a name without a comma stays', () => {
    expect(shortPlaceLabels(['Volledige rust', 'Herstelwandeling'])).toEqual(['Volledige rust', 'Herstelwandeling']);
  });
});
