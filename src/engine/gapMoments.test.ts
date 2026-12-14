import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../models/goals';
import { GAP_NEWS_SHIFT, gapGoalOf, newTestSentence, racePaceSentence, resolveGapMoments, setTimeSentence } from './gapMoments';
import { racePaces } from './racePaces';
import { PREDICTION_SPREAD, type TestResult } from './racePrediction';
import { buildGoalDraft } from './goalDraft';

// Alle getallen zijn nagemaakt: een 10 km in 45:00 op 20 maart 2027 (de testdata van 28 oktober).
const TODAY = '2026-12-14';
const RACE = '2027-03-20';
const test = (date: string, minutes: number): TestResult => ({ date, km: 5, minutes });
const paces = (...tests: TestResult[]) => racePaces(tests, 10);
const input = (p: ReturnType<typeof paces>, target: number | null = 45) => ({ paces: p, km: 10, targetMinutes: target ?? undefined, raceDate: RACE, today: TODAY, growth: 'average' as const });

describe('gapMoments: moment 1, onder het veld van de doeltijd (I-435)', () => {
  it('noemt het gat als droog feit, met dezelfde rekening als de kaart', () => {
    const s = setTimeSentence(input(paces(test('2026-12-01', 26 + 42 / 60))))!;
    expect(s).toMatch(/^Je verwachte tijd nu is 55:\d\d\. Rond 20 maart haal je bij gemiddelde groei ongeveer 5\d:\d\d\. Je doeltijd blijft zoals jij hem kiest\.$/);
  });

  it('zegt voorzichtige groei als je dat koos', () => {
    const s = setTimeSentence({ ...input(paces(test('2026-12-01', 26 + 42 / 60))), growth: 'careful' })!;
    expect(s).toContain('voorzichtige groei');
  });

  it('zwijgt zonder test, zonder doeltijd, zonder datum en bij een twijfeltest', () => {
    expect(setTimeSentence(input(undefined))).toBeUndefined();
    expect(setTimeSentence(input(paces(test('2026-12-01', 27)), null))).toBeUndefined();
    expect(setTimeSentence({ ...input(paces(test('2026-12-01', 27))), raceDate: undefined })).toBeUndefined();
    expect(setTimeSentence({ ...input(paces(test('2026-10-01', 26), test('2026-12-01', 29))) })).toBeUndefined();
  });

  it('zwijgt als de doeltijd binnen de band ligt: daar is niets te melden', () => {
    expect(setTimeSentence(input(paces(test('2026-12-01', 26 + 42 / 60)), 56))).toBeUndefined();
  });

  it('zwijgt als de wedstrijd voorbij is', () => {
    expect(setTimeSentence({ ...input(paces(test('2026-12-01', 27))), raceDate: '2026-12-01' })).toBeUndefined();
  });

  it('gebruikt nooit een oordeel over het doel', () => {
    const s = setTimeSentence(input(paces(test('2026-12-01', 27))))!;
    expect(s).not.toMatch(/ambiti|onrealisti|haalbaar|[\u2013\u2014]/i);
  });
});

