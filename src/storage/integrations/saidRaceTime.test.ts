import { expect, it } from 'vitest';
import { cleanSettings } from './backupClean/cleanSettings';

it('the time you gave at the start comes back from a back-up whole, or not at all', () => {
  const said = { date: '2027-01-04', km: 10, minutes: 55 };
  const fine = { n: 0 };
  expect([cleanSettings({ saidRaceTime: said }, fine)?.saidRaceTime, fine.n]).toEqual([said, 0]);
  const skipped = { n: 0 };
  expect([cleanSettings({ saidRaceTime: { ...said, minutes: 'snel' } }, skipped)?.saidRaceTime, skipped.n]).toEqual([undefined, 1]);
});
