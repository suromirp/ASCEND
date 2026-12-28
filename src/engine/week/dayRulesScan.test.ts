// Guards the one rule: every separate check on illness, a period, the taper or strength off outside `dayRules` fails
// here. A new step reads `dayRules` and never calls `isIllnessDay` or `isAwayFor` itself. What still does is listed
// below with the number of calls and the reason, and that list only gets shorter.

import { describe, expect, it } from 'vitest';

// All of src/, by the path from src/.
const RAW = import.meta.glob<string>(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true });
const OLD = ['activeIllness', 'recoveryRamp', 'isIllnessDay', 'isAwayFor', 'isPauseDay', 'isAwayDay', 'isLeaveBlockedDay', 'isTaperDay', 'afterRaceGuard', 'needsGymOn', 'noGymPeriodFor', 'strengthAllows',
  // The days of a period itself: who reads those, checks for itself.
  'leaveDays', 'lightDays', 'leaveLabelOn'] as const;

// The rule itself and the sources of the facts.
const SOURCES = new Set(['engine/week/dayRules.ts', 'engine/week/leave.ts', 'engine/body/illness.ts', 'engine/goals/raceWindow.ts', 'engine/forge/exercises/noGymGuard.ts', 'engine/forge/program/strengthTraining.ts']);

// What still checks for itself, per file the number of calls per function, with the reason. The scan sees names and not
// intentions: a check that reads the period or the illness directly, without one of these names, is not found.
const LEFT: Record<string, { calls: Partial<Record<typeof OLD[number], number>>; why: string }> = {
  // These show the illness or the way back itself and do not decide whether a training is allowed.
  'components/body/IllnessCard.tsx': { calls: { activeIllness: 2, recoveryRamp: 1 }, why: 'de kaart Ziek toont de melding en de opbouw' },
  'engine/goals/standing/goalStanding.ts': { calls: { activeIllness: 1, recoveryRamp: 1, isPauseDay: 1 }, why: 'Je stand noemt de melding, de opbouw en de periode zelf en beslist niets over een training' },
  'engine/goals/standing/directionWeeks.ts': { calls: { isPauseDay: 1, isIllnessDay: 1 }, why: 'een week met vakantie of ziekte zegt op Je stand niets over volhouden' },
  'components/body/useIllnessSign.ts': { calls: { activeIllness: 1 }, why: 'het teken dat je ziek gemeld bent' },
  'components/today/yourDay/yourDayRows.ts': { calls: { activeIllness: 1 }, why: 'geen weegherinnering terwijl je ziek bent' },
  'engine/today/widgetSummary.ts': { calls: { activeIllness: 1, leaveLabelOn: 2 }, why: 'de widget zegt dat je ziek bent en noemt de periode van vandaag' },
  'pages/Today.tsx': { calls: { activeIllness: 1, recoveryRamp: 1, leaveLabelOn: 1 }, why: 'de kaart Ziek boven de missie; de kaart Opbouw; het etiket van de periode van vandaag' },
  'engine/week/dayPlan.ts': { calls: { activeIllness: 1 }, why: 'de missie volgt een lopende melding, zoals eerst op Vandaag (de toets zelf is dayRules, stap doen)' },
  'engine/week/missedTraining.ts': { calls: { activeIllness: 1, isTaperDay: 1 }, why: 'geen vragen tot je beter bent; de afbouw apart omdat een horlogelog nog gekoppeld mag worden' },
  'engine/today/eveningBefore.ts': { calls: { activeIllness: 1, isIllnessDay: 1, leaveDays: 1 }, why: 'de avond ervoor: rust uit, er valt niets klaar te leggen; de soort periode van morgen (vakantie, tocht) voor wat er klaar ligt' },
  // The planning run. `sports` cannot read `dayRules` because of an import cycle, and the prescription reads
  // `planKnows`.
  'engine/history/sports.ts': { calls: { strengthAllows: 1 }, why: 'ronde: met kracht uit kent de planning geen kracht (dezelfde toets als planKnows, een kring van imports houdt hem hier)' },
  // The choice of a day within a proposal, behind the gate of `mayPropose`. What is left counts (missed, load) or reads
  // the week.
  'engine/today/adviceLoad.ts': { calls: { isIllnessDay: 1, isTaperDay: 1 }, why: 'belasting telt geen zieke dagen en de afbouw' },
  'engine/today/adviceShared.ts': { calls: { afterRaceGuard: 1, isAwayFor: 1, isPauseDay: 1 }, why: 'raceWeekGuard en de inhaaldag, het ene venster rond een race' },
  'engine/today/adviceWeek.ts': { calls: { isAwayFor: 2, isIllnessDay: 3, isPauseDay: 3, isTaperDay: 1 }, why: 'inhalen en de week: dagkeuze en vandaag in een pauze' },
  'engine/goals/directionStrength.ts': { calls: { activeIllness: 1 }, why: 'kracht bij een richting: de week na een lopende ziekte (de dagkeuze zelf is dayRules)' },
  'engine/body/reentry.ts': { calls: { isAwayDay: 1 }, why: 'geen rustige instap op een dag dat je weg bent' },
  'engine/week/repeatWeek.ts': { calls: { isAwayDay: 1, leaveDays: 1 }, why: 'een week waarin je weg was viel niet tegen' },
  'components/week/WeekdayPatternLine.tsx': { calls: { isIllnessDay: 1, isTaperDay: 1, leaveDays: 1 }, why: 'het weekdagpatroon telt zieke dagen en de afbouw niet' },
  // These read the days of a period themselves.
  'components/week/WeekPlanner.tsx': { calls: { leaveLabelOn: 1 }, why: 'Week toont de band van de periode' },
  'engine/forge/session/calibration.ts': { calls: { leaveDays: 1 }, why: 'de ijkset: een tocht in dezelfde week of de drie dagen erna (eigen regel naast dayRules)' },
  'engine/week/fullWeek.ts': { calls: { leaveDays: 1 }, why: 'de volle week leest de periode voor zijn eigen telling van vrije dagen' },
  'engine/week/leaveBlock.ts': { calls: { leaveDays: 1 }, why: 'ronde: een lange wandeling op vrije dagen' },
  'engine/week/leaveProposal.ts': { calls: { leaveLabelOn: 1 }, why: 'het voorstel bij een periode zelf noemt de soort dag' },
  'engine/week/leaveWeek.ts': { calls: { leaveDays: 1 }, why: 'de periode in de week, voor de band' },
  'engine/planning/proposalPreview.ts': { calls: { leaveLabelOn: 1 }, why: 'het voorbeeld van een voorstel noemt de periode' },
  'engine/week/restDayThisWeek.ts': { calls: { leaveDays: 1, leaveLabelOn: 1 }, why: 'dagkeuze van de rustdag deze week' },
  'engine/route/routeTarget.ts': { calls: { leaveDays: 1 }, why: 'de route van een tochtdag' },
  'engine/weather/weatherSwap.ts': { calls: { leaveLabelOn: 1 }, why: 'dagkeuze van het weer-voorstel' },
  'engine/week/weekValidator.ts': { calls: { leaveDays: 1, lightDays: 1 }, why: 'ronde: LEAVE-OFF en LEAVE-LIGHT (stap 5)' },
};

