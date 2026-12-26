// A route for a run fits the time of the training, with climb counted (2026-12-23-route-fits-the-time.md).
import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { RoutePoint, RouteFn, RouteProposal, RouteTarget } from '../../models/route';
import { setFixedSessionMinutes } from '../planning/substitutions';
import { distanceLine } from '../today/missionFacts';
import { todayMission } from '../today/todayMission';
import { rankSavedRoutes, suggestPlace } from './places';
import { composeOutAndBack } from './planner/hillRepeats';
import { fitsDistance, tooShort } from './planner/loopScore';
import { withinLoopBand } from './planner/loopBand';
import { proposalFacts, proposalNotes, runTimeMark } from './planner/proposalText';
import { proposeRoutes } from './planner/proposeRoutes';
import { flatMeters, runMinutes } from './planner/runTime';
import { searchTarget } from './routeAdjust';
import { outdoorPlus } from './routeClimbPlan';
import { metersBetween } from './routeGeometry';
import { loopLines, loopMark, noLoopLine } from './routeSheet';
import { routeTarget, targetText } from './routeTarget';

const DATE = '2026-11-12';
const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;
const easy = byId('tpl_easy_run');
const long = byId('tpl_long_run');

const log = (templateId: string, day: string, km: number, minutes: number, climb = 0): SessionLog => ({
  id: `${templateId}${day}`, templateId, completedDate: day, type: 'cardio', variant: 'full', durationMinutes: minutes,
  cardioData: { modality: 'running', durationMinutes: minutes, distanceKm: km, elevationGainM: climb },
} as unknown as SessionLog);
const loop = (distanceM: number, ascentM: number, extra: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM, ascentM, repeatedShare: 0, ...extra });
// 60 minutes at 6:00 per km: 10 km on the flat.
const hour: RouteTarget = { distanceKm: 10, ascentM: 0, overLimit: 0.03, run: { paceSecKm: 360, flatKm: 10, minutes: 60 } };

afterEach(() => setFixedSessionMinutes([]));

describe('the distance of a run on time', () => {
  it('takes kilometres off for the climb the training asks', () => {
    // 75 minutes at 6:30 is 11.5 km on the flat; 300 m of climb costs 1.5 km.
    const t = routeTarget({ template: long, date: DATE });
    expect(t.run?.flatKm).toBeCloseTo(11.54, 2);
    expect(t.distanceKm).toBe(10);
    expect(routeTarget({ template: long, date: DATE, loweredAscentM: 0 }).distanceKm).toBe(11.5);
  });

  it('a hilly past and a flat past of the same runner give the same distance', () => {
    const flat = [log('tpl_easy_run', '2026-11-05', 10, 60)];
    const hilly = [log('tpl_easy_run', '2026-11-05', 9, 60, 200)];
    const of = (logs: SessionLog[]) => routeTarget({ template: easy, date: DATE, logs });
    expect(of(hilly).run?.paceSecKm).toBeCloseTo(360, 5);
    expect(of(hilly)).toEqual(of(flat));
  });

  it('a training with a fixed or shortened length gets that length, not the one of the template', () => {
    setFixedSessionMinutes([{ templateId: long.id, scheduledDate: DATE, plannedMinutes: 50 }]);
    const t = routeTarget({ template: long, date: DATE, loweredAscentM: 0 });
    expect(t.distanceKm).toBe(7.5);
    expect(targetText(t)).toBe('50 minuten, ongeveer 7,5 km');
  });

  it('without runs of this training your own easy runs go before the test and the default', () => {
    const logs = [log('tpl_easy_run', '2026-11-05', 5, 40)];
    expect(routeTarget({ template: long, date: DATE, logs, testPace: { fast: 330, slow: 350 } }).run?.paceSecKm).toBeCloseTo(480, 5);
  });

  it('walking and jogging in turn is slower than running', () => {
    const t = routeTarget({ template: { ...byId('tpl_walk_jog'), durationVariants: { full: 20 } }, date: DATE });
    expect(t.run?.paceSecKm).toBeCloseTo(576, 5);
    expect(t.distanceKm).toBe(2);
  });

  it('longer and shorter move the time along', () => {
    expect(searchTarget(hour, 1).run?.flatKm).toBe(11);
    expect(searchTarget({ ...hour, run: { paceSecKm: 360 } }, 1).run).toEqual({ paceSecKm: 360 });
  });
});

