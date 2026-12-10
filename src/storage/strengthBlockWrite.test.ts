// I-350: de Krachtblok-wizard maakte het blok twee keer, het eerste meteen 'completed'. Nagemaakte gegevens.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, type KrachtblokDraft } from '../engine/krachtblokDraft';
import { activeStrengthStrategy, strengthBlockWrite } from '../engine/strengthProgram';
import { acceptKrachtblok, deleteGeneratedTemplate } from './krachtblokAccept';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, wipeAllData } from './database';
import { ActivationReleased, ACTIVATION_QUEUE_LIMIT_MS, serialActivation, writeStrengthBlock } from './strengthBlockWrite';

const NOW = new Date('2026-12-09T18:19:00.000Z');
const LATER = new Date('2026-12-09T18:22:00.000Z');

function block(id: string, at = NOW): StrengthProgramStrategy {
  return {
    id, source: 'manual', startDate: '2026-12-09', sessionsPerWeek: 3, splitType: 'full_body', sessionTemplateIds: [`tpl_kb_${id}_a`],
    status: 'active', createdAt: at.toISOString(), updatedAt: at.toISOString(),
  };
}

describe('I-350: een tweede opslag binnen korte tijd maakt geen tweede blok', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('twee gelijktijdige activaties met elk een eigen id geven een blok', async () => {
    await Promise.all([
      serialActivation(() => writeStrengthBlock(block('strength_a'), NOW)),
      serialActivation(() => writeStrengthBlock(block('strength_b', LATER), LATER)),
    ]);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe('active');
    expect(all.some((s) => s.status === 'completed')).toBe(false);
  });

  it('een tweede opslag terwijl het eerste blok al staat werkt dat blok bij', async () => {
    await writeStrengthBlock(block('strength_a'), NOW);
    await writeStrengthBlock({ ...block('strength_b', LATER), sessionsPerWeek: 4 }, LATER);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: 'strength_a', sessionsPerWeek: 4, status: 'active', createdAt: NOW.toISOString() });
  });

  it('dezelfde aanroep twee keer is idempotent', async () => {
    await Promise.all([serialActivation(() => writeStrengthBlock(block('strength_a'), NOW)), serialActivation(() => writeStrengthBlock(block('strength_a'), NOW))]);
    expect(await StrengthProgramStrategiesRepo.getAll()).toHaveLength(1);
  });

  it('een fout van de ene activatie houdt de volgende niet tegen', async () => {
    await expect(serialActivation(async () => { throw new Error('mis'); })).rejects.toThrow('mis');
    await serialActivation(() => writeStrengthBlock(block('strength_a'), NOW));
    expect(await StrengthProgramStrategiesRepo.getAll()).toHaveLength(1);
  });

  it('een echt nieuw blok, ruim na het vorige, sluit het vorige wel af', () => {
    const old = block('strength_old', new Date('2026-10-01T09:00:00.000Z'));
    const out = strengthBlockWrite([old], block('strength_new', NOW), NOW.getTime(), NOW.toISOString());
    expect(out.retire).toMatchObject({ id: 'strength_old', status: 'completed' });
    expect(out.put.id).toBe('strength_new');
  });

  it('een geslaagd Akkoord en meteen een tweede als nieuw blok: een blok, en de nadruk van de tweede keuze geldt', async () => {
    // Het tweede Akkoord loopt als nieuw blok met een nieuw id, zoals bij een state die achterloopt of na Nieuw blok.
    const accept = async (draft: KrachtblokDraft, id: string, at: Date) => {
      const week = draftPreview(draft).week;
      const templates = draftTemplates({ draft, week, blockId: id, existingIds: (await SessionTemplatesRepo.getAll()).map((t) => t.id) });
      const strategy = draftStrategy({ draft, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: '2026-12-09', id, now: at.toISOString() });
      const before = (await SettingsRepo.get()).strengthModel;
      return acceptKrachtblok(
        { templates, strategy, strengthModel: draftStrengthModel(before, draft, id, '2026-12-09'), previousModel: before },
        {
          putTemplate: (t) => SessionTemplatesRepo.put(t),
          deleteTemplate: deleteGeneratedTemplate,
          readStrengthModel: async () => (await SettingsRepo.get()).strengthModel,
          writeStrengthModel: (m) => SettingsRepo.set({ strengthModel: m }),
          activate: (st) => serialActivation(async () => { await writeStrengthBlock(st, at); return true; }),
        },
      );
    };
    const base: KrachtblokDraft = { aim: 'kracht', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { borst: 'meer' } };
    expect((await accept(base, 'strength_a', NOW)).saved).toBe(true);
    expect((await accept({ ...base, levels: { rug: 'meer' } }, 'strength_b', LATER)).saved).toBe(true);

    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(1);
    const active = activeStrengthStrategy(all)!;
    const plan = (await SettingsRepo.get()).strengthModel?.forgePlan ?? {};
    expect(plan[active.id]?.focus?.levels).toEqual({ rug: 'meer' });
    expect(Object.keys(plan)).toEqual([active.id]);
  });

  it('een hangende activatie houdt de volgende niet voor altijd tegen', async () => {
    vi.useFakeTimers();
    try {
      void serialActivation(() => new Promise<void>(() => undefined));
      let ran = false;
      const next = serialActivation(async () => { ran = true; });
      await vi.advanceTimersByTimeAsync(ACTIVATION_QUEUE_LIMIT_MS + 10);
      await next;
      expect(ran).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('een oud blok dat net is bijgewerkt telt niet als nieuw: bewust Nieuw blok geeft een nieuw blok en het oude wordt completed', async () => {
    const old = { ...block('strength_old', new Date('2026-10-01T09:00:00.000Z')), updatedAt: NOW.toISOString() };
    await StrengthProgramStrategiesRepo.put(old);
    await writeStrengthBlock(block('strength_new', LATER), LATER);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all.find((s) => s.id === 'strength_old')?.status).toBe('completed');
    expect(all.find((s) => s.id === 'strength_new')?.status).toBe('active');
  });

  it('een blok met al een log op zijn trainingen wordt niet bijgewerkt', async () => {
    await StrengthProgramStrategiesRepo.put(block('strength_a', NOW));
    await SessionLogsRepo.put({ id: 'log1', templateId: 'tpl_kb_strength_a_a', type: 'strength', completedDate: '2026-12-09', completedAt: '2026-12-09T18:20:00.000Z', variant: 'full', durationMinutes: 40 } as never);
    await writeStrengthBlock(block('strength_b', LATER), LATER);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(2);
    expect(all.find((s) => s.id === 'strength_a')?.status).toBe('completed');
  });

  it('een losgelaten activatie schrijft na de grens niets meer', async () => {
    vi.useFakeTimers();
    try {
      let proceed: () => void = () => undefined;
      const gate = new Promise<void>((r) => { proceed = r; });
      let wrote = false;
      const slow = serialActivation(async (ticket) => {
        await gate;
        ticket.check();
        wrote = true;
      });
      const caught = slow.catch((e: unknown) => e);
      let ran = false;
      const next = serialActivation(async () => { ran = true; });
      await vi.advanceTimersByTimeAsync(ACTIVATION_QUEUE_LIMIT_MS + 10);
      await next;
      expect(ran).toBe(true);
      proceed();
      expect(await caught).toBeInstanceOf(ActivationReleased);
      expect(wrote).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('een losgelaten ticket schrijft niets in de blokken of de instellingen, ook niet bij samenvoegen', async () => {
    await StrengthProgramStrategiesRepo.put(block('strength_a', NOW));
    const model = { forgePlan: { strength_b: { focus: { muscles: [], from: '2026-12-09' } } } } as never;
    await SettingsRepo.set({ strengthModel: model });
    const before = JSON.stringify([await StrengthProgramStrategiesRepo.getAll(), (await SettingsRepo.get()).strengthModel]);
    const released = { released: () => true, check: () => { throw new ActivationReleased(); } };
    // Samenvoegen (binnen het venster) en een echt nieuw blok: geen van beide schrijft iets.
    await expect(writeStrengthBlock(block('strength_b', LATER), LATER, released)).rejects.toBeInstanceOf(ActivationReleased);
    await expect(writeStrengthBlock(block('strength_c', new Date('2027-01-20T09:00:00.000Z')), new Date('2027-01-20T09:00:00.000Z'), released)).rejects.toBeInstanceOf(ActivationReleased);
    expect(JSON.stringify([await StrengthProgramStrategiesRepo.getAll(), (await SettingsRepo.get()).strengthModel])).toBe(before);
  });

  it('scan: elke schrijfactie in het activatiepad staat achter een ticket-controle', async () => {
    const src = import.meta.glob<string>('../state/strengthAndReplan.ts', { query: '?raw', import: 'default', eager: true });
    const text = Object.values(src)[0];
    expect(text.match(/ticket\.check\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
    const own = import.meta.glob<string>('./strengthBlockWrite.ts', { query: '?raw', import: 'default', eager: true });
    expect(Object.values(own)[0].match(/ticket\?\.check\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
});
