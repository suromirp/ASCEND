import { describe, expect, it } from 'vitest';
import type { GoalDetails, TrainingGoal } from '../../models/goals';
import { addDays, isoWeekday } from '../../utils/dates';
import type { HikeRoad, HikeWeek } from '../planning/hikeRoad';
import { buildGoalDraft } from './goalDraft';
import { trekDemandOf } from './trekDay';
import { exampleOf, exampleRoute, firstTrekDay, keepShelterOpen, packFor, trekFacts, trekGoalHero, trekMountain, trekRoadChart, withDays } from './trekGoalView';

// Made-up dates and routes.
const TODAY = '2027-01-04';
const LEAVE = '2027-07-17';
const DETAILS: GoalDetails = { shelter: 'tent', days: 5, ...exampleRoute('normal', 5), packKg: 14 };
const trek = (details: GoalDetails = DETAILS, date: string | undefined = LEAVE): TrainingGoal => buildGoalDraft({ id: 't', now: '', tile: 'trek', details, date, name: '', priority: 'top', order: 0 });
const week = (n: number, minutes: number | null, hike?: Hike): HikeWeek => ({
  monday: new Date(Date.UTC(2027, 0, 4 + 7 * n)).toISOString().slice(0, 10), minutes,
  ...(minutes === null ? {} : { date: new Date(Date.UTC(2027, 0, 9 + 7 * n)).toISOString().slice(0, 10) }), ...(hike ? { hike: { ...hike, minutes } } : {}),
}) as HikeWeek;
const hike = (metres: number, kg: number, twoDays = false) => ({ metres, kg, twoDays });
type Hike = Omit<NonNullable<HikeWeek['hike']>, 'minutes'>;
const road = (weeks: HikeWeek[], over: Partial<HikeRoad> = {}): HikeRoad => ({ departure: LEAVE, weeks, planned: weeks.length, stops: false, ...over });

describe('what a new trek opens on', () => {
  it('leaves on a Saturday, later for a longer trek', () => {
    const [short, normal, long] = [3, 5, 14].map((days) => firstTrekDay({ shelter: 'tent', days }, TODAY));
    for (const d of [short, normal, long]) expect(isoWeekday(d)).toBe(6);
    expect(short < normal && normal < long).toBe(true);
  });
  it('stands clear of another goal, and gives up when there is never room', () => {
    const first = firstTrekDay(DETAILS, TODAY);
    expect(firstTrekDay(DETAILS, TODAY, (day) => day > addDays(first, 10))).toBe(addDays(first, 14));
    expect(firstTrekDay(DETAILS, TODAY, () => false)).toBe(first);
  });
  it('carries more with a tent than from hut to hut', () => {
    expect(packFor('hut')).toBeLessThan(packFor('tent'));
    expect(packFor('both')).toBe(packFor('tent'));
  });
});

describe('an example route', () => {
  it('is recognised, and grows with the number of days', () => {
    expect(exampleOf(DETAILS)).toBe('normal');
    expect(withDays(DETAILS, 7, 'normal')).toEqual({ ...DETAILS, days: 7, ...exampleRoute('normal', 7) });
  });
  it('is never confused with a route of your own, which keeps its totals', () => {
    const own = { ...DETAILS, distanceKm: 80 };
    expect(exampleOf(own)).toBeUndefined();
    expect(withDays(own, 7, undefined)).toEqual({ ...own, days: 7 });
    expect(exampleOf({ days: 5 })).toBeUndefined();
  });
  it('asks a heavier day each time', () => {
    const minutes = (['easy', 'normal', 'hard'] as const).map((kind) => trekDemandOf(trek({ ...DETAILS, ...exampleRoute(kind, 5) }))!.dayMinutes);
    expect(minutes[0]).toBeGreaterThan(200);
    expect(minutes[0] < minutes[1] && minutes[1] < minutes[2]).toBe(true);
    expect(minutes[2]).toBeLessThan(500);
  });
});

