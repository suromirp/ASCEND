import { describe, it, expect } from 'vitest';
import { createLatestRunner } from './latestGate';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('createLatestRunner', () => {
  // Like loadState: read, and show only if still the last read.
  function reader(shown: string[]) {
    const runner = createLatestRunner();
    return (value: string, ms: number) => runner.run(async (stillLatest) => {
      await wait(ms);
      if (!stillLatest()) return;
      shown.push(value);
    });
  }

  it('lets only the last started read put down its result, also when it finishes earlier', async () => {
    const shown: string[] = [];
    const read = reader(shown);
    await Promise.all([read('oud', 20), read('nieuw', 1)]);
    expect(shown).toEqual(['nieuw']);
  });

  it('a superseded read returns only when the newest has been put down', async () => {
    const shown: string[] = [];
    const read = reader(shown);
    const older = read('oud', 1);
    const newer = read('nieuw', 30);
    await older;
    // The caller of the older read goes on only once there is a result.
    expect(shown).toEqual(['nieuw']);
    await newer;
  });

  it('a superseded read passes on the error of the newest', async () => {
    const runner = createLatestRunner();
    const older = runner.run(async (stillLatest) => {
      await wait(1);
      if (!stillLatest()) return;
    });
    const newer = runner.run(async () => {
      await wait(10);
      throw new Error('kon niet lezen');
    });
    await expect(older).rejects.toThrow('kon niet lezen');
    await expect(newer).rejects.toThrow('kon niet lezen');
  });

  it('a read alone just puts down its result', async () => {
    const shown: string[] = [];
    await reader(shown)('enig', 1);
    expect(shown).toEqual(['enig']);
  });
});
