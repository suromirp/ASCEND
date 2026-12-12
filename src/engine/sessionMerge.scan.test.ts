import { describe, expect, it } from 'vitest';

// I-382 stap 1 (docs/beslissingen/2026-12-12-samenvoegen-basis.md, ontwerp hoofdstuk 10): een samengevoegde gast telt
// als niet gemist en niet als extra training. Elk bestand in src/ dat "gemist" afleidt of telt, kiest daar bewust over:
// het leest de afgeleide set (engine/sessionMerge.ts#mergedGuestIds, de hook useMergedGuests, `pause.merged` of
// catchUpPause met `merge`), of staat hieronder met de reden waarom de gast er vanzelf goed uitkomt. Een nieuw bestand
// zonder plek op een van de twee lijsten laat deze test falen: kies bewust.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

// Wat gemist afleidt of telt: de stand, de afleidingen en de tellingen zelf.
const READS = /'missed'|\b(?:isMissedSession|deriveSessionStatus|isDraftOpen|leftOutOfCount|catchUpEligibility|qualifiesForCatchUp|catchUpPause|missedInWeek|planMissed)\(/;
// Wie de samenvoeging leest.
const HANDLES = /\b(?:mergedGuestIds|mergedGuests|useMergedGuests)\(|\.merged\?\.has\(|\bmerge: \{/;

const NEUTRAL: Record<string, string> = {
  // Tellen via leftOutOfCount, dat de gast zelf weglaat.
  'src/components/SeasonOverview.tsx': 'telt via leftOutOfCount, dat de samengevoegde gast weglaat',
  'src/components/stand/useStandData.ts': 'de reeks via leftOutOfCount, dat de samengevoegde gast weglaat',
  'src/engine/streak.ts': 'een samengevoegde gast is neutraal via leftOut (engine/weekLogs.ts#leftOutOfCount)',
  'src/engine/weekReview.ts': 'telt via leftOutOfCount: de gast zit niet in de trainingen, dus niet gepland, niet gedaan en niet gemist',
  // Krijgen de set van hun aanroeper of lezen een telling die al klopt.
  'src/engine/weekList.ts': 'missedInWeek krijgt de pauze met `merged` van Week (pages/Week.tsx)',
  'src/components/useMissedTraining.ts': 'planMissed laat de samengevoegde gast zelf weg',
  'src/engine/muscleWeek.ts': 'krijgt de dagen van weekDaysFor (components/forge/useMuscleWeek.ts), dat de gast weglaat',
  'src/components/forge/MuscleWeekStrip.tsx': 'toont de stand van muscleWeek, zonder eigen afleiding',
  'src/components/stand/RhythmCard.tsx': 'toont de getallen van de weekterugblik',
  'src/components/WeekReview.tsx': 'toont de weekterugblik; `missed` is hier de sleutel van een rij',
  'src/components/WeekIcons.tsx': 'tekent elke stand, ook merged',
  'src/engine/skipReason.ts': 'Vervallen alleen in een pauze; een samengevoegde gast ligt nooit in een pauze (catchUpEligibility)',
  // Alleen vandaag of later, of alleen gedaan: een gast is een voorbije rij zonder log.
  'src/engine/briefing.ts': 'vraagt alleen of de training gedaan is',
  'src/engine/completionSummary.ts': 'telt gedaan en wat vandaag of later nog komt',
  'src/engine/eveningBefore.ts': 'alleen de trainingen van morgen',
  'src/engine/weather.ts': 'alleen vandaag en later',
  'src/engine/widgetSummary.ts': 'alleen vandaag en gedaan',
  'src/pages/Today.tsx': 'alleen de trainingen van vandaag',
  // Geen afleiding: `missed` is een naam.
  'src/engine/todayCards.ts': 'de naam van een kaart',
  'src/engine/weekGlance.ts': 'de naam van een rij in het overzicht',
  'src/state/logActions.ts': 'een id-voorvoegsel',
};

const code = (s: string): string => s.replace(/import[^;]*;/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('wie gemist telt, kiest over samenvoegen (I-382)', () => {
  const files = Object.entries(SOURCES)
    .map(([p, s]) => [p.replace(/^\//, ''), s] as const)
    .filter(([p]) => !/\.test\.tsx?$/.test(p) && !p.startsWith('src/models/'));

  it('elk bestand leest de samenvoeging of staat met reden op de lijst', () => {
    const loose = files.filter(([p, s]) => READS.test(code(s)) && !HANDLES.test(code(s)) && !(p in NEUTRAL)).map(([p]) => p);
    expect(loose).toEqual([]);
  });

  it('de lijst klopt nog: elk bestand bestaat, telt gemist en leest de samenvoeging niet zelf', () => {
    const byPath = new Map(files);
    const stale = Object.keys(NEUTRAL).filter((p) => !byPath.has(p) || !READS.test(code(byPath.get(p)!)) || HANDLES.test(code(byPath.get(p)!)));
    expect(stale).toEqual([]);
  });

  it('de tellingen lezen de samenvoeging echt', () => {
    const must = ['src/engine/weekLogs.ts', 'src/engine/missedTraining.ts', 'src/engine/catchUp.ts', 'src/engine/fullWeek.ts', 'src/engine/adviceWeek.ts', 'src/engine/adviceLoad.ts', 'src/engine/sessionStatus.ts', 'src/components/forge/useMuscleWeek.ts', 'src/components/WeekPlanner.tsx', 'src/pages/Week.tsx', 'src/state/moveActions.ts', 'src/engine/readiness.ts', 'src/engine/reentry.ts'];
    const byPath = new Map(files);
    expect(must.filter((p) => !HANDLES.test(code(byPath.get(p) ?? '')))).toEqual([]);
  });

  it('niets in de basis schrijft een log', () => {
    const byPath = new Map(files);
    for (const p of ['src/engine/sessionMerge.ts', 'src/components/useMergedGuests.ts']) {
      expect(byPath.get(p) ?? '').not.toMatch(/SessionLogsRepo|logSession|\.put\(/);
    }
  });
});
