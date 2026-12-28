import { describe, it, expect, vi } from 'vitest';
import { fetchRunSetting, mapRunSetting, sportSettingsUrl, writeRunThreshold } from './intervals/sportSettings';
import { IntervalsError } from './intervals/connection';

// A made-up answer in the shape of the OpenAPI description.
const SETTINGS = [
  { id: 1, types: ['Ride', 'VirtualRide'], lthr: 160, max_hr: 185 },
  { id: 2, types: ['Run', 'TrailRun'], lthr: 165, max_hr: 190 },
  { id: 3, types: ['Run'], lthr: 170, max_hr: 195 },
];
const CONNECTION = { athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' };

describe('the heart rate for running at intervals.icu', () => {
  it('asks the sport settings with the same Basic auth', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(SETTINGS), { status: 200 }));
    const basis = await fetchRunSetting(CONNECTION, { fetchImpl: fetchImpl as unknown as typeof fetch });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(sportSettingsUrl('i12345'));
    expect(url).toBe('https://intervals.icu/api/v1/athlete/i12345/sport-settings');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa('API_KEY:geheime-sleutel-0123')}`);
    expect(init.signal).toBeDefined();
    expect(basis).toMatchObject({ lthr: 170, maxHr: 195 });
  });

  it('prefers the setting for running alone, else one that lists it', () => {
    expect(mapRunSetting(SETTINGS)).toMatchObject({ id: 3, lthr: 170, maxHr: 195 });
    expect(mapRunSetting(SETTINGS.slice(0, 2))).toMatchObject({ id: 2, lthr: 165, maxHr: 190 });
  });

  it('reads rubbish as nothing', () => {
    expect(mapRunSetting(null)).toBeUndefined();
    expect(mapRunSetting([{ types: ['Ride'], lthr: 160 }])).toBeUndefined();
    expect(mapRunSetting([{ types: ['Run'], lthr: 'x', max_hr: 5 }])).toMatchObject({ lthr: undefined, maxHr: undefined });
  });

  it('knows when another sport uses the same setting', () => {
    expect(mapRunSetting([{ types: ['Run', 'TrailRun', 'VirtualRun', 'Walk', 'Hike'] }])?.shared).toBe(false);
    expect(mapRunSetting([{ types: ['Run', 'Ride'] }])?.shared).toBe(true);
  });

  it('throws a clear error when the answer fails or never comes', async () => {
    const bad = vi.fn(async () => new Response('', { status: 401 }));
    await expect(fetchRunSetting(CONNECTION, { fetchImpl: bad as unknown as typeof fetch })).rejects.toBeInstanceOf(IntervalsError);
    const down = vi.fn(async () => {
      throw new Error('offline');
    });
    await expect(fetchRunSetting(CONNECTION, { fetchImpl: down as unknown as typeof fetch })).rejects.toMatchObject({ kind: 'network' });
  });

  it('writes the whole setting back with only another threshold, and reads what came of it', async () => {
    let held: Record<string, unknown> = { id: 3, types: ['Run'], lthr: 170, max_hr: 195, hr_zones: [140, 150], threshold_pace: 4 };
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method === 'PUT') held = JSON.parse(init.body as string) as Record<string, unknown>;
      return new Response(JSON.stringify(init.method === 'PUT' ? held : [held]), { status: 200 });
    });
    const options = { fetchImpl: fetchImpl as unknown as typeof fetch };
    const after = await writeRunThreshold(CONNECTION, mapRunSetting([held])!, 165, options);
    expect(fetchImpl.mock.calls[0][0]).toBe(`${sportSettingsUrl('i12345')}/3?recalcHrZones=true`);
    expect(held).toEqual({ id: 3, types: ['Run'], lthr: 165, max_hr: 195, hr_zones: [140, 150], threshold_pace: 4 });
    expect(after.lthr).toBe(165);
    await writeRunThreshold(CONNECTION, after, 170, options, [141, 151]);
    expect(fetchImpl.mock.calls[2][0]).toContain('recalcHrZones=false');
    expect(held).toMatchObject({ lthr: 170, hr_zones: [141, 151] });
  });

  it('does not believe a write that changed nothing', async () => {
    const same = vi.fn(async () => new Response(JSON.stringify([SETTINGS[2]]), { status: 200 }));
    await expect(writeRunThreshold(CONNECTION, mapRunSetting(SETTINGS)!, 165, { fetchImpl: same as unknown as typeof fetch })).rejects.toMatchObject({ kind: 'rejected' });
  });
});
