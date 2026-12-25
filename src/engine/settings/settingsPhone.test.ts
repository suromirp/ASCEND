// A phone without vibration or wake lock, and an iPhone without a back button: the settings say so and change nothing.
import { describe, expect, it } from 'vitest';
import { rowContext, rowSummary, SUB_MAX_LENGTH } from './settingsSummary';
import { offeredOptions } from './offeredOptions';
import { isRowShown } from '../../data/settingsLayout';
import { CHOICES } from '../../data/settingsChoices';
import type { PhoneFacts, SettingsFacts } from './summary/summaryTypes';

const IPHONE: PhoneFacts = { vibrates: false, staysAwake: false, appleMobile: true };
const ANDROID: PhoneFacts = { vibrates: true, staysAwake: true, appleMobile: false };

function facts(phone: PhoneFacts | undefined, restAlert: 'vibrate' | 'sound_vibrate' = 'vibrate'): SettingsFacts {
  return {
    today: '2026-12-22', settings: { strengthTrackedExternally: false, introSoundEnabled: true, strengthModel: { restAlert, keepScreenOn: true } }, templates: [],
    dailyTimeBudget: {}, timeBudgetOn: true, pairing: 'automatic', position: null, goal: null, treks: 0, vacations: 0,
    activeInjuries: 0, ambition: { chosen: 'standaard', effective: 'standaard' }, weight: null, watch: null, strengthDurations: [],
    folderSupported: false, folderChosen: false, storage: undefined, snapshots: 0, buildLabel: 'test', longSundayVisible: false,
    ...(phone ? { phone } : {}),
  };
}

const ROWS = ['forge-signaal', 'bundel-rusttimer', 'forge-geluid', 'forge-vooraf', 'forge-oefening-klank', 'forge-scherm', 'trillen'];

describe('settings on a phone that cannot vibrate', () => {
  it('a stored "Alleen trillen" stays and the row says it is silent', () => {
    for (const id of ['forge-signaal', 'bundel-rusttimer']) {
      expect(rowSummary(id, facts(IPHONE)), id).toMatchObject({ value: 'Trillen', sub: 'Deze telefoon trilt niet: je hoort niets' });
    }
    expect(rowSummary('forge-signaal', facts(IPHONE, 'sound_vibrate')).sub).toBeUndefined();
  });

  it('the vibrating rows and the screen row say what this phone cannot do', () => {
    expect(rowSummary('trillen', facts(IPHONE))).toMatchObject({ checked: true, sub: 'Deze telefoon kan niet trillen' });
    expect(rowSummary('forge-scherm', facts(IPHONE))).toMatchObject({ checked: true, sub: 'Deze telefoon kan dat niet' });
    for (const id of ROWS) expect(rowSummary(id, facts(IPHONE)).sub?.length ?? 0, id).toBeLessThanOrEqual(SUB_MAX_LENGTH);
  });

  it('a phone that can, and one we know nothing about, read as before', () => {
    for (const id of ROWS) expect(rowSummary(id, facts(ANDROID)), id).toEqual(rowSummary(id, facts(undefined)));
    expect(rowSummary('trillen', facts(ANDROID)).sub).toBeUndefined();
  });

  it('"Alleen trillen" is not offered without vibration', () => {
    const values = (phone: PhoneFacts) => offeredOptions(CHOICES.restsignaal.options, phone).map((o) => o.value);
    expect(values(IPHONE)).toEqual(['sound_vibrate', 'sound', 'off']);
    expect(values(ANDROID)).toEqual(['sound_vibrate', 'vibrate', 'sound', 'off']);
  });

  it('the back button row is not there on an iPhone', () => {
    const shown = (phone: PhoneFacts) => isRowShown('terugknop', facts(phone).settings, rowContext(facts(phone)));
    expect(shown(IPHONE)).toBe(false);
    expect(shown(ANDROID)).toBe(true);
  });
});

describe('which watch', () => {
  const ctx = (phone: PhoneFacts, watchBrand?: 'garmin' | 'apple') => rowContext({ ...facts(phone), settings: { ...facts(phone).settings, watchBrand } });
  const shown = (id: string, c: ReturnType<typeof ctx>) => isRowShown(id, facts(ANDROID).settings, c);

  it('data fields only with a Garmin: the phone decides until you chose', () => {
    expect(shown('datavelden', ctx(ANDROID))).toBe(true);
    expect(shown('datavelden', ctx(IPHONE))).toBe(false);
    expect(shown('datavelden', ctx(IPHONE, 'garmin'))).toBe(true);
    expect(shown('datavelden', ctx(ANDROID, 'apple'))).toBe(false);
  });

  it('Health Connect is not named on an iPhone', () => {
    expect(shown('health-connect', ctx(IPHONE))).toBe(false);
    expect(shown('health-connect', ctx(ANDROID, 'apple'))).toBe(true);
  });
});
