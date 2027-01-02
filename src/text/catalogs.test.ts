import { describe, expect, it } from 'vitest';
import { DEFAULT_LANGUAGE, LANGUAGES } from './language';
import { collect } from './collect';
import { loadTexts } from './loadTexts';

// Everything is found on disk: a new domain or a new language needs no line here.
const FILES = import.meta.glob<Record<string, object>>(['./*/*.ts', '!./*/index.ts', '!./*/*.test.ts'], { eager: true });
const INDEXES = import.meta.glob<string>('./*/index.ts', { query: '?raw', import: 'default', eager: true });
const of = (code: string) => collect(Object.fromEntries(Object.entries(FILES).filter(([path]) => path.endsWith(`/${code}.ts`))));
const dutch = of(DEFAULT_LANGUAGE);
const others = LANGUAGES.filter((code) => code !== DEFAULT_LANGUAGE);

// The same as in Dutch on purpose, per language. A new entry here is a decision, not a way out.
const SAME: Partial<Record<string, string[]>> = { en: ['briefing.perKm', 'briefing.words.title', 'routeWay.other.west', 'routeWay.details.compass.6', 'indoor.belt.hard', 'indoor.words.Hard', 'indoor.words.hard', 'indoor.words.RPE 8-9', 'routeStart.minutes', 'routeStart.km', 'strongerGoal.steps.kg', 'routeStart.minutesShort', 'blockReview.focus.week', 'wholeBody.name', 'strengthBlock.layout.pushDay', 'strengthBlock.layout.pullDay', 'strengthBlock.emphasis.next', 'core.minutes', 'creatine.title', 'creatine.word', 'trekGoal.route', 'gymWeights.kg', 'guide.start', 'guide.km', 'guide.marked', 'guide.tones.marimba', 'weather.reason.warm', 'weather.rules.warm', 'weather.rules.wind', 'weather.sun.index', 'weather.warning.atPlace', 'weather.place.line', 'weather.place.at', 'watch.brand.garmin', 'watch.brand.apple', 'watch.brand.androidShort', 'watch.check.hrv', 'threshold.methods.modifiedDmax.label', 'threshold.methods.modifiedDmax.short', 'threshold.course.source.intervals.icu', 'threshold.heart.zones.3', 'runDetail.zone.4', 'strengthBlock.screen.bar.push', 'strengthBlock.screen.bar.pull', 'strengthBlock.screen.bar.blocks', 'strengthBlock.screen.bar.test', 'strengthBlock.screen.bar.race', 'strengthBlock.screen.bar.other', 'gymWeights.gear.tabs.dumbbells', 'gymWeights.gear.count', 'runGoal.distances.5k', 'runGoal.distances.10k', 'why.picture.tone.hard', 'guide.zone', 'guide.steps.zone', 'guide.wayMinutes', 'heartStrap.bpm', 'heartStrap.zone', 'zone2Runs.ground.answers.trail', 'standing.minutes', 'standing.km', 'standing.metres', 'standing.spots.hamstring', 'standing.spots.quadriceps', 'standing.begin.what', 'standing.strength.kg', 'start.run.km', 'start.time.setting.value', 'doneScreen.sets.kg', 'doneScreen.sets.count', 'forgeLock.kg', 'forgeLock.setShort', 'forgeLock.setting.keywords.0', 'forgeLock.setting.keywords.4', 'forgeLock.setting.keywords.5', 'forgeLock.setting.keywords.8', 'forgeLock.unlock', 'weatherPage.facts.wind', 'weatherPage.routeWind.km', 'shortVersion.muscles.biceps', 'shortVersion.muscles.triceps', 'shortVersion.sets', 'offline.mb', 'offline.routes.online'] };
const DUTCH = /\b(de|het|een|en|je|van|voor|niet|geen|met|naar|uit|bij|vandaag|morgen|graden|uur|weer|kan|wordt|zijn|je|jouw)\b/i;

type Leaf = [path: string, nl: unknown, other: unknown];
function leaves(path: string, nl: unknown, other: unknown): Leaf[] {
  if (typeof nl === 'object' && nl !== null) {
    expect(Object.keys((other ?? {}) as object).sort(), path).toEqual(Object.keys(nl).sort());
    return Object.entries(nl).flatMap(([key, value]) => leaves(`${path}.${key}`, value, (other as Record<string, unknown>)[key]));
  }
  return [[path, nl, other]];
}

/** A value per argument that no text holds by itself, so a text that forgets one is seen. */
const ARGS = [7101, 7202, 7303, 7404, 7505];
const say = (text: unknown, args: readonly unknown[]) => (typeof text === 'function' ? String((text as (...a: unknown[]) => unknown)(...args)) : String(text));

describe('the catalogs', () => {
  it('every folder is a domain: Dutch texts, an index that picks under the name of the folder', () => {
    expect(Object.keys(dutch).length).toBeGreaterThan(20);
    expect(Object.keys(INDEXES).map((path) => path.split('/')[1]).sort()).toEqual(Object.keys(dutch).sort());
    for (const [path, source] of Object.entries(INDEXES)) expect(source, path).toContain(`pick('${path.split('/')[1]}', nl)`);
  });

  it('a folder holds only files of a language from the list', () => {
    const codes = [...new Set(Object.keys(FILES).map((path) => path.split('/')[2].replace('.ts', '')))];
    expect(codes.sort()).toEqual([...LANGUAGES].sort());
  });
});

describe.each(others)('the catalogs in %s', (code) => {
  const texts = of(code);
  const same = SAME[code] ?? [];
  const all = Object.entries(dutch).flatMap(([domain, nl]) => leaves(domain, nl, texts[domain]));

  it('has every domain, and its collector loads exactly those', async () => {
    expect(Object.keys(texts).sort()).toEqual(Object.keys(dutch).sort());
    const loaded = await loadTexts(code);
    expect(Object.keys(loaded).sort()).toEqual(Object.keys(dutch).sort());
    // The same objects, so a collector that globs the files of another language is seen.
    for (const domain of Object.keys(texts)) expect(loaded[domain], domain).toBe(texts[domain]);
    expect(all.length).toBeGreaterThan(40);
  });

  it.each(all)('%s uses the same values as Dutch', (_path, nl, other) => {
    expect(typeof other).toBe(typeof nl);
    if (typeof nl !== 'function') return;
    for (const args of [ARGS, [1, 1, 1, 1, 1], [true, true, true, true, true]]) {
      const [a, b] = [say(nl, args), say(other, args)];
      for (const value of ARGS) expect(b.includes(String(value)), `${a} / ${b}`).toBe(a.includes(String(value)));
      expect(`${a}${b}`).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it('is translated, without Dutch words, and neither has a dash character', () => {
    const wrong = all.flatMap(([path, nl, other]) => {
      const [a, b] = [say(nl, ARGS), say(other, ARGS)];
      return [
        ...(/\p{L}/u.test(a) && a === b && !same.includes(path) ? [`${path}: the same`] : []),
        ...(DUTCH.test(b) ? [`${path}: Dutch in "${b}"`] : []),
        ...(/[\u2013\u2014]/.test(a + b) ? [`${path}: a dash`] : []),
      ];
    });
    expect(wrong).toEqual([]);
  });

  it('names no exception that is no longer needed', () => {
    const found = new Set(all.filter(([, nl, other]) => say(nl, ARGS) === say(other, ARGS)).map(([path]) => path));
    expect(same.filter((path) => !found.has(path))).toEqual([]);
  });
});
