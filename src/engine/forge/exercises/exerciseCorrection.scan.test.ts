import { describe, expect, it } from 'vitest';

// Every file that reads the exercises of a log goes through `effectiveStrengthData`, or stands below with the reason
// why it reads them raw. A new file on neither list fails this test on purpose.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

const RAW: Record<string, string> = {
  'src/engine/history/completionSummary.ts': 'telt oefeningen en sets, welke oefening het is maakt niet uit',
  'src/engine/history/durationLearning.ts': 'telt sets',
  'src/engine/history/sessionActions.ts': 'telt sets',
  'src/engine/today/shortTraining.ts': 'telt sets',
  'src/engine/integrations/macrofactorEnrich.ts': 'vult per plek aan uit het MacroFactor-bestand, werkt met wat er echt staat',
  'src/engine/integrations/macrofactorLead.ts': 'MacroFactor neemt de sets over en bewaart de oude zoals ze waren',
  'src/engine/integrations/macrofactorLink.ts': 'houdt het MacroFactor-bestand tegen het log zoals het is',
  'src/engine/integrations/macrofactorSame.ts': 'matcht op de naam tegen het MacroFactor-bestand',
  'src/engine/integrations/watchAlign.ts': 'restoreManual zet de bewaarde sets terug zoals ze waren',
  'src/state/logSession.ts': 'schrijft een nieuw log',
  'src/storage/forge/strengthMilestonesRun.ts': 'kijkt alleen of het log krachtdata heeft; de mijlpalen lezen zelf uit alle logs',
  'src/storage/core/migrationsLogs.ts': 'importschoonmaak van de opgeslagen vorm',
  'src/engine/forge/exercises/gymCorrection.ts': 'kijkt alleen of het log krachtdata heeft; welke oefening het is maakt niet uit',
  'src/engine/history/dayCorrection.ts': 'reads only the moments of the sets; which exercise it was does not matter',
  'src/storage/forge/exerciseCorrection.ts': 'toetst de vingerafdruk op wat er echt staat',
};

const READS = /\.strengthData\b/;

// An import alone does not prove use: without imports and comments the function must really be called.
const code = (s: string): string => s.replace(/import[^;]*;/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const USES = /\b(?:effectiveStrengthData|withEffectiveStrength|withEffectiveStrengthAll)\s*[(<]/;

describe('readers of log exercises', () => {
  const files = Object.entries(SOURCES)
    .map(([p, s]) => [p.replace(/^\//, ''), s] as const)
    .filter(([p]) => !/\.test\.tsx?$/.test(p) && !p.startsWith('src/models/'));

  it('every file reads through the selector or is on the list of raw readers', () => {
    const loose = files.filter(([p, s]) => READS.test(s) && !USES.test(code(s)) && !(p in RAW)).map(([p]) => p);
    expect(loose).toEqual([]);
  });

  it('the list of raw readers is still right: every file exists and really reads raw', () => {
    const byPath = new Map(files);
    const stale = Object.keys(RAW).filter((p) => !byPath.has(p) || !READS.test(byPath.get(p)!));
    expect(stale).toEqual([]);
  });

  it('the engine entries from the plan read through the selector', () => {
    const must = ['strengthHistory', 'forgeCrossFatigue', 'skillLadder', 'skillGoal', 'sportKind', 'muscleVolume', 'capability', 'mountainMuscles', 'strengthReadiness', 'forgeCalibration', 'learnedWeights', 'planState'];
    expect(must.filter((n) => !USES.test(code(files.find(([p]) => p.startsWith('src/engine/') && p.endsWith(`/${n}.ts`))?.[1] ?? '')))).toEqual([]);
  });
});
