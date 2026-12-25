import { describe, expect, it } from 'vitest';
import { guideMenu, type GuideMenuInput } from './guideMenu';

const plan = {
  weeks: [
    { week: 1, minutes: 40, note: 'n', current: false },
    { week: 2, minutes: 45, note: 'n', current: true },
    { week: 3, minutes: 50, note: 'n', current: false },
  ],
};

const everything: GuideMenuInput = {
  plan,
  easeOffCount: 1,
  modalityCount: 3,
  backgroundCount: 4,
  hasGear: true,
  sourceCount: 2,
};
const empty: GuideMenuInput = { easeOffCount: 0, modalityCount: 0, backgroundCount: 0, hasGear: false, sourceCount: 0 };

const ids = (i: GuideMenuInput) => guideMenu(i).map((r) => r.id);

describe('list of the sheet Waarom deze training', () => {
  it('all rows: four at most, in one list without groups', () => {
    expect(ids(everything)).toEqual(['teZwaar', 'varianten', 'weken', 'achtergrond']);
  });

  it('lines under the rows are facts from the plan', () => {
    const rows = guideMenu(everything);
    const sub = (id: string) => rows.find((r) => r.id === id)?.sub;
    expect(sub('varianten')).toBe('3 opties');
    expect(sub('weken')).toBe('Week 2 van 3');
    expect(sub('achtergrond')).toBe('4 delen, 2 bronnen');
    expect(sub('teZwaar')).toBeUndefined();
  });

  it('enkelvoud', () => {
    const rows = guideMenu({ ...everything, modalityCount: 1, backgroundCount: 1, sourceCount: 1 });
    expect(rows.find((r) => r.id === 'varianten')?.sub).toBe('1 optie');
    expect(rows.find((r) => r.id === 'achtergrond')?.sub).toBe('1 deel, 1 bron');
  });

  it('no row leaves the sheet: places are on the training screen and in the Briefing', () => {
    expect(guideMenu(everything).some((r) => 'page' in r)).toBe(false);
  });

  it('nothing double with the training screen or Je horloge: no steps, places, Garmin or data fields', () => {
    const rows = guideMenu(everything).map((r) => r.id as string);
    for (const gone of ['stappen', 'plekken', 'garmin', 'datavelden']) expect(rows).not.toContain(gone);
  });

  it('without a plan only Achtergrond en bronnen', () => {
    expect(ids({ ...empty, backgroundCount: 2 })).toEqual(['achtergrond']);
  });

  it('nothing to read: no rows', () => {
    expect(guideMenu(empty)).toEqual([]);
  });
});