function calls(text: string): Partial<Record<typeof OLD[number], number>> {
  // Comments do not count: naming a function there is no call.
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const out: Partial<Record<typeof OLD[number], number>> = {};
  for (const fn of OLD) {
    const n = (code.match(new RegExp(`(?<![\\w#])${fn}\\(`, 'g')) ?? []).length;
    // The declaration in a source file is no call.
    const own = (code.match(new RegExp(`function ${fn}\\(`, 'g')) ?? []).length;
    if (n - own > 0) out[fn] = n - own;
  }
  return out;
}

describe('the one rule: no separate checks outside engine/dayRules.ts', () => {
  const found = new Map(Object.entries(RAW).map(([path, text]) => [path.replace(/^\/src\//, ''), calls(text)]));

  it('no new separate check', () => {
    const wrong: string[] = [];
    for (const [file, c] of found) {
      if (SOURCES.has(file) || Object.keys(c).length === 0) continue;
      const allowed = LEFT[file]?.calls ?? {};
      for (const [fn, n] of Object.entries(c)) {
        if (n > (allowed[fn as typeof OLD[number]] ?? 0)) wrong.push(`${file}: ${fn} ${n} keer (toegestaan ${allowed[fn as typeof OLD[number]] ?? 0}). Lees engine/week/dayRules.ts.`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('the list only gets shorter: what is gone also leaves the list', () => {
    const stale: string[] = [];
    for (const [file, { calls: allowed }] of Object.entries(LEFT)) {
      const c = found.get(file) ?? {};
      for (const [fn, n] of Object.entries(allowed)) if ((c[fn as typeof OLD[number]] ?? 0) < (n ?? 0)) stale.push(`${file}: ${fn} nog ${c[fn as typeof OLD[number]] ?? 0} keer, de lijst zegt ${n}`);
    }
    expect(stale).toEqual([]);
  });

  it('no old check under another name (import or export with as)', () => {
    const alias = new RegExp(`\\b(${OLD.join('|')})\\s+as\\s+\\w+`);
    const wrong = Object.entries(RAW).filter(([, text]) => alias.test(text)).map(([path]) => path);
    expect(wrong).toEqual([]);
  });

  it('the scan reads all of src/', () => {
    expect(found.size).toBeGreaterThan(300);
    expect(found.get('engine/week/dayRules.ts')).toBeDefined();
  });

  it('the scan finds a separate check', () => {
    expect(calls("const x = isAwayFor(d, t, leave); // isIllnessDay(d)")).toEqual({ isAwayFor: 1 });
    expect(calls("import { isAwayFor } from './leave';")).toEqual({});
    expect(calls('const y = leave.isPauseDay(d, p);')).toEqual({ isPauseDay: 1 });
  });
});
