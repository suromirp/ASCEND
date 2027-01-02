import { describe, expect, it } from 'vitest';
import { PHASE3_SETTINGS_SHOWN, PHASE4_SETTINGS_SHOWN } from './settingsDefs/parts';
import { CONDITIONAL_ROWS, adjustedRows, adviceTarget, rowAvailability, settingAvailabilityOnPage } from './settingsAvailability';
import { rowSummary } from './settingsSummary';
import { type SettingsFacts } from './summary/summaryTypes';
import { DEFAULT_WATCH_USE } from '../integrations/watchUse';
import { isOutOfSight } from './fixedSettings';
import { SETTINGS_PAGES, SHEET_ROWS, SHOW_WHEN, allRowIds } from '../../data/settingsLayout';
import { SETTINGS_INDEX } from '../../data/settingsIndex';

const watch = (over: Partial<NonNullable<SettingsFacts['watch']>> = {}): NonNullable<SettingsFacts['watch']> => ({
  linked: true, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: true, ...over,
});

function facts(over: Partial<SettingsFacts> = {}): SettingsFacts {
  return {
    today: '2026-10-22',
    // A made-up leg index of your own, so that putting it back to the default is there too.
    settings: { strengthTrackedExternally: false, introSoundEnabled: true, legFactorLog: [{ at: '2026-01-01T07:00:00.000Z', factor: 1.15, source: 'akkoord' }], weightEntries: [{ date: '2026-10-20', kg: 80, source: 'macrofactor' }] },
    dailyTimeBudget: {},
    pairing: 'automatic',
    position: { weekInProgram: 3, totalWeeks: 20, phaseName: 'Basis', phaseWeek: 3, phaseWeeks: 8 },
    goal: { name: 'Voorbeeldtocht', date: '2027-07-01' },
    treks: 1,
    trekGoal: true,
    vacations: 0,
    activeInjuries: 0,
    ambition: { chosen: 'standaard', effective: 'standaard' },
    weight: null,
    hasBodyFat: true,
    watch: watch(),
    strengthDurations: [{ name: 'A', minutes: 60, source: 'default', basedOn: 0 }],
    folderSupported: true,
    folderChosen: false,
    storage: 'protected',
    snapshots: 0,
    buildLabel: '22 okt, 18:59',
    longSundayVisible: true,
    calmStartOpen: true,
    strengthStart: { value: 'Stap 1 van 3', off: false },
    goalUse: { timedRace: true, strength: true, limit: true },
    device: { timed: true, notifications: 'granted', exactAlarm: 'granted', healthConnect: 'soon' },
    liveUpdate: true,
    healthConnect: { inApp: true, enabled: true, weightGranted: true },
    phone: { vibrates: true, staysAwake: true, appleMobile: false, strap: true, offline: true },
    ...over,
  };
}

const withSettings = (extra: Partial<SettingsFacts['settings']>) => facts({ settings: { strengthTrackedExternally: false, introSoundEnabled: true, ...extra } });

