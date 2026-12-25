// The card "Je tocht staat op hutten. Klopt dat?" only starts a proposal for "Tent" and "Beide"
// and never changes the goal itself. Every answer records that it was asked, but for those two
// only once the outcome is in. Made-up state.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import cardSrc from './ShelterCheck.tsx?raw';
import answerSrc from './shelterCheckAnswer.ts?raw';
import { describe, expect, it, vi } from 'vitest';
// oxlint-disable-next-line import/no-duplicates -- shelterCheckAnswer.ts is read as text too
import { answerShelterCheck } from './shelterCheckAnswer';

describe('an answer to the question about huts', () => {
  it('Klopt records it at once and starts no proposal', () => {
    const recordAsked = vi.fn();
    const choose = vi.fn();
    answerShelterCheck('klopt', { recordAsked, choose });
    expect(recordAsked).toHaveBeenCalledTimes(1);
    expect(choose).not.toHaveBeenCalled();
  });

  for (const shelter of ['tent', 'both'] as const) {
    it(`${shelter}: only a proposal, recorded only on Akkoord or Liever niet`, () => {
      const recordAsked = vi.fn();
      let outcome: { onStored: () => void; onDeclined: () => void } | undefined;
      const choose = vi.fn((_s: string, o: { onStored: () => void; onDeclined: () => void }) => { outcome = o; });
      answerShelterCheck(shelter, { recordAsked, choose });
      expect(choose).toHaveBeenCalledWith(shelter, expect.anything());
      // Nothing recorded at the tap: if the proposal fails the question stays.
      expect(recordAsked).not.toHaveBeenCalled();
      outcome!.onStored();
      expect(recordAsked).toHaveBeenCalledTimes(1);
      outcome!.onDeclined();
      expect(recordAsked).toHaveBeenCalledTimes(2);
    });
  }
});

// The buttons of the card go to the answer above and never touch the goal directly.
const updateGoal = vi.fn();
const updateSettings = vi.fn(() => Promise.resolve());
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    trainingGoals: [{ id: 'g1', name: 'Lange tocht', status: 'active', targetDate: '2027-03-15', kind: 'trek_hut', details: { shelter: 'hut' }, requirements: [], createdAt: '2026-05-01T08:00:00Z', updatedAt: '2026-05-01T08:00:00Z' }],
    goalMilestones: [{ goalId: 'g1' }], settings: {}, updateSettings, updateGoal,
  }),
}));
vi.mock('../../settings/useShelterChange', () => ({ useShelterChange: () => ({ choose: vi.fn(), note: null, busy: false, sheet: null }) }));

describe('the card', () => {
  it('is there for a trek on huts without own choice, with the three buttons', async () => {
    const { ShelterCheck } = await import('./ShelterCheck');
    const html = renderToStaticMarkup(createElement(ShelterCheck));
    expect(html).toContain('Je tocht staat op hutten. Klopt dat?');
    for (const b of ['Klopt', 'Tent', 'Beide']) expect(html).toContain(`>${b}<`);
  });

  it('never calls the goal itself: no updateGoal, no withShelter, no storing of goals', () => {
    const src = cardSrc + answerSrc;
    expect(src).not.toMatch(/\bupdateGoal\b|\bwithShelter\b|TrainingGoalsRepo|putGoal|saveGoal/);
    // "Tent" and "Beide" go to the proposal through the answer.
    expect(cardSrc).toMatch(/choose: change\.choose/);
    expect(updateGoal).not.toHaveBeenCalled();
  });
});