describe('the hero of a trek', () => {
  it('says how long a day of the trek is', () => {
    const { dayMinutes } = trekDemandOf(trek())!;
    expect(trekGoalHero(trek(), TODAY)).toEqual({ label: 'Een dag van je tocht', value: { number: `${Math.floor(dayMinutes / 60)}:${String(dayMinutes % 60).padStart(2, '0')}`, unit: 'uur lopen' }, caption: '700 m omhoog' });
    expect(trekGoalHero(trek({ ...DETAILS, distanceKm: 80 }), TODAY).caption).toBe('700 m omhoog');
  });
  it('without a route it counts the weeks and asks for one', () => {
    expect(trekGoalHero(trek({ shelter: 'tent' }), TODAY)).toMatchObject({ value: { number: 28, unit: 'weken' }, caption: expect.stringContaining('Vul hieronder je dagen en je route in') });
  });
  it('knows a trek that is underway from one that is over', () => {
    const noRoute = trek({ shelter: 'tent', days: 5 }, '2027-01-03');
    expect(trekGoalHero(noRoute, TODAY)).toMatchObject({ value: { state: 'Dag 2 van 5' }, caption: expect.stringMatching(/^Je vertrok op/) });
    for (const goal of [noRoute, trek(DETAILS, '2027-01-03')]) expect(trekGoalHero(goal, '2027-02-20').value).toEqual({ state: 'Voorbij' });
  });
  it('promises nothing without a day', () => {
    const goal = { ...trek({ shelter: 'tent' }) };
    delete goal.targetDate;
    expect(trekGoalHero(goal, TODAY).value).toEqual({ state: 'Nog geen dag' });
  });
});

describe('the road to a trek', () => {
  const demand = trekDemandOf(trek());
  it('tells the runs from the hikes and ends at a day of the trek', () => {
    const chart = trekRoadChart(road([week(0, 50), week(1, 60), week(2, 120, hike(300, 6)), week(3, 200, hike(500, 9)), week(4, 90, hike(300, 9))], { planned: 4 }), demand)!;
    expect(chart).toMatchObject({ lead: 2, light: [4], planned: 4, goal: demand!.dayMinutes, startLabel: '50 min', peak: { index: 3, label: '3:20 uur' } });
    expect(chart.caption).toBe('De eerste 2 weken loop je hard, daarna komen je bergtochten. Het gestreepte stuk is een verwachting en de losse punten zijn je rustigere weken.');
  });
  it('never calls walking and jogging, or a week without a run, running', () => {
    const jog = { walkJog: true as const };
    const caption = (...weeks: HikeWeek[]) => trekRoadChart(road(weeks), demand)!.caption;
    const later = [week(2, 120, hike(300, 6)), week(3, 130, hike(300, 6))];
    expect(caption({ ...week(0, 30), ...jog }, { ...week(1, 32), ...jog }, ...later)).toBe('De eerste 2 weken wandel je en jog je rustig, daarna komen je bergtochten.');
    expect(caption({ ...week(0, 30), ...jog }, week(1, 32), ...later)).toContain('van wandelen en rustig joggen naar hardlopen');
    expect(caption(week(0, null), week(1, 40), ...later)).toBe('Na 2 weken beginnen je bergtochten.');
    expect(caption({ ...week(0, 30), ...jog }, { ...week(1, 32), ...jog })).toContain('Tot je vertrek wandel je, jog je rustig');
  });
  it('a walk you did this week does not make it a hike of the plan', () => {
    const weeks: HikeWeek[] = [{ ...week(0, 95), walked: true }, week(1, 60), week(2, 120, hike(300, 6)), week(3, 200, hike(500, 9))];
    expect(trekRoadChart(road(weeks), demand)).toMatchObject({ lead: 2, caption: expect.stringMatching(/^De eerste 2 weken loop je hard/) });
    expect(trekFacts(road([{ ...week(0, 400), walked: true }, ...weeks.slice(2)]), trek(), demand)[0].value).toBe('3:20');
  });
  it('draws no trek where the plan ends before it, and none without a route', () => {
    const weeks = [week(0, 120, hike(300, 6)), week(1, 130, hike(300, 6))];
    expect(trekRoadChart(road(weeks, { stops: true }), demand)!.goal).toBeUndefined();
    expect(trekRoadChart(road(weeks), undefined)!.goal).toBeUndefined();
  });
  it('says so when there is no hike yet, and draws nothing without a training', () => {
    expect(trekRoadChart(road([week(0, 40), week(1, 45)]), demand)!.caption).toContain('nog geen bergtochten');
    expect(trekRoadChart(road([week(0, null)]), demand)).toBeUndefined();
  });
  describe('on the mountain', () => {
    const goal = trek();
    const weeks = [week(0, 50), week(1, 60), week(2, 120, hike(300, 6)), week(3, 200, hike(500, 9))];
    const step = (w: number, minutes: number) => ({ date: addDays(weeks[w].monday, 5), minutes });
    const view = (all: HikeWeek[], big?: ReturnType<typeof step>) => trekMountain(goal, road(all), big, TODAY);
    it('stands as the same few numbers, with the big step at its own hike', () => {
      expect(view(weeks, step(2, 120))).toMatchObject({
        summit: { title: 'Vertrek 17 jul', sub: 'voorbeeldroute' }, now: { title: 'Nu 50 min', sub: '2 weken hardlopen' },
        first: { title: 'Eerste bergtocht', sub: '2:00 uur, grote stap', warn: true }, top: { title: '3:20 uur', sub: 'langste bergtocht' }, runs: true, drawn: true,
      });
      expect(view(weeks).first).toEqual({ title: 'Eerste bergtocht', sub: '2:00 uur' });
      const later = view(weeks, step(3, 200));
      expect(later.first).toEqual({ title: 'Bergtocht', sub: '3:20 uur, grote stap', warn: true });
      expect(later.top).toBeUndefined();
      expect(view(weeks.slice(2), step(3, 200)).first).toMatchObject({ warn: true });
      // This week's hike is not said twice.
      expect(view(weeks.slice(2), step(2, 120))).toMatchObject({ first: { warn: true } });
      expect(view(weeks.slice(2), step(2, 120)).now).toBeUndefined();
    });
    it('says nothing about now when this week has no training left', () => {
      expect(view([week(0, null), ...weeks.slice(2)])).toMatchObject({ drawn: true, first: { title: 'Eerste bergtocht' } });
      expect(view([week(0, null), ...weeks.slice(2)]).now).toBeUndefined();
    });
    it('never calls walking and jogging running, and promises no hike that is not there', () => {
      expect(view([{ ...week(0, 30), walkJog: true }, ...weeks.slice(1)]).now).toEqual({ title: 'Nu 30 min', sub: '2 weken opbouwen' });
      const hikes = view([week(0, 120, hike(300, 6))]);
      expect([hikes.runs, hikes.first, hikes.top]).toEqual([false, undefined, undefined]);
      expect(view([week(0, 40), week(1, 45)])).toMatchObject({ top: { sub: 'langste training' } });
      expect(view([week(0, 40), week(1, 45)]).first).toBeUndefined();
      // A long run before the hikes is no hike.
      expect(view([week(0, 60), week(1, 300), ...weeks.slice(2)]).top).toEqual({ title: '3:20 uur', sub: 'langste bergtocht' });
    });
    it('holds only the day without a road, and says when that is long ago or far away', () => {
      const flag = (date: string) => trekMountain(trek(DETAILS, date), undefined, undefined, TODAY).summit;
      expect(trekMountain(goal, undefined, undefined, TODAY)).toMatchObject({ drawn: false, summit: { title: 'Vertrek 17 jul' } });
      expect(flag('2027-01-03')).toMatchObject({ title: 'Vertrokken 3 jan' });
      expect(flag('2028-04-15')).toEqual({ title: 'Vertrek 15 apr', sub: '2028, voorbeeldroute' });
    });
  });

});

