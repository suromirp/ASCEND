// The pace range stands on the indoor screen and in the Briefing, so it follows the language of the app.
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

async function inLanguage(lang: 'nl' | 'en') {
  vi.resetModules();
  const { setTexts } = await import('../../text/language');
  const { en } = await import('../../text/indoor/en');
  setTexts(lang, { indoor: en });
  const facts = await import('./missionFacts');
  const { indoorWord } = await import('../../text/indoor');
  const { WORKOUTS } = await import('../../data/workoutStructure');
  return { facts, indoorWord, WORKOUTS };
}

describe('the pace range and the easy run in two languages', () => {
  it.each([['nl', '6:55 tot 7:55'], ['en', '6:55 to 7:55']] as const)('%s', async (lang, text) => {
    const { facts } = await inLanguage(lang);
    expect(facts.paceRangeText({ fast: 415, slow: 475 })).toBe(text);
  });
  it('says the pace is no goal in a whole sentence', async () => {
    const { indoorWord, WORKOUTS } = await inLanguage('en');
    const [step] = WORKOUTS.tpl_easy_run.structure;
    expect(indoorWord('detail' in step ? step.detail! : '')).toBe('Pace is not the goal, so run relaxed.');
  });
});