describe('rowAvailability', () => {
  it('search finds no Forge row that stays hidden because of MacroFactor', () => {
    // An old backup with the MacroFactor Workouts switch still on: every Forge row is just there.
    const old = withSettings({ strengthTrackedExternally: true });
    const forgeRows = SETTINGS_INDEX.filter((i) => i.group === 'forge').map((i) => i.id);
    expect(forgeRows.length).toBeGreaterThan(0);
    for (const id of forgeRows) {
      const a = settingAvailabilityOnPage(id, old);
      expect(a.available ? '' : a.reason, id).not.toMatch(/macrofactor|in de app bijhoudt/i);
    }
    for (const id of SETTINGS_INDEX.map((i) => i.id)) {
      const a = settingAvailabilityOnPage(id, old);
      if (!a.available) expect(a.reason, id).not.toMatch(/sets in de app|MacroFactor-export/i);
    }
  });

  it('if everything is on and everything is connected, nothing is the matter', () => {
    // These rows are hidden while their phase switch is off.
    const later = [
      ...(PHASE3_SETTINGS_SHOWN ? [] : ['forge-plekken', 'forge-sets-per-training', 'forge-benen-sparen', 'forge-minder-nadruk', 'forge-herhalingen-doel']),
      ...(PHASE4_SETTINGS_SHOWN ? [] : ['forge-niveau']),
    ];
    const all = facts({ noGoal: true });
    all.settings = { ...all.settings, creatineReminder: 'daily', saidRaceTime: { date: '2026-10-01', km: 10, minutes: 55 } };
    for (const id of CONDITIONAL_ROWS.filter((r) => !later.includes(r))) expect(rowAvailability(id, all), id).toEqual({ available: true });
  });

  it('Beenindex back to the default is only there with a factor of your own', () => {
    expect(rowAvailability('beenindex-standaard', withSettings({}))).toEqual({ available: false, reason: 'Zichtbaar zodra de beenindex met je eigen factor rekent', parent: 'beenindex-leert' });
    expect(rowAvailability('beenindex-standaard', withSettings({ legFactorLog: [{ at: '2026-01-01T07:00:00.000Z', factor: 0.85, source: 'akkoord' }] }))).toEqual({ available: true });
    expect(rowAvailability('beenindex-standaard', withSettings({ legIndexLearning: 'uit', legFactorLog: [{ at: '2026-01-01T07:00:00.000Z', factor: 0.85, source: 'akkoord' }] })).available).toBe(false);
  });

  it('Weekbudget is only there without a goal', () => {
    expect(rowAvailability('weekbudget', facts({ noGoal: false }))).toEqual({ available: false, reason: 'Zichtbaar zodra je geen doel hebt', parent: 'doelen' });
    expect(rowAvailability('weekbudget', facts({ noGoal: true }))).toEqual({ available: true });
  });

  it('Kracht meerekenen off: the Forge choices are not there, the gym and the switch are', () => {
    const off = withSettings({ strengthModel: { enabled: false } });
    expect(rowAvailability('forge-opwarmen', off)).toEqual({ available: false, reason: 'Zichtbaar zodra Kracht meerekenen aan staat', parent: 'forge' });
    expect(settingAvailabilityOnPage('sportschool', off)).toEqual({ available: true });
    expect(settingAvailabilityOnPage('forge', off)).toEqual({ available: true });
  });

  it('Geschatte 1RM tonen off: the choice between 1RM and working weight is not there', () => {
    const noOneRm = withSettings({ strengthModel: { showOneRm: false } });
    const expected = { available: false, reason: 'Zichtbaar zodra Geschatte 1RM tonen aan staat', parent: 'forge-1rm' };
    expect(rowAvailability('forge-weergave', noOneRm)).toEqual(expected);
    expect(rowAvailability('forge-weergave', facts())).toEqual({ available: true });
  });

  it('not connected: the watch switches and the MacroFactor choices are not there, with the reason', () => {
    const none = facts({ watch: watch({ linked: false }), healthConnect: { inApp: true, enabled: false } });
    expect(rowAvailability('slaap', none)).toEqual({ available: false, reason: 'Zichtbaar zodra je horloge is gekoppeld of Health Connect aan staat', parent: 'garmin' });
    // With Health Connect on the choices are there.
    expect(rowAvailability('slaap', facts({ watch: watch({ linked: false }), healthConnect: { inApp: true, enabled: true } })).available).toBe(true);
    // This row depends on weight from MacroFactor.
    expect(rowAvailability('macrofactor-gewicht', { ...none, settings: { ...none.settings, weightEntries: [] } })).toMatchObject({ available: false, parent: 'macrofactor' });
    expect(settingAvailabilityOnPage('horloge-gebruik', none).available).toBe(false);
    expect(settingAvailabilityOnPage('garmin', none).available).toBe(true);
    // The weight from Health Connect is in the weight sheet as soon as Health Connect is on.
    expect(rowAvailability('health-connect-gewicht', none)).toEqual({ available: false, reason: 'Zichtbaar zodra Health Connect aan staat', parent: 'health-connect' });
  });

  it('Trainingen off: the Garmin children disappear, they are not greyed out', () => {
    const noActivities = facts({ watch: watch({ use: { ...DEFAULT_WATCH_USE, activities: false } }) });
    for (const id of ['vanzelf-afvinken', 'horloge-leidend', 'correcties-overnemen', 'horloge-details']) {
      expect(rowAvailability(id, noActivities), id).toEqual({ available: false, reason: 'Zichtbaar zodra Trainingen van je horloge aan staat', parent: 'garmin-trainingen' });
      expect(rowSummary(id, noActivities).hidden).toBe(true);
      expect(rowSummary(id, noActivities).sub).toBeUndefined();
    }
    expect(rowAvailability('slaap', noActivities)).toEqual({ available: true });
  });

  it('Trainingen naar je horloge off: the options for sending disappear', () => {
    const noSend = facts({ watch: watch({ sendEnabled: false }) });
    for (const id of ['horloge-voorvoegsel', 'horloge-hartslag', 'horloge-rustige-loop', 'horloge-gedaan-weghalen', 'horloge-status']) {
      expect(rowAvailability(id, noSend), id).toMatchObject({ available: false, parent: 'naar-horloge' });
    }
  });

  it('calisthenics: Ging het netjes? and the band are there as soon as Stappen bij calisthenics is on', () => {
    const on = withSettings({});
    for (const id of ['forge-stappen', 'forge-netjes', 'forge-band']) expect(rowAvailability(id, on), id).toEqual({ available: true });
    const off = withSettings({ strengthModel: { ladderRow: false } });
    expect(rowAvailability('forge-stappen', off)).toEqual({ available: true });
    for (const id of ['forge-netjes', 'forge-band']) expect(rowAvailability(id, off), id).toMatchObject({ available: false, parent: 'forge-stappen' });
  });

  it('the rest timer off: the signal and the sound disappear, with no signal also the sound', () => {
    const noTimer = withSettings({ strengthModel: { restAuto: false } });
    expect(rowAvailability('forge-signaal', noTimer)).toMatchObject({ available: false, parent: 'forge-rust' });
    expect(rowAvailability('forge-geluid', noTimer)).toMatchObject({ available: false, parent: 'forge-rust' });
    const noAlert = withSettings({ strengthModel: { restAlert: 'off' } });
    expect(rowAvailability('forge-geluid', noAlert)).toMatchObject({ available: false, parent: 'forge-signaal' });
  });

  it('without a goal and without a trek: the rows of the goal and the treks are not there', () => {
    const none = facts({ goal: null, position: null, treks: 0 });
    expect(rowAvailability('programma', none)).toMatchObject({ available: false, parent: 'doelen' });
    expect(rowAvailability('na-hoofddoel', none)).toMatchObject({ available: false, parent: 'doelen' });
    expect(rowAvailability('bundel-tochten', none)).toMatchObject({ available: false, parent: 'doelen' });
    expect(rowAvailability('rust-na-tocht', none).available).toBe(false);
    // A trek that is no main goal is enough for the sheet.
    expect(rowAvailability('bundel-tochten', facts({ goal: null, position: null, treks: 1 }))).toEqual({ available: true });
  });

  it('two trainings on one day on Nee: heavy things is not there', () => {
    expect(rowAvailability('zware-dingen', facts({ pairing: 'never' })).available).toBe(false);
  });

  it('every missing row has its own reason "Zichtbaar zodra ...", without a dash', () => {
    const states: SettingsFacts[] = [
      facts({ settings: { strengthTrackedExternally: false, introSoundEnabled: true, strengthModel: { enabled: false, restAuto: false }, overviews: { weekReview: false, clothingAdvice: false, morningCheckIn: false }, runInsight: { enabled: false }, sky: 'night' }, pairing: 'never', strengthDurations: [], folderSupported: false, longSundayVisible: false, watch: null, goal: null, position: null, treks: 0, hasBodyFat: false, notice: { support: 'unavailable', granted: false } }),
      facts({ watch: watch({ use: { ...DEFAULT_WATCH_USE, activities: false }, sendEnabled: false }) }),
    ];
    for (const f of states) {
      for (const page of SETTINGS_PAGES) {
        for (const row of allRowIds(page.id)) {
          // The row with adjusted settings is gone when nothing differs: that is no dependency.
          // Neither is a sheet of which every setting is out of sight.
          const emptySheet = SHEET_ROWS[row]?.every((id) => isOutOfSight(id, f.settings) || rowSummary(id, f).hidden);
          if (row === 'aangepast' || emptySheet || !rowSummary(row, f).hidden) continue;
          const a = rowAvailability(row, f);
          expect(a.available, row).toBe(false);
          if (!a.available) {
            expect(CONDITIONAL_ROWS, row).toContain(row);
            expect(a.reason).toMatch(/^Zichtbaar zodra /);
            expect(a.reason).not.toMatch(/[–—]/);
            expect(SETTINGS_INDEX.map((i) => i.id), `${row}: ${a.parent} is geen instelling`).toContain(a.parent);
          }
        }
      }
    }
  });

  it('every condition names a setting from the index as solution', () => {
    const ids = new Set(SETTINGS_INDEX.map((i) => i.id));
    for (const [row, blockers] of Object.entries(SHOW_WHEN)) for (const b of blockers) expect(ids.has(b.parent), `${row} -> ${b.parent}`).toBe(true);
  });

  it('every setting from the index knows its availability', () => {
    for (const item of SETTINGS_INDEX) expect(['object']).toContain(typeof settingAvailabilityOnPage(item.id, facts()));
  });
});

