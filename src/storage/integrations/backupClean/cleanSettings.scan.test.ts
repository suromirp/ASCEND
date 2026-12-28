// Every setting is checked when a backup is read: each key of AppSettings gets damaged values, and none may come
// through. A new key without a check fails here.

import { describe, it, expect } from 'vitest';
import { settingTypes } from '../../../test/settingKeys';
import { cleanSettings } from './cleanSettings';

const DAMAGED: unknown[] = ['kapot', -987.5, { kapot: true }, ['kapot'], null];

// A key that lets one of the values through, with the reason. Never add one without a reason.
const MAY_PASS: Record<string, string> = {
  anchorNoticeSeen: 'a free text that is only compared with another',
  routeLongerDeclined: 'a list of ids; an unknown id matches nothing',
  withoutRoute: 'a list of ids; an unknown id matches nothing',
  shelterAsked: 'a list of ids; an unknown id matches nothing',
  strapWorn: 'a list of ids; an unknown id matches nothing',
  enabledSports: 'a switch per sport; an unknown sport is never looked up',
  heartRate: 'the known fields are checked, another field is never read',
  overviews: 'every key is read defensively (resolveOverviews), an unknown one never',
};

const read = (key: string, value: unknown) => {
  const skipped = { n: 0 };
  const clean = cleanSettings({ [key]: value }, skipped) as Record<string, unknown>;
  return { through: JSON.stringify(clean[key]) === JSON.stringify(value), counted: skipped.n > 0 };
};
const passes = (key: string) => DAMAGED.filter((value) => read(key, value).through);

describe('every setting is checked when a backup is read', () => {
  const keys = [...settingTypes().keys()];

  it('finds the settings', () => {
    expect(keys.length).toBeGreaterThan(200);
    expect(keys).toEqual(expect.arrayContaining(['ambition', 'restDay', 'homeLocation', 'motion', 'raceLeadInMode', 'streamsBackup']));
  });

  it('a damaged value never comes through', () => {
    const open = keys.filter((key) => !(key in MAY_PASS)).map((key) => [key, passes(key)] as const).filter(([, list]) => list.length > 0);
    expect(Object.fromEntries(open)).toEqual({});
  });

  it('a wrong number that is dropped is counted, so the import screen can say it', () => {
    expect(keys.filter((key) => !read(key, -987.5).counted)).toEqual([]);
  });

  it('a setting the app emptied stays empty: the key with undefined, not counted', () => {
    for (const key of keys) {
      const skipped = { n: 0 };
      const clean = cleanSettings({ [key]: undefined }, skipped);
      expect([key, Object.keys(clean ?? {}).includes(key), skipped.n]).toEqual([key, true, 0]);
    }
  });

  it('an older choice that a check carries over is not emptied again', () => {
    expect(cleanSettings({ streamsInBackup: false, streamsBackup: undefined }, { n: 0 })?.streamsBackup).toBe('none');
  });

  it('the list of exceptions holds nothing that is checked by now', () => {
    expect(Object.keys(MAY_PASS).filter((key) => !keys.includes(key) || passes(key).length === 0)).toEqual([]);
  });

  it('keeps the good part of a damaged record and counts the rest', () => {
    const skipped = { n: 0 };
    const clean = cleanSettings({
      enabledSports: { running: true, hiking: 'ja' }, sessionDurationEstimates: { tpl_a: 60, tpl_b: 'lang' }, shelterAsked: ['g1', 4],
      knowledge: { read: ['t1', null], week: { weekStart: 'nooit', topicId: 't1' } }, programPhaseOverrides: { fase: null },
    }, skipped);
    expect(clean).toEqual({ enabledSports: { running: true }, sessionDurationEstimates: { tpl_a: 60 }, shelterAsked: ['g1'], knowledge: { read: ['t1'] } });
    expect(skipped.n).toBe(6);
  });

  it('good values come through as they are', () => {
    const good = {
      ambition: 'stevig', restDay: 3, restDayMode: 'active', enabledSports: { running: true, hiking: false, cycling: true }, sportFrequency: { running: 3 }, reentry: 'half',
      homeLocation: { name: 'Verzonnen plek', lat: 0, lon: 0 }, motion: 'calm', sky: 'night', skyNightFrom: '21:00', quoteLanguage: 'nl', figure: 'auto', weightReminderDays: 0,
      marathonRaceType: 'half', marathonTargetDate: '2027-04-11', marathonTargetTimeMinutes: 115, lastExportedAt: '2026-12-01T09:00:00.000Z', raceLeadInMode: 'plan',
      knowledge: { read: [], week: { weekStart: '2026-12-21', topicId: 't1' } }, sessionDurationEstimates: {}, programPhaseOverrides: {}, shelterAsked: [],
      lastBackupLogs: { at: '2026-12-01T09:00:00.000Z', ids: [] }, strengthTrackedExternally: false, introSoundEnabled: true,
    };
    const skipped = { n: 0 };
    expect(cleanSettings(good, skipped)).toEqual(good);
    expect(skipped.n).toBe(0);
  });
});
