import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../models/training';
import { measuredMaxHr, ownMaxLine, ownMaxPatch, peakOfBins, resolveOwnMax, runPeak } from './ownMaxHr';
import { backAnchor, typeAnchor } from './heartAnchors';
import { maxNotice, undoMaxNotice } from './sourceAnchors';

// Alle getallen zijn nagemaakt (drempel 170, maximum 190, zoals src/engine/fixtures/runLogs.ts).
const TODAY = '2026-12-13';
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 13, 12));
});
afterAll(() => {
  vi.useRealTimers();
});

// Een loop met een borstband en een tijd per hartslag. `top`: de slagen waarop hij boven de 150 kwam, met seconden.
function run(id: string, day: string, top: [number, number][], extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id,
    templateId: 't',
    type: 'cardio',
    completedDate: day,
    completedAt: `${day}T08:00:00.000Z`,
    detail: { quality: { chestStrapSeen: true, heartRateCoveragePct: 99, movingSec: 1800 } },
    hrTime: { version: 1, wholeKm: 5, wholeMinutes: 30, builtAt: `${day}T09:00:00.000Z`, bins: [[150, 600], ...top] },
    ...extra,
  } as unknown as SessionLog;
}
const base = { heartRate: { lthr: 170, maxHr: 190 } };

describe('Maximum uit je eigen lopen: de top van een loop (I-424 stap 3)', () => {
  it('telt het hoogste getal dat in totaal minstens 10 seconden is gehaald, niet een losse piek', () => {
    expect(peakOfBins([[150, 600], [188, 4], [192, 3]])).toBe(150);
    expect(peakOfBins([[150, 600], [188, 6], [192, 5]])).toBe(188);
    expect(peakOfBins([[150, 600], [188, 6], [192, 10]])).toBe(192);
    expect(peakOfBins([[150, 5]])).toBeUndefined();
  });

  it('gebruikt de vlag van het log voor de band, niet de strenge testpoort', () => {
    const heuvel = run('a', '2026-11-01', [[196, 12]]);
    expect(runPeak(heuvel, TODAY)).toEqual({ peak: 196, day: '2026-11-01' });
    const zonderBand = run('b', '2026-11-01', [[196, 12]], { detail: { quality: { chestStrapSeen: false, heartRateCoveragePct: 99, movingSec: 1800 } } } as unknown as Partial<SessionLog>);
    expect(runPeak(zonderBand, TODAY)).toBeUndefined();
  });

  it('selecteert op de sport, niet op cardioData: een lange duurloop als tocht met outdoorData telt mee', () => {
    const duur = run('c', '2026-10-01', [[190, 12]], { type: 'hiking', outdoorData: { modality: 'run' } } as unknown as Partial<SessionLog>);
    expect(runPeak(duur, TODAY)?.peak).toBe(190);
    const wandeling = run('d', '2026-10-01', [[190, 12]], { type: 'hiking', outdoorData: { modality: 'hike' } } as unknown as Partial<SessionLog>);
    expect(runPeak(wandeling, TODAY)).toBeUndefined();
  });

  it('slaat een ingekorte loop, een oude loop en een loop zonder tijd per hartslag over', () => {
    expect(runPeak(run('e', '2026-11-01', [[196, 12]], { trim: {} } as unknown as Partial<SessionLog>), TODAY)).toBeUndefined();
    expect(runPeak(run('f', '2024-11-01', [[196, 12]]), TODAY)).toBeUndefined();
    expect(runPeak(run('g', '2026-11-01', [[196, 12]], { hrTime: undefined }), TODAY)).toBeUndefined();
  });
});

