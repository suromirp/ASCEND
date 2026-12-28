import { describe, expect, it } from 'vitest';
import { groupSummary } from './summary/summaryGroups';
import { rowSummary } from './settingsSummary';
import { type SettingsFacts } from './summary/summaryTypes';

// Made-up facts; only what these rows read matters.
function facts(over: Partial<SettingsFacts> = {}): SettingsFacts {
  return {
    today: '2026-11-01',
    settings: { strengthTrackedExternally: false, introSoundEnabled: true },
    dailyTimeBudget: {},
    pairing: 'automatic',
    position: null,
    goal: null,
    treks: 0,
    vacations: 0,
    activeInjuries: 0,
    ambition: { chosen: 'standaard', effective: 'standaard' },
    weight: null,
    watch: null,
    strengthDurations: [],
    folderSupported: false,
    folderChosen: false,
    storage: 'protected',
    snapshots: 0,
    buildLabel: 'test',
    longSundayVisible: true,
    ...over,
  } as SettingsFacts;
}

const app = { timed: true, notifications: 'granted', exactAlarm: 'granted', healthConnect: 'soon' } as const;
const browser = { timed: false, notifications: 'prompt', exactAlarm: 'unavailable', healthConnect: 'unavailable' } as const;

// "Je locatie" stands in the same sheet and counts too.
const located = { strengthTrackedExternally: false, introSoundEnabled: true, locationOn: true };

describe('Toestemmingen in Instellingen', () => {
  it('just looking as long as the phone said nothing, unknown if it failed', () => {
    expect(rowSummary('toestemmingen', facts())).toMatchObject({ value: 'Even kijken', dim: true });
    expect(rowSummary('toestemmingen', facts({ device: 'unknown' }))).toMatchObject({ value: 'Onbekend', dim: true });
  });
  it('everything on in the app', () => {
    expect(rowSummary('toestemmingen', facts({ device: app, settings: located }))).toMatchObject({ value: 'Alles aan' });
  });
  it('not everything on when your location is off, without a dot', () => {
    const r = rowSummary('toestemmingen', facts({ device: app }));
    expect(r).toMatchObject({ value: '1 staat uit', dim: true });
    expect(r.dot).toBeUndefined();
  });
  it('an amber dot if the exact alarm is off and the end of the rest is on', () => {
    expect(rowSummary('toestemmingen', facts({ device: { ...app, exactAlarm: 'denied' }, settings: located }))).toMatchObject({ value: '1 staat uit', dot: 'warn', sub: 'Exacte wekker staat uit' });
  });
  it('in the browser dimmed without a dot if nothing that is on needs it', () => {
    const r = rowSummary('toestemmingen', facts({ device: browser, storage: 'not_protected', settings: located }));
    expect(r).toMatchObject({ value: '2 staan uit', dim: true });
    expect(r.dot).toBeUndefined();
  });
  it('a browser that can never show a notice counts none as off, also with the morning question on', () => {
    const settings = { ...located, morningNotice: { enabled: true } };
    expect(rowSummary('toestemmingen', facts({ device: { ...browser, notifications: 'unavailable' }, settings }))).toEqual({ value: 'Alles aan' });
  });
});

describe('the rows of the app notifications', () => {
  it('exist only in the app', () => {
    expect(rowSummary('rust-melding', facts({ device: browser })).hidden).toBe(true);
    expect(rowSummary('rust-melding', facts({ device: app }))).toMatchObject({ checked: true, hidden: false });
    expect(rowSummary('auto-bijwerken', facts({ liveUpdate: false })).hidden).toBe(true);
    expect(rowSummary('auto-bijwerken', facts({ liveUpdate: true }))).toMatchObject({ checked: true, hidden: false });
  });
  it('the time of the weekly notification disappears if the weekly notification is off', () => {
    expect(rowSummary('weekmelding-tijd', facts({ device: app }))).toMatchObject({ value: 'Zondag 19:00', hidden: false });
    expect(rowSummary('weekmelding-tijd', facts({ device: app, settings: { strengthTrackedExternally: false, introSoundEnabled: true, weekNotice: false } })).hidden).toBe(true);
  });
  it('the bundle says how many are on', () => {
    expect(rowSummary('bundel-meldingen', facts({ device: app }))).toMatchObject({ value: '2 van 4 aan' });
    expect(rowSummary('bundel-meldingen', facts({ device: browser }))).toMatchObject({ value: 'Uit', dim: true });
  });
});

describe('Rows waiting for a source', () => {
  it('say Bezig… as long as their source is not in, without a line, and only those rows', () => {
    const f = facts({ pending: ['snapshots'] });
    expect(rowSummary('momentopnamen', f)).toEqual({ value: 'Bezig…', dim: true });
    expect(groupSummary('app', f)).toEqual({ value: 'Bezig…', sub: '', dim: true });
    expect(rowSummary('opslag', f)).toMatchObject({ value: 'Ja' });
    expect(rowSummary('momentopnamen', facts({ pending: [] }))).toMatchObject({ value: '0' });
  });
  it('the notifications bundle waits for the phone', () => {
    expect(rowSummary('bundel-meldingen', facts({ pending: ['device'] }))).toMatchObject({ value: 'Bezig…' });
  });
});

describe('Rows whose source was too slow or failed', () => {
  it('copies: Onbekend, never 0 or "Alles staat alleen op deze telefoon"', () => {
    const f = facts({ unknown: ['snapshots'] });
    expect(rowSummary('momentopnamen', f)).toEqual({ value: 'Onbekend', dim: true });
    expect(groupSummary('app', f)).toEqual({ value: 'Onbekend', sub: '', dim: true });
  });
  it('storage and Health Connect: Onbekend', () => {
    expect(rowSummary('opslag', facts({ unknown: ['storage'], storage: undefined }))).toEqual({ value: 'Onbekend', dim: true });
    expect(rowSummary('health-connect', facts({ unknown: ['healthConnect'] }))).toEqual({ value: 'Onbekend', dim: true, hidden: false });
  });
});

describe('Rows that depend on a source not yet known stay visible', () => {
  it('the Garmin row is there with Bezig… as long as the watch is not read yet, after that it disappears if there is no connection', () => {
    expect(rowSummary('slaap', facts({ pending: ['watch'] }))).toEqual({ value: 'Bezig…', dim: true, hidden: false });
    expect(rowSummary('slaap', facts({ unknown: ['watch'] }))).toEqual({ value: 'Onbekend', dim: true, hidden: false });
    expect(rowSummary('slaap', facts({ pending: [], unknown: [] })).hidden).toBe(true);
  });
  it('the row of a source that is already known stays hidden', () => {
    expect(rowSummary('slaap', facts({ pending: ['snapshots'] })).hidden).toBe(true);
  });
  it('Toestemmingen also waits for Opslag', () => {
    expect(rowSummary('toestemmingen', facts({ pending: ['storage'] }))).toMatchObject({ value: 'Bezig…' });
  });
});