describe('how hard you train', () => {
  const weeks = [week(0, 50), week(1, 200, hike(500, 9, true)), week(2, 180, hike(800, 12))];
  it('sets the hikes beside the trek', () => {
    const facts = trekFacts(road(weeks), trek(), trekDemandOf(trek()));
    expect(facts.map((f) => [f.title, f.value, f.unit])).toEqual([['Langste bergtocht', '3:20', 'uur'], ['Meeste klimmen', '800', 'm'], ['Zwaarste rugzak', '12', 'kg'], ['Twee dagen achter elkaar', '1', 'keer']]);
    expect(facts[1].sub).toBe('Je tocht: 700 m');
    expect(facts[2].sub).toMatch(/^Je tocht: 14/);
  });
  it('compares with nothing while the route is unknown, and is empty without hikes', () => {
    expect(trekFacts(road(weeks), trek({ shelter: 'tent' }), undefined).every((f) => f.sub === undefined)).toBe(true);
    expect(trekFacts(road([week(0, 50)]), trek(), undefined)).toEqual([]);
  });
});

describe('the hut question that the app still owes you', () => {
  const old: TrainingGoal = { ...trek(), kind: 'trek_hut', details: { ...DETAILS, shelter: 'hut' } };
  const edited: TrainingGoal = { ...old, details: { ...old.details, shelterChosen: true } };
  it('stays open while you change something else, and closes once you choose', () => {
    expect(keepShelterOpen(edited, old, false).details?.shelterChosen).toBeUndefined();
    expect(keepShelterOpen(edited, old, true).details?.shelterChosen).toBe(true);
    expect(keepShelterOpen(edited, edited, false).details?.shelterChosen).toBe(true);
  });
});