describe('Maximum uit je eigen lopen: de uitkomst en het bijstellen (I-424 stap 3)', () => {
  const two = [run('a', '2026-11-01', [[196, 12]]), run('b', '2026-11-20', [[194, 11]])];

  it('is het hoogste getal dat een tweede loop binnen 3 slagen steunt; een eenzame piek telt niet', () => {
    expect(measuredMaxHr(two, TODAY)).toEqual({ value: 196, day: '2026-11-01', runs: 2 });
    const lone = [run('a', '2026-11-01', [[200, 12]]), ...two];
    expect(measuredMaxHr(lone, TODAY)?.value).toBe(196);
    expect(measuredMaxHr([run('a', '2026-11-01', [[199, 12]])], TODAY)).toBeUndefined();
    expect(measuredMaxHr([run('a', '2026-11-01', [[199, 12]]), run('b', '2026-11-02', [[193, 12]])], TODAY)).toBeUndefined();
  });

  it('stelt je maximum alleen omhoog bij, met een regel, herkomst en de dag van de loop', () => {
    const m = measuredMaxHr(two, TODAY)!;
    const patch = ownMaxPatch(base, m, TODAY)!;
    expect(patch.heartRate).toEqual({ lthr: 170, maxHr: 196 });
    expect(patch.heartRateHistory.at(-1)).toMatchObject({ field: 'maxHr', value: 196, source: 'eigen logs', measuredOn: '2026-11-01', auto: true });
    expect(patch.sourceMaxApplied).toEqual({ 'eigen logs': 196 });
  });

  it('zet je maximum nooit omlaag en beweegt niet onder 3 slagen verschil', () => {
    const low = measuredMaxHr([run('a', '2026-11-01', [[180, 12]]), run('b', '2026-11-02', [[181, 12]])], TODAY)!;
    expect(ownMaxPatch(base, low, TODAY)).toBeUndefined();
    const near = measuredMaxHr([run('a', '2026-11-01', [[192, 12]]), run('b', '2026-11-02', [[191, 12]])], TODAY)!;
    expect(ownMaxPatch(base, near, TODAY)).toBeUndefined();
  });

  it('laat een leeg veld leeg en gehoorzaamt de instelling', () => {
    const m = measuredMaxHr(two, TODAY)!;
    expect(ownMaxPatch({ heartRate: { lthr: 170 } }, m, TODAY)).toBeUndefined();
    expect(ownMaxPatch({ ...base, ownMaxHr: 'show' }, m, TODAY)).toBeUndefined();
    expect(ownMaxPatch({ ...base, ownMaxHr: 'off' }, m, TODAY)).toBeUndefined();
    expect(resolveOwnMax(undefined)).toBe('auto');
    expect(resolveOwnMax({ ownMaxHr: 'rommel' })).toBe('auto');
  });

  it('gaat nooit over een labwaarde en nooit over een getal dat je zelf typte na die loop', () => {
    const m = measuredMaxHr(two, TODAY)!;
    const lab = typeAnchor(base, 'maxHr', 188, TODAY, 'labtest', TODAY)!;
    expect(ownMaxPatch({ ...base, ...lab }, m, TODAY)).toBeUndefined();
    // Getypt na de loop van 1 november: jouw keuze gaat voor.
    const typed = typeAnchor(base, 'maxHr', 188, '2026-11-15')!;
    expect(ownMaxPatch({ ...base, ...typed }, m, TODAY)).toBeUndefined();
    // Getypt voor die loop: de loop is nieuwer en haalt het getal omhoog.
    const older = typeAnchor(base, 'maxHr', 188, '2026-10-01')!;
    expect(ownMaxPatch({ ...base, ...older }, m, TODAY)?.heartRate).toEqual({ lthr: 170, maxHr: 196 });
  });

  it('komt na Terugzetten niet met dezelfde waarde terug, ook niet als het verloop zijn regel kwijt is', () => {
    const m = measuredMaxHr(two, TODAY)!;
    const first = ownMaxPatch(base, m, TODAY)!;
    const applied = { ...base, ...first };
    const notice = maxNotice(applied)!;
    expect(notice.from).toBe(190);
    expect(notice.to).toBe(196);
    expect(notice.line).toContain('je eigen lopen met borstband');
    const undone = undoMaxNotice(applied, notice, TODAY)!;
    const after = { ...applied, ...undone };
    expect(after.heartRate.maxHr).toBe(190);
    expect(ownMaxPatch(after, m, TODAY)).toBeUndefined();
    // Het verloop is op 100 regels afgesneden: het eigen vaste veld onthoudt het toch.
    expect(ownMaxPatch({ heartRate: { lthr: 170, maxHr: 190 }, heartRateHistory: [], sourceMaxApplied: { 'eigen logs': 196 } }, m, TODAY)).toBeUndefined();
    // Eén tik terug kan ook los van de melding.
    expect(backAnchor(applied, 'maxHr', TODAY)?.heartRate.maxHr).toBe(190);
  });

  it('zegt bij een lagere uitkomst alleen een regel en belooft nooit "aaneen"', () => {
    const low = measuredMaxHr([run('a', '2026-11-01', [[180, 12]]), run('b', '2026-11-02', [[181, 12]])], TODAY)!;
    const line = ownMaxLine(base, low)!;
    expect(line).toContain('Je maximum blijft 190');
    expect(line).not.toMatch(/aaneen/);
    expect(ownMaxLine({ ...base, ownMaxHr: 'off' }, low)).toBeUndefined();
    expect(ownMaxLine(base, undefined)).toBeUndefined();
  });
});
