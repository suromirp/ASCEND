import { describe, expect, it } from 'vitest';
import { buildTemplates } from '../../data/defaultProgram';
import { answeredLongest, LONG_RUN_WAVE, ownRunFor, readOwnRun } from './ownRunStart';

const FROM = '2026-12-21';

describe('your longest run at the start', () => {
  it('counts only for shorter and longer than the ordinary plan', () => {
    expect(ownRunFor('short', FROM)).toEqual({ from: FROM, longest: 30 });
    expect(ownRunFor('long', FROM)).toEqual({ from: FROM, longest: 90 });
    for (const answer of ['none', 'hour', undefined] as const) expect(ownRunFor(answer, FROM)).toBeUndefined();
  });

  it('stands beside the logs for thirty days, and only for the long run', () => {
    const program = { startDate: FROM, ownRun: { from: FROM, longest: 90 } };
    expect(answeredLongest(program, 'tpl_long_run', '2026-12-22')).toBe(90);
    expect(answeredLongest(program, 'tpl_long_run', '2027-01-20')).toBe(90);
    expect(answeredLongest(program, 'tpl_long_run', '2027-01-21')).toBe(0);
    expect(answeredLongest(program, 'tpl_easy_run', '2026-12-22')).toBe(0);
  });

  it('ends when the program starts again more than thirty days later', () => {
    const ownRun = { from: FROM, longest: 90 };
    expect(readOwnRun({ startDate: FROM, ownRun })).toEqual(ownRun);
    expect(readOwnRun({ startDate: '2026-12-28', ownRun })).toEqual(ownRun);
    expect(readOwnRun({ startDate: '2027-12-20', ownRun })).toBeUndefined();
  });

  it('drops anything a back-up damaged', () => {
    for (const ownRun of [null, 90, 'x', {}, { from: 'gisteren', longest: 90 }, { from: '2026-13-45', longest: 90 }, { from: FROM, longest: 9000 }, { from: FROM, longest: Number.NaN }]) expect(readOwnRun({ startDate: FROM, ownRun } as never)).toBeUndefined();
  });

  it('knows the wave of the long run in the plan', () => {
    const long = buildTemplates().find((t) => t.id === 'tpl_long_run')!;
    const minutes = long.weeklyProgression!.slice(0, 4).map((s) => s.targetMinutes);
    expect({ heaviest: Math.max(...minutes), light: minutes[3] }).toEqual(LONG_RUN_WAVE);
  });
});
