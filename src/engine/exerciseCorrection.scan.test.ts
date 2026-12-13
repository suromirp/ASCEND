import { describe, expect, it } from 'vitest';

// Moet 3 van Warden (I-235): elk bestand in src/ dat de oefeningen van een log leest (`.strengthData`), leest ze via
// engine/exerciseCorrection.ts#effectiveStrengthData, of staat hieronder met de reden waarom het rauw leest. Een
// nieuw bestand zonder plek op een van de twee lijsten laat deze test falen: kies bewust.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

const RAW: Record<string, string> = {
  'src/engine/completionSummary.ts': 'telt oefeningen en sets, welke oefening het is maakt niet uit',
  'src/engine/durationLearning.ts': 'telt sets',
  'src/engine/sessionActions.ts': 'telt sets',
  'src/engine/shortTraining.ts': 'telt sets',
  'src/engine/macrofactorEnrich.ts': 'vult per plek aan uit het MacroFactor-bestand, werkt met wat er echt staat',
  'src/engine/macrofactorLead.ts': 'MacroFactor neemt de sets over en bewaart de oude zoals ze waren',
  'src/engine/macrofactorLink.ts': 'houdt het MacroFactor-bestand tegen het log zoals het is',
  'src/engine/macrofactorSame.ts': 'matcht op de naam tegen het MacroFactor-bestand',
  'src/engine/watchAlign.ts': 'restoreManual zet de bewaarde sets terug zoals ze waren',
  'src/state/logSession.ts': 'schrijft een nieuw log',
  'src/storage/strengthMilestonesRun.ts': 'kijkt alleen of het log krachtdata heeft; de mijlpalen lezen zelf uit alle logs',
  'src/storage/macrofactorRun.ts': 'beschrijft een aanvulling uit het MacroFactor-bestand',
  'src/storage/migrationsLogs.ts': 'importschoonmaak van de opgeslagen vorm',
  'src/engine/gymCorrection.ts': 'kijkt alleen of het log krachtdata heeft; welke oefening het is maakt niet uit',
  'src/storage/exerciseCorrection.ts': 'toetst de vingerafdruk op wat er echt staat',
};

const READS = /\.strengthData\b/;

// Een import van de selector is geen bewijs van gebruik (I-241): zonder imports en commentaar moet hij echt
// aangeroepen worden.
const code = (s: string): string => s.replace(/import[^;]*;/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const USES = /\b(?:effectiveStrengthData|withEffectiveStrength|withEffectiveStrengthAll)\s*[(<]/;

describe('lezers van log-oefeningen', () => {
  const files = Object.entries(SOURCES)
    .map(([p, s]) => [p.replace(/^\//, ''), s] as const)
    .filter(([p]) => !/\.test\.tsx?$/.test(p) && !p.startsWith('src/models/'));

  it('elk bestand leest via de selector of staat op de lijst van rauwe lezers', () => {
    const loose = files.filter(([p, s]) => READS.test(s) && !USES.test(code(s)) && !(p in RAW)).map(([p]) => p);
    expect(loose).toEqual([]);
  });

  it('de lijst van rauwe lezers klopt nog: elk bestand bestaat en leest echt rauw', () => {
    const byPath = new Map(files);
    const stale = Object.keys(RAW).filter((p) => !byPath.has(p) || !READS.test(byPath.get(p)!));
    expect(stale).toEqual([]);
  });

  it('de engine-ingangen uit het plan lezen via de selector', () => {
    const must = ['strengthHistory', 'forgeCrossFatigue', 'skillLadder', 'skillGoal', 'sportKind', 'muscleVolume', 'capability', 'mountainMuscles', 'strengthReadiness', 'forgeCalibration', 'toestelStanden', 'forgeWorkout'];
    const byPath = new Map(files);
    expect(must.filter((n) => !USES.test(code(byPath.get(`src/engine/${n}.ts`) ?? '')))).toEqual([]);
  });
});