describe('gapMoments: moment 2, na een test die iets nieuws zegt', () => {
  const before = paces(test('2026-10-20', 29.75));
  const after = paces(test('2026-10-20', 29.75), test('2026-12-10', 26 + 42 / 60));

  it('zegt hoeveel sneller je verwachte tijd werd', () => {
    const s = newTestSentence({ ...input(after), previous: before })!;
    expect(s).toMatch(/^Deze test zet je verwachte tijd op 55:\d\d, \d:\d\d sneller dan de vorige\. Bij gemiddelde groei haal je rond 20 maart ongeveer 5\d:\d\d\.$/);
  });

  it('zwijgt bij een test gelijk aan de vorige en bij een verschuiving binnen de testruis', () => {
    const same = paces(test('2026-10-20', 29.75), test('2026-12-10', 29.75));
    expect(newTestSentence({ ...input(same), previous: before })).toBeUndefined();
    const tiny = paces(test('2026-10-20', 29.75), test('2026-12-10', 29.75 * (1 - GAP_NEWS_SHIFT / 2)));
    expect(newTestSentence({ ...input(tiny), previous: before })).toBeUndefined();
  });

  it('zwijgt na een korte nacht, ook bij echt nieuws', () => {
    expect(newTestSentence({ ...input(after), previous: before })).toBeDefined();
    expect(newTestSentence({ ...input(after), previous: before, afterShortNight: true })).toBeUndefined();
  });

  it('zwijgt bij een langzamere test en zonder vorige test', () => {
    const slower = paces(test('2026-10-20', 26.5), test('2026-12-10', 27));
    expect(newTestSentence({ ...input(slower), previous: paces(test('2026-10-20', 26.5)) })).toBeUndefined();
    expect(newTestSentence({ ...input(after), previous: undefined })).toBeUndefined();
  });

  it('zwijgt bij een doel dat al binnen de band lag, ook na een snellere test', () => {
    expect(newTestSentence({ ...input(after, 60), previous: before })).toBeUndefined();
  });

  it('noemt het ook als je doeltijd van buiten naar binnen de band komt, zonder grote verschuiving', () => {
    // 60:00 naar 58:30 is 2,5%: onder de testruis. Een doeltijd van 53:30 ligt daarna net binnen de band.
    const prev = paces(test('2026-10-20', 60 / 2 ** 1.06 * 1));
    const now = paces(test('2026-10-20', 60 / 2 ** 1.06), test('2026-12-10', 58.5 / 2 ** 1.06));
    expect(newTestSentence({ ...input(prev), previous: undefined })).toBeUndefined();
    const s = newTestSentence({ ...input(now, 53.5), previous: prev })!;
    expect(s).toMatch(/^Deze test zet je verwachte tijd op 58:30, 1:30 sneller dan de vorige\./);
    // Zonder dat de doeltijd de band in komt, zegt zo'n kleine verschuiving niets.
    expect(newTestSentence({ ...input(now, 45), previous: prev })).toBeUndefined();
  });

  it('gebruikt de testruis van 3,5% en laat de spreiding van de kaart op 2,5%', () => {
    expect(GAP_NEWS_SHIFT).toBe(0.035);
    expect(PREDICTION_SPREAD).toBe(0.025);
  });
});

describe('gapMoments: moment 4, het wedstrijdtempo op je verwachte tijd', () => {
  const goal = { goalId: 'g', km: 10, targetMinutes: 45, raceDate: RACE };
  const p = paces(test('2026-12-01', 26 + 42 / 60));

  it('staat vanaf het begin van het wedstrijdblok (acht weken voor de wedstrijdweek)', () => {
    // De wedstrijdweek begint op 15 maart 2027; acht weken eerder is 18 januari.
    expect(racePaceSentence({ goal, paces: p, date: '2027-01-18' })).toMatch(/^Wedstrijdtempo op je verwachte tijd: 55:\d\d op 10 km, ongeveer 5:3\d per km\.$/);
    expect(racePaceSentence({ goal, paces: p, date: '2027-01-17' })).toBeUndefined();
    expect(racePaceSentence({ goal, paces: p, date: RACE })).toBeDefined();
    expect(racePaceSentence({ goal, paces: p, date: '2027-03-21' })).toBeUndefined();
  });

  it('zwijgt na een korte nacht', () => {
    expect(racePaceSentence({ goal, paces: p, date: '2027-02-01', afterShortNight: true })).toBeUndefined();
    expect(racePaceSentence({ goal, paces: p, date: '2027-02-01', afterShortNight: false })).toBeDefined();
  });

  it('zwijgt zonder doel, zonder test en bij een twijfeltest', () => {
    expect(racePaceSentence({ goal: undefined, paces: p, date: '2027-02-01' })).toBeUndefined();
    expect(racePaceSentence({ goal, paces: undefined, date: '2027-02-01' })).toBeUndefined();
    expect(racePaceSentence({ goal, paces: paces(test('2026-10-01', 26), test('2026-12-01', 29)), date: '2027-02-01' })).toBeUndefined();
  });
});

describe('gapMoments: de instelling en het doel', () => {
  it('staat op vaste momenten tot je iets anders kiest', () => {
    expect(resolveGapMoments(undefined)).toBe('moments');
    expect(resolveGapMoments('setting')).toBe('setting');
    expect(resolveGapMoments('never')).toBe('never');
    expect(resolveGapMoments('altijd')).toBe('moments');
  });

  it('kiest de eerstvolgende hardloopwedstrijd met afstand, doeltijd en datum die nog komt', () => {
    const mk = (id: string, date: string, targetMinutes?: number): TrainingGoal => buildGoalDraft({ id, now: '2026-11-01T10:00:00.000Z', tile: 'run_race', details: { variant: '10k', targetMinutes }, date, name: id, priority: 'top', order: 0 });
    const goals = [mk('later', '2027-05-01', 50), mk('zonder', '2027-02-01'), mk('eerst', RACE, 45), mk('voorbij', '2026-12-01', 50)];
    expect(gapGoalOf(goals, TODAY)).toEqual({ goalId: 'eerst', km: 10, targetMinutes: 45, raceDate: RACE });
    expect(gapGoalOf([], TODAY)).toBeUndefined();
  });
});