describe('adviceTarget', () => {
  it('a visible setting jumps to its own row, a hidden one to the row that solves it', () => {
    expect(adviceTarget('horloge-status', facts())).toEqual({ page: 'laat-zien', row: 'horloge-status' });
    const unlinked = facts({ watch: watch({ linked: false, sendEnabled: false }) });
    const target = adviceTarget('horloge-status', unlinked);
    expect(target?.reason).toBeTruthy();
    expect(target?.page).toBe('lichaam');
    expect(target?.row).not.toBe('horloge-status');
    expect(adviceTarget('bestaat-niet', facts())).toBeUndefined();
  });
});

describe('adjustedRows', () => {
  it('is empty as long as everything is on the advice', () => {
    expect(adjustedRows(facts().settings).size).toBe(0);
  });

  it('points at the row, also if the setting is in the sheet of a row', () => {
    const s = withSettings({ ambition: 'stevig', strengthModel: { restSound: 'lyre' } }).settings;
    const rows = adjustedRows(s);
    expect(rows.has('ambitie')).toBe(true);
    expect(rows.has('bundel-rusttimer')).toBe(true);
    expect(rows.has('forge-geluid')).toBe(false);
    expect(adjustedRows(s, 'planning').has('ambitie')).toBe(true);
    expect(adjustedRows(s, 'app').size).toBe(0);
  });
});

describe("the row Aangepaste instellingen", () => {
  it("is not there as long as everything is on the advice, and otherwise counts the number", () => {
    expect(rowSummary("aangepast", facts()).hidden).toBe(true);
    const r = rowSummary("aangepast", withSettings({ ambition: "stevig" }));
    expect(r.hidden).toBe(false);
    expect(r.value).toBe("1");
  });
});
