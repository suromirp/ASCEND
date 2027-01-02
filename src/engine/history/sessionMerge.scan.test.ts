import { describe, expect, it } from 'vitest';

// A merged guest counts as not missed and as no extra training. Every file in src/ that derives or counts "gemist"
// either reads the derived set, or is listed here with the reason why the guest comes out right by itself. A new file
// on neither list makes this test fail, so the choice is made on purpose.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

// Everything that derives or counts missed trainings.
const READS = /'missed'|\b(?:isMissedSession|deriveSessionStatus|isDraftOpen|leftOutOfCount|catchUpEligibility|qualifiesForCatchUp|catchUpPause|missedInWeek|planMissed)\(/;
// Everything that reads the merge.
const HANDLES = /\b(?:mergedGuestIds|mergedGuests|useMergedGuests)\(|\.merged\?\.has\(|\bmerge: \{/;

const NEUTRAL: Record<string, string> = {
  // These count through leftOutOfCount, which leaves the guest out itself.
  'src/components/planning/SeasonOverview.tsx': 'telt via leftOutOfCount, dat de samengevoegde gast weglaat',
  'src/components/goals/standing/useStandingData.ts': 'de reeks via leftOutOfCount, dat de samengevoegde gast weglaat',
  'src/engine/history/streak.ts': 'een samengevoegde gast is neutraal via leftOut (engine/week/weekLogs.ts#leftOutOfCount)',
  'src/engine/week/plannedWeek.ts': 'the count itself, through leftOutOfCount, which leaves the merged guest out',
  'src/engine/week/weekReview.ts': 'telt via leftOutOfCount: de gast zit niet in de trainingen, dus niet gepland, niet gedaan en niet gemist',
  'src/components/forge/program/useRampProposal.ts': 'Opbouw starten en Vastzetten tellen uitval via leftOutOfCount, dat de samengevoegde gast weglaat',
  'src/components/forge/program/useBlockReview.ts': 'planned and silent weeks count through leftOutOfCount, which leaves the merged guest out',
  // These get the set from their caller or read a count that is already right.
  'src/engine/week/weekList.ts': 'missedInWeek krijgt de pauze met `merged` van Week (pages/Week.tsx)',
  'src/components/week/useMissedTraining.ts': 'planMissed laat de samengevoegde gast zelf weg',
  'src/engine/forge/muscles/muscleWeek.ts': 'krijgt de dagen van weekDaysFor (components/forge/muscles/useMuscleWeek.ts), dat de gast weglaat',
  'src/components/forge/muscles/MuscleWeekStrip.tsx': 'toont de stand van muscleWeek, zonder eigen afleiding',
  'src/components/goals/standing/RhythmCard.tsx': 'toont de getallen van de weekterugblik',
  'src/components/week/WeekReview.tsx': 'toont de weekterugblik; `missed` is hier de sleutel van een rij',
  'src/components/week/WeekIcons.tsx': 'tekent elke stand, ook merged',
  'src/engine/history/skipReason.ts': 'Vervallen alleen in een pauze; een samengevoegde gast ligt nooit in een pauze (catchUpEligibility)',
  // Only today or later, or only what is done: a guest is a past row without a log.
  'src/engine/today/briefing/briefing.ts': 'vraagt alleen of de training gedaan is',
  'src/engine/history/completionSummary.ts': 'telt gedaan en wat vandaag of later nog komt',
  'src/engine/weather/weather.ts': 'alleen vandaag en later',
  'src/engine/week/lighterWeek.ts': 'only the open trainings of today and later; a merged guest is a past row',
  'src/engine/today/widgetSummary.ts': 'alleen vandaag en gedaan',
  'src/engine/weather/weatherCourse.ts': 'only today and later, and only whether a training is done or skipped',
  'src/components/weather/WeatherTodayCard.tsx': 'only asks whether the training of today or later is done',
  // No derivation: here `missed` is just a name.
  'src/engine/today/todayCards.ts': 'de naam van een kaart',
  'src/engine/week/weekGlance.ts': 'de naam van een rij in het overzicht',
  'src/state/logActions.ts': 'een id-voorvoegsel',
};

// A count of its own of "past and without a log": on one line `scheduledDate < <day>` together with a negated set of
// logged rows, unless the line excludes that row (`continue`, `return false`).
const PAST = /scheduledDate\s*<\s*[\w.]+/;
const UNLOGGED = /!\s*(?:\w+\.)?(?:logged|loggedIds|done|isDone)\w*[.(]|!\s*(?:isDone|ctx\.done)\(|!logged/;
const SKIPS = /\bcontinue\b|\breturn (?:false|null|undefined)\b/;
const OWN_COUNT_NEUTRAL: Record<string, string> = {
  'src/engine/today/adviceCompute.ts': 'alleen de herhaalrijen van de testloop (retryRows), een samengevoegde gast is nooit zo een rij',
  'src/engine/week/weekReview.ts': 'telt via leftOutOfCount: de samengevoegde gast zit niet in de trainingen',
  'src/engine/goals/horizonChange.ts': 'het gaat om een rij die naar vandaag of later is gehaald (fetched), een gast ligt daar niet',
};
const countsPastUnlogged = (src: string): boolean => code(src).split('\n').some((l) => PAST.test(l) && UNLOGGED.test(l) && !SKIPS.test(l));

const code = (s: string): string => s.replace(/import[^;]*;/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('whoever counts missed, chooses about merging', () => {
  const files = Object.entries(SOURCES)
    .map(([p, s]) => [p.replace(/^\//, ''), s] as const)
    .filter(([p]) => !/\.test\.tsx?$/.test(p) && !p.startsWith('src/models/'));

  it('every file reads the merge or is on the list with a reason', () => {
    const loose = files.filter(([p, s]) => READS.test(code(s)) && !HANDLES.test(code(s)) && !(p in NEUTRAL)).map(([p]) => p);
    expect(loose).toEqual([]);
  });

  it('the list is still correct: every file exists, counts missed and does not read the merge itself', () => {
    const byPath = new Map(files);
    const stale = Object.keys(NEUTRAL).filter((p) => !byPath.has(p) || !READS.test(code(byPath.get(p)!)) || HANDLES.test(code(byPath.get(p)!)));
    expect(stale).toEqual([]);
  });

  it('every file with its own count of past and without log reads the merge or is on the list with a reason', () => {
    const loose = files.filter(([p, s]) => countsPastUnlogged(s) && !HANDLES.test(code(s)) && !(p in OWN_COUNT_NEUTRAL) && !(p in NEUTRAL)).map(([p]) => p);
    expect(loose).toEqual([]);
    const stale = Object.keys(OWN_COUNT_NEUTRAL).filter((p) => !files.some(([f, s]) => f === p && countsPastUnlogged(s)) || HANDLES.test(code(new Map(files).get(p) ?? '')));
    expect(stale).toEqual([]);
  });

  it('the counts really read the merge', () => {
    const must = ['src/engine/week/weekLogs.ts', 'src/engine/week/missedTraining.ts', 'src/engine/week/catchUp.ts', 'src/engine/week/fullWeek.ts', 'src/engine/today/adviceWeek.ts', 'src/engine/today/adviceLoad.ts', 'src/engine/history/sessionStatus.ts', 'src/components/forge/muscles/useMuscleWeek.ts', 'src/components/week/WeekPlanner.tsx', 'src/pages/Week.tsx', 'src/state/moveActions.ts', 'src/engine/goals/readiness.ts', 'src/engine/body/reentry.ts'];
    const byPath = new Map(files);
    expect(must.filter((p) => !HANDLES.test(code(byPath.get(p) ?? '')))).toEqual([]);
  });

  it('nothing in the basis writes a log', () => {
    const byPath = new Map(files);
    for (const p of ['src/engine/history/sessionMerge.ts', 'src/components/history/useMergedGuests.ts']) {
      expect(byPath.get(p) ?? '').not.toMatch(/SessionLogsRepo|logSession|\.put\(/);
    }
  });
});