describe('a loop is judged on its time', () => {
  it('8 km with 400 m of climb fills the hour, 10 km with 400 m does not fit', () => {
    expect(flatMeters(loop(8000, 400))).toBe(10_000);
    expect(runMinutes(loop(8000, 400), hour)).toBe(60);
    expect(fitsDistance(loop(8000, 400), hour)).toBe(true);
    expect(withinLoopBand(loop(8000, 400), hour)).toBe(true);
    expect(fitsDistance(loop(10_000, 400), hour)).toBe(false);
    expect(tooShort(loop(8000, 0), hour)).toBe(true);
  });

  it('a training that asks a distance stays on distance and only shows the time', () => {
    const byKm: RouteTarget = { ...hour, run: { paceSecKm: 360 } };
    expect(fitsDistance(loop(10_000, 400), byKm)).toBe(true);
    expect(proposalFacts(loop(10_000, 400), byKm)).toContain('ongeveer 1 uur 10');
    expect(proposalNotes(loop(12_500, 0, { style: 'simple' }), byKm)).toEqual(['Langer dan de 10 km van je training.']);
  });

  it('says the expected time of every loop, and in amber when it is clearly off', () => {
    const fits = loop(9500, 60);
    expect(proposalFacts(fits, hour)).toContain('ongeveer 59 minuten');
    expect(proposalNotes(fits, hour)).toEqual([]);
    const off = loop(10_000, 400);
    const notes = proposalNotes(off, hour);
    expect(notes).toEqual(['Deze route duurt ongeveer 1 uur 10, langer dan je training van 1 uur.']);
    expect(loopLines(off, hour, notes).warn).toEqual(notes);
    expect(proposalNotes(loop(7000, 0), hour)).toEqual(['Deze route duurt ongeveer 42 minuten, korter dan je training van 1 uur.']);
    // The sentence says it, so the number beside the distance stays away.
    expect(loopMark(off, hour)).toBeUndefined();
    // In a row to choose from there is no sentence, so there the difference stands beside it.
    expect([runTimeMark(off, hour), runTimeMark(loop(7000, 0), hour), runTimeMark(fits, hour)]).toEqual(['12 min langer', '18 min korter', undefined]);
    expect(noLoopLine(hour)).toBe('Hier ligt geen rondje van 1 uur.');
  });

  it('repeats that reach the climb leave the rest for easy running around it', () => {
    const hills: RouteTarget = { ...hour, distanceKm: 9, ascentM: 200, hillRepeats: true };
    const p = loop(6500, 200, { style: 'simple', repeats: 8 });
    const notes = proposalNotes(p, hills);
    expect(notes).toContain('De rest van je 1 uur loop je rustig, vooraf en achteraf.');
    expect(loopLines(p, hills, notes).warn).toEqual([]);
    // Cut short by its length, or far too short: then it is said as too short.
    expect(proposalNotes(loop(3000, 100, { style: 'simple', repeats: 2 }), hills).some((n) => n.startsWith('Deze route duurt'))).toBe(true);
  });

  it('a stored route is judged the same way', () => {
    const at = [{ lat: 50, lon: 5 }, { lat: 50, lon: 5 }];
    const saved = (id: string, distanceM: number, ascentM: number) => ({ id, placeId: 'p', name: id, source: 'proposal' as const, distanceM, ascentM, points: at, createdAt: '2026-01-05' });
    const ranked = rankSavedRoutes([saved('hilly', 10_000, 400), saved('shorter', 8200, 330)], hour);
    expect(ranked.map((r) => [r.route.id, r.fits])).toEqual([['shorter', true], ['hilly', false]]);
  });

  it('never says a rounded time that contradicts itself', () => {
    const minutes = (m: number, loopBand?: number): RouteTarget => ({ distanceKm: m / 6, ascentM: 0, run: { paceSecKm: 360, flatKm: m / 6, minutes: m }, ...(loopBand ? { loopBand } : {}) });
    const simple = (m: number) => loop(m, 0, { style: 'simple' });
    // A few minutes off is not worth a word: 3 minutes, or a tenth of a long run.
    expect(proposalNotes(simple(2960), minutes(20))).toEqual([]);
    expect(proposalNotes(simple(3700), minutes(20))).toEqual([]);
    expect(proposalNotes(simple(6300), minutes(40, 0.05))).toEqual([]);
    expect(proposalNotes(simple(5500), minutes(35, 0.05))).toEqual([]);
    expect(proposalNotes(simple(2500), minutes(20))).toEqual(['Deze route duurt ongeveer 15 minuten, korter dan je training van 20 minuten.']);
    expect(proposalNotes(simple(4200), minutes(20))).toEqual(['Deze route duurt ongeveer 25 minuten, langer dan je training van 20 minuten.']);
    expect(proposalNotes(simple(5700), minutes(40, 0.05))).toEqual(['Deze route duurt ongeveer 34 minuten, korter dan je training van 40 minuten.']);
    // Every loop outside the band, at every length: the two times differ, in the direction the line says.
    const read = (s: string) => { const [, h, m] = /(?:(\d+) uur ?)?(\d+)?/.exec(s) as RegExpExecArray; return Number(h ?? 0) * 60 + Number(m ?? 0); };
    for (let asked = 15; asked <= 200; asked++) {
      for (const off of [0.7, 0.85, 0.89, 0.94, 1.06, 1.11, 1.2, 1.5]) {
        const [line] = proposalNotes(simple((asked / 6) * 1000 * off), minutes(asked, 0.05));
        // A line exactly where the difference is past the quiet band, and silence inside it.
        const gap = Math.abs(off - 1) * asked - Math.max(3, asked * 0.1);
        if (Math.abs(gap) > 0.01) expect(!!line, `${asked} minutes, ${off}`).toBe(gap > 0);
        if (!line) continue;
        const [, a, way, b] = /ongeveer (.*), (korter|langer) dan je training van (.*)\./.exec(line) as RegExpExecArray;
        expect(Math.sign(read(a) - read(b)), line).toBe(way === 'korter' ? -1 : 1);
      }
    }
  });

  it('at the shortest and longest route equal times say nothing', () => {
    const t = (m: number, flatKm: number): RouteTarget => ({ distanceKm: flatKm, ascentM: 0, run: { paceSecKm: 390, flatKm, minutes: m } });
    expect(proposalNotes(loop(700, 0, { style: 'simple' }), t(5, 1))).toEqual([]);
    expect(proposalNotes(loop(45_800, 0, { style: 'simple' }), t(300, 40))).toEqual([]);
  });

  it('a few minutes left after the repeats is no easy running to add', () => {
    const hills: RouteTarget = { distanceKm: 2, ascentM: 120, hillRepeats: true, run: { paceSecKm: 360, flatKm: 17 / 6, minutes: 17 } };
    expect(proposalNotes(loop(1940, 120, { style: 'simple', repeats: 6 }), hills).join(' ')).not.toContain('De rest van je');
  });

  it('after Langer or Korter the line speaks of what you asked, not of another training', () => {
    expect(proposalNotes(loop(6000, 0), searchTarget(hour, -3))).toEqual(['Deze route duurt ongeveer 36 minuten, korter dan je vroeg.']);
    expect(proposalNotes(loop(11_000, 0), searchTarget(hour, 3))).toEqual(['Deze route duurt ongeveer 1 uur 5, korter dan je vroeg.']);
  });

  it('a training keeps its own minutes past the longest and shortest route', () => {
    setFixedSessionMinutes([{ templateId: easy.id, scheduledDate: DATE, plannedMinutes: 5 }]);
    expect(targetText(routeTarget({ template: easy, date: DATE }))).toMatch(/^5 minuten/);
  });

  it('a hilly route at your start that takes the time needs no drive', () => {
    const start = { lat: 50, lon: 5 };
    const place = (id: string, lat: number) => ({ id, name: id, lat, lon: 5, source: 'search' as const, createdAt: '2026-01-05' });
    const saved = (placeId: string, distanceM: number, ascentM: number) => ({ id: `r_${placeId}`, placeId, name: placeId, source: 'proposal' as const, distanceM, ascentM, points: [start, start], createdAt: '2026-01-05' });
    const need = { kind: 'long' as const, distanceKm: 15, ascentM: 0, minutes: 90, overLimit: 0.03, run: { paceSecKm: 360, flatKm: 15, minutes: 90 } };
    const places = [place('Hier', 50), place('Ver', 50.3)];
    expect(suggestPlace(need, places, [saved('Hier', 11_500, 650), saved('Ver', 14_800, 0)], start, 100)).toBeUndefined();
    expect(suggestPlace(need, places, [saved('Ver', 14_800, 0)], start, 100)?.place.id).toBe('Ver');
  });

  it('out and back turns where the time is right, also when the climb comes late', () => {
    // 4 km flat, then a slope of 15 or 30 percent.
    for (const slope of [0.15, 0.3]) {
      const points = Array.from({ length: 301 }, (_, i) => ({ lat: 50 + (i * 25) / 111_195, lon: 5, ele: Math.max(0, i * 25 - 4000) * slope }));
      const made = composeOutAndBack({ source: 'brouter', points }, hour);
      expect(Math.abs(flatMeters(made!) - 10_000)).toBeLessThan(150);
    }
  });

  it('Vandaag names the same distance as the route, also before your first long run', () => {
    expect(distanceLine(60, { fast: 360, slow: 360 }, false, 300)).toBe('Met 300 m klimmen is dat ongeveer 9 km.');
    const logs = [log('tpl_easy_run', '2026-11-05', 7.5, 60)];
    const paces = { easy: { fast: 330, slow: 350 }, test: { date: '2026-10-10' } } as never;
    const t = routeTarget({ template: long, date: DATE, logs, testPace: { fast: 330, slow: 350 }, loweredAscentM: 0 });
    const m = todayMission({ template: long, date: DATE, today: DATE, program: null, templates, logs, paces, minutes: 75, exerciseCount: undefined, loweredAscentM: 0 });
    expect(t.distanceKm).toBe(9.5);
    expect(m.paceNote).toContain('Dat is ongeveer 9 tot 10 km');
  });

  it('a slope from the guide counts the climb of every repeat', () => {
    const spot = { id: 's', name: 'Testhelling', kind: 'Heuvel', lat: 50, lon: 5, climbM: 20, climbs: [{ lengthM: 200 }], uses: ['bergop'] } as never;
    const at = (run: RouteTarget['run']) => outdoorPlus({ outdoor: undefined, target: { distanceKm: 5, ascentM: 400, run }, from: { lat: 50, lon: 5 }, spots: [spot], driveLimitMin: 30 });
    // 5 km: 12 repeats of 400 m; on time each repeat costs 500 m.
    expect(at({ paceSecKm: 360 })?.facts).toContain('12 keer');
    expect(at({ paceSecKm: 360, flatKm: 5 })?.facts).toContain('10 keer');
    expect(at({ paceSecKm: 360, flatKm: 5 })?.facts).toContain('Meer past niet in 30 minuten');
  });
});

