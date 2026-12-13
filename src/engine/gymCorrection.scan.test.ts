import { describe, expect, it } from 'vitest';

// I-415: elk bestand in src/ dat de sportschool van een log leest (`log.gymProfileId`), leest hem via
// engine/gymCorrection.ts#effectiveGymProfileId (of gymField), of staat hieronder met de reden waarom het rauw leest.
// Een nieuw bestand zonder plek op een van de twee lijsten laat deze test falen: kies bewust.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

const RAW: Record<string, string> = {
  'src/engine/gymCorrection.ts': 'de laag zelf: toetst de vingerafdruk op wat het log echt zegt',
  'src/storage/gymCorrection.ts': 'toetst de vingerafdruk op wat het log echt zegt',
  'src/components/GymCorrectionSheet.tsx': 'het blad toetst en toont wat het log zelf zegt naast wat nu geldt',
  'src/storage/migrationsLogs.ts': 'importschoonmaak van de opgeslagen vorm',
};

// Een lezer van een log (`log.`, `l.`, `entry.`) en niet een sessie-invoer (`s.gymProfileId`, al de sportschool zoals hij geldt).
const READS = /\b(?:log|logs?\[\w+\]|l|lg)\.gymProfileId\b/;
const code = (s: string): string => s.replace(/import[^;]*;/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const USES = /\b(?:effectiveGymProfileId|gymField)\s*[(<]/;

describe('lezers van de sportschool van een log', () => {
  const files = Object.entries(SOURCES)
    .map(([p, s]) => [p.replace(/^\//, ''), s] as const)
    .filter(([p]) => !/\.test\.tsx?$/.test(p) && !p.startsWith('src/models/'));

  it('elk bestand leest via de selector of staat op de lijst van rauwe lezers', () => {
    const loose = files.filter(([p, s]) => READS.test(code(s)) && !(p in RAW)).map(([p]) => p);
    expect(loose).toEqual([]);
  });

  it('de lijst van rauwe lezers klopt nog: elk bestand bestaat en leest echt rauw', () => {
    const byPath = new Map(files);
    const stale = Object.keys(RAW).filter((p) => !byPath.has(p) || !/gymProfileId/.test(code(byPath.get(p)!)));
    expect(stale).toEqual([]);
  });

  it('de engine-ingangen die per sportschool tellen lezen via de selector', () => {
    const must = ['strengthHistory', 'forgeCalibration', 'toestelStanden'];
    const byPath = new Map(files);
    expect(must.filter((n) => !USES.test(code(byPath.get(`src/engine/${n}.ts`) ?? '')))).toEqual([]);
  });
});
