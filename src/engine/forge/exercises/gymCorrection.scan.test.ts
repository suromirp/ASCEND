import { describe, expect, it } from 'vitest';

// Every file that reads the gym of a log goes through `effectiveGymProfileId` or `gymField`, or stands below with the
// reason why it reads it raw. A new file on neither list fails this test on purpose.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

const RAW: Record<string, string> = {
  'src/engine/forge/exercises/gymCorrection.ts': 'de laag zelf: toetst de vingerafdruk op wat het log echt zegt',
  'src/storage/forge/gymCorrection.ts': 'toetst de vingerafdruk op wat het log echt zegt',
  'src/components/forge/exercises/GymCorrectionSheet.tsx': 'het blad toetst en toont wat het log zelf zegt naast wat nu geldt',
  'src/storage/core/migrationsLogs.ts': 'importschoonmaak van de opgeslagen vorm',
};

// These never hold a raw log at that place, so the field there is not the gym of a log.
const NO_LOG: Record<string, string> = {
  'src/engine/forge/exercises/gymDevice.ts': 'a session input, which already holds the gym that counts',
  'src/engine/forge/program/strengthHistory.ts': 'the sessions of a history, filled through `gymField`',
  'src/engine/forge/program/blockReview.ts': 'the sessions of a history, filled through `gymField`',
  'src/engine/forge/program/strengthModel/readBasis.ts': 'a session input, which already holds the gym that counts',
  'src/state/logSession.ts': 'the input of a new log, which has no correction yet',
};

// Any name before the field, also with `?.` or in brackets (a type starts with a capital), and taking the field out of an object.
const READS = /\.gymProfileId\b|(?<![\w$])[a-z][\w$]*(?:\?\.)?\[['"]gymProfileId['"]\]|\b(?:const|let)\s*\{[^{}=;]*\bgymProfileId\b[^{}=;]*\}\s*=/;
const code = (s: string): string => s.replace(/import[^;]*;/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const USES = /\b(?:effectiveGymProfileId|gymField)\s*[(<]/;

describe('readers of the gym of a log', () => {
  const files = Object.entries(SOURCES)
    .map(([p, s]) => [p.replace(/^\//, ''), s] as const)
    .filter(([p]) => !/\.test\.tsx?$/.test(p) && !p.startsWith('src/models/'));

  it('every file reads through the selector or is on the list of raw readers', () => {
    const loose = files.filter(([p, s]) => READS.test(code(s)) && !(p in RAW) && !(p in NO_LOG)).map(([p]) => p);
    expect(loose).toEqual([]);
  });

  it('the list of raw readers is still right: every file exists and really reads raw', () => {
    const byPath = new Map(files);
    const stale = Object.keys(RAW).filter((p) => !byPath.has(p) || !/gymProfileId/.test(code(byPath.get(p)!)));
    expect(stale).toEqual([]);
  });

  it('the list without a log is still right: every file exists and really reads the field', () => {
    const byPath = new Map(files);
    expect(Object.keys(NO_LOG).filter((p) => !byPath.has(p) || !READS.test(code(byPath.get(p)!)))).toEqual([]);
  });

  it('sees every way of reading, whatever the log is called', () => {
    for (const s of ['entry.gymProfileId', 'logs[0]?.gymProfileId', "log['gymProfileId']", 'const { gymProfileId } = entry;', 'const { id, gymProfileId: gym } = entry;']) expect(READS.test(s), s).toBe(true);
    for (const s of ['{ gymProfileId: id }', 'effectiveGymProfileId(log)', 'c.wasGymProfileId', "SessionLog['gymProfileId']"]) expect(READS.test(s), s).toBe(false);
  });

  it('the engine entries that count per gym read through the selector', () => {
    const must = ['strengthHistory', 'forgeCalibration', 'learnedWeights'];
    expect(must.filter((n) => !USES.test(code(files.find(([p]) => p.startsWith('src/engine/') && p.endsWith(`/${n}.ts`))?.[1] ?? '')))).toEqual([]);
  });
});