// A made-up land: waves of `high` metres.
const land = (high: number): RouteFn => async (way) => {
  const points: RoutePoint[] = [];
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1], way[i]];
    const n = Math.max(2, Math.ceil(metersBetween(a, b) / 25));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const p = { lat: a.lat + ((b.lat - a.lat) * k) / n, lon: a.lon + ((b.lon - a.lon) * k) / n };
      points.push({ ...p, ele: 200 + high * Math.sin((p.lon - 5) * 170) * Math.cos((p.lat - 50) * 290) });
    }
  }
  return { ok: true, line: { source: 'brouter', points } };
};

describe('the search', () => {
  it.each([[0], [20], [60]])('finds loops within a tenth of the time in land with waves of %i m', async (high) => {
    for (const template of [easy, long]) {
      const target = routeTarget({ template, date: DATE });
      const plans = await proposeRoutes({ start: { lat: 50, lon: 5 }, target }, land(high));
      for (const o of [plans.simple, plans.adventure]) {
        expect(o.ok).toBe(true);
        if (o.ok) expect(withinLoopBand(o.proposal, target), `${template.id} ${o.proposal.style} ${Math.round(o.proposal.distanceM)} m, ${Math.round(o.proposal.ascentM)} up`).toBe(true);
      }
    }
  });
});
