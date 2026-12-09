import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { StrengthSettings } from './strengthSettings';
import { isLegHeavyTemplate } from './scheduler';
import { isGymStrengthTemplate } from './templateRoles';
import {
  DRAFT_MINUTES, GENERATED_MINIMUM_MINUTES, shortMinutesOf, draftLayouts, draftPreview, draftStrategy, draftStrengthModel, draftTemplates, draftWeekInput, isGeneratedTemplateId, keepAvailable, nextRevision, type KrachtblokDraft,
} from './krachtblokDraft';
import { weekFromRules } from './weekFromRules';

// Krachtblok-wizard fase 2 (docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md): het concept naar
// voorbeeld, naar trainingen en naar een blok. Nagemaakte invoer.

const DRAFT: KrachtblokDraft = { aim: 'uiterlijk', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { borst: 'meer' } };
const NOW = '2026-12-05T09:00:00.000Z';
const TODAY = '2026-12-05';
const CURRENT: StrengthProgramStrategy = {
  id: 'strength_oud', source: 'manual', startDate: '2026-11-23', plannedBlockWeeks: 8, plannedEndDate: '2027-01-18',
  sessionsPerWeek: 3, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'],
  status: 'active', createdAt: '2026-11-23T08:00:00.000Z', updatedAt: '2026-11-23T08:00:00.000Z',
};
const EXISTING = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'];

const build = (draft: KrachtblokDraft, existing: readonly string[] = EXISTING) => {
  const preview = draftPreview(draft);
  const templates = draftTemplates({ draft, week: preview.week, blockId: 'strength_nieuw', existingIds: existing });
  const strategy = draftStrategy({ draft, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: TODAY, id: 'strength_nieuw', now: NOW });
  return { preview, templates, strategy };
};

describe('naar voorbeeld', () => {
  it('de invoer van de regel: niveaus, opzet en de instellingen; zonder instelling het advies (herhalingen uit je doel)', () => {
    const input = draftWeekInput(DRAFT, { phaseId: 'phase_3', setsPerSession: 14 });
    expect(input).toMatchObject({ days: 3, minutes: 60, aim: 'uiterlijk', levels: { borst: 'meer' }, layout: 'auto', repsFollowAim: true, phaseId: 'phase_3', setsPerSession: 14 });
    expect(draftWeekInput(DRAFT, { repsFollowAim: false }).repsFollowAim).toBe(false);
    expect(draftWeekInput({ ...DRAFT, layout: 'keep' }).layout).toBe('auto');
  });

  it('per groep wat er werkelijk gepland is, met het oordeel van focusPlan', () => {
    const { lines } = draftPreview(DRAFT);
    const borst = lines.find((l) => l.group === 'borst')!;
    expect(borst).toMatchObject({ sets: 15, asked: 15, verdict: 'ruim', short: false, warn: false, text: '15 sets per week, ruim' });
    expect(lines.map((l) => l.group)).toEqual(['rug', 'borst', 'schouders', 'armen', 'benen', 'bil', 'kuit']);
  });

  it('R15: wat niet past zegt "meer past niet" en staat in amber', () => {
    const { lines, week } = draftPreview({ aim: 'lopen_bergen', days: 2, layout: 'auto', minutes: 45, weeks: 8, levels: {} });
    expect(week.short).toContain('quadriceps');
    const benen = lines.find((l) => l.group === 'benen')!;
    expect(benen.short).toBe(true);
    expect(benen.warn).toBe(true);
    expect(benen.text).toMatch(/meer past niet$/);
    expect(benen.sets).toBeLessThan(benen.asked);
  });
});

describe('minuten van 30 tot 120', () => {
  it('de opties zijn stappen van 15 van 30 tot 120', () => {
    expect([...DRAFT_MINUTES]).toEqual([30, 45, 60, 75, 90, 105, 120]);
  });

  it('meer minuten geven niet minder sets, en elke dag past in de tijd', () => {
    for (const days of [2, 3, 4, 5]) {
      let before = 0;
      for (const minutes of DRAFT_MINUTES) {
        const { week } = draftPreview({ aim: 'uiterlijk', days, layout: 'auto', minutes, weeks: 8, levels: {} });
        const total = week.days.reduce((n, d) => n + d.slots.reduce((m, x) => m + x.sets, 0), 0);
        expect(total, `${days}x${minutes}`).toBeGreaterThanOrEqual(before);
        before = total;
        week.days.forEach((d) => expect(d.minutes).toBeLessThanOrEqual(minutes));
      }
    }
  });
});

describe('naar trainingen', () => {
  it('E2.4: twee keer rekenen geeft dezelfde trainingen en dezelfde ids', () => {
    const a = build(DRAFT);
    const b = build(DRAFT);
    expect(a.templates).toEqual(b.templates);
    expect(a.strategy).toEqual(b.strategy);
    expect(a.templates.map((t) => t.id)).toEqual(['tpl_kb_strength_nieuw_1_1', 'tpl_kb_strength_nieuw_1_2', 'tpl_kb_strength_nieuw_1_3']);
  });

  it('een aangepast blok krijgt nieuwe ids: een gemaakte training wordt nooit overschreven', () => {
    const first = build(DRAFT).templates.map((t) => t.id);
    const again = build({ ...DRAFT, minutes: 75 }, [...EXISTING, ...first]).templates.map((t) => t.id);
    expect(again.some((id) => first.includes(id))).toBe(false);
    expect(again[0]).toBe('tpl_kb_strength_nieuw_2_1');
    expect(nextRevision('strength_nieuw', ['tpl_kb_strength_nieuw_7_2', 'tpl_kb_strength_nieuwer_9_1', 'tpl_kb_strength_nieuw_x_1'])).toBe(8);
    expect(isGeneratedTemplateId(again[0])).toBe(true);
    expect(isGeneratedTemplateId('tpl_upper_a')).toBe(false);
  });

  it('E2.5: elke training is kracht, heeft een belasting en past in de minuten', () => {
    for (const aim of ['uiterlijk', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of DRAFT_MINUTES) {
          const draft: KrachtblokDraft = { aim, days, layout: 'auto', minutes, weeks: 8, levels: {} };
          const { preview, templates } = build(draft);
          expect(templates).toHaveLength(days);
          templates.forEach((t, i) => {
            expect(t.type).toBe('strength');
            expect(isGymStrengthTemplate(t)).toBe(true);
            expect(t.baseStressProfile).toBeDefined();
            expect(t.durationVariants).toEqual({ full: minutes, short: shortMinutesOf(minutes), minimum: GENERATED_MINIMUM_MINUTES });
            expect(preview.week.days[i].minutes, `${aim} ${days}x${minutes}`).toBeLessThanOrEqual(minutes);
            expect(t.exercises!.length).toBeGreaterThan(0);
            expect(new Set(t.exercises!.map((e) => e.id)).size).toBe(t.exercises!.length);
            expect(t.warmup!.length).toBeGreaterThan(0);
            expect(t.cooldown!.length).toBeGreaterThan(0);
            expect(t.defaultDayOfWeek).toBeUndefined();
          });
        }
      }
    }
  });

  it('namen per familie en een zware beendag is zwaar voor de planner', () => {
    // In de volgorde van de week (maandag eerst), zoals het voorbeeld ze toont.
    const { templates: four, preview } = build({ ...DRAFT, days: 4, levels: {} });
    expect(preview.week.days.map((d) => d.kind)).toEqual(['boven', 'boven', 'onder', 'onder']);
    expect(four.map((t) => t.name)).toEqual(['Upper A', 'Upper B', 'Lower A', 'Lower B']);
    expect(four.map((t) => isLegHeavyTemplate(t))).toEqual([false, false, true, true]);
    const three = build({ ...DRAFT, layout: 'full_body' }).templates;
    expect(three.map((t) => t.name)).toEqual(['Full body A', 'Full body B', 'Full body C']);
    expect(three.every((t) => t.baseStressProfile!.lowerBodyLoad === 'heavy')).toBe(true);
  });

  it('de korte versie: 75 procent afgerond op 5, minimum 20', () => {
    expect([45, 60, 75].map(shortMinutesOf)).toEqual([35, 45, 55]);
    expect([30, 90, 105, 120].map(shortMinutesOf)).toEqual([25, 70, 80, 90]);
    expect(DRAFT_MINUTES.every((m) => shortMinutesOf(m) > GENERATED_MINIMUM_MINUTES)).toBe(true);
    expect(GENERATED_MINIMUM_MINUTES).toBe(20);
  });

  // weekValidator.ts (TEST-FRESH, AFTER-GOAL, LEG-SPACING naast een tocht) en raceBlock.ts korten alleen een beendag in
  // die `durationVariants.short` heeft; zonder sloegen ze een gemaakte training stil over.
  it('een gemaakte zware beendag kan door de planner en het wedstrijdblok worden ingekort', () => {
    for (const draft of [{ ...DRAFT, days: 4, levels: {} }, { ...DRAFT, layout: 'full_body' as const }, { ...DRAFT, days: 2, minutes: 45 }]) {
      const legs = build(draft).templates.filter((t) => isLegHeavyTemplate(t));
      expect(legs.length).toBeGreaterThan(0);
      for (const t of legs) {
        const short = t.durationVariants.short;
        const canShort = t.type === 'strength' && isLegHeavyTemplate(t) && !!short;
        expect(canShort).toBe(true);
        expect(short!).toBeLessThan(t.durationVariants.full);
        expect(short!).toBeGreaterThanOrEqual(t.durationVariants.minimum!);
      }
    }
  });

  it('een lichte beendag naast het lopen is matig voor de benen', () => {
    const draft: KrachtblokDraft = { aim: 'lopen_bergen', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: {} };
    const ctx = { runs: [{ weekday: 1, kind: 'interval' as const }, { weekday: 5, kind: 'tocht' as const }] };
    const preview = draftPreview(draft, ctx);
    const t = draftTemplates({ draft, week: preview.week, blockId: 'b', existingIds: [] });
    const light = preview.week.days.findIndex((d) => d.kind === 'onder_licht');
    expect(light).toBeGreaterThanOrEqual(0);
    expect(t[light].baseStressProfile!.lowerBodyLoad).toBe('moderate');
    expect(isLegHeavyTemplate(t[light])).toBe(false);
  });

  it('de oefeningen zijn die van het voorbeeld, met de herhalingen uit je doel', () => {
    const { preview, templates } = build({ ...DRAFT, aim: 'kracht' });
    templates.forEach((t, i) => {
      expect(t.exercises!.map((e) => [e.exerciseName, e.sets, e.reps, e.priority])).toEqual(preview.week.days[i].slots.map((s) => [s.exerciseName, s.sets, s.reps, s.priority]));
      expect(t.exercises!.find((e) => e.priority === 'core')!.reps).toBe('3-6');
    });
  });
});

describe('E2.6: je huidige trainingen houden', () => {
  it('exact de huidige lijst in dezelfde volgorde, geen nieuwe trainingen', () => {
    const draft: KrachtblokDraft = { ...DRAFT, layout: 'keep' };
    const preview = draftPreview(draft);
    expect(draftTemplates({ draft, week: preview.week, blockId: CURRENT.id, existingIds: EXISTING })).toEqual([]);
    const s = draftStrategy({ draft, current: CURRENT, over: false, templateIds: ['iets_anders'], today: TODAY, id: 'strength_nieuw', now: NOW });
    expect(s.sessionTemplateIds).toEqual(['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']);
    expect(s.splitType).toBe('upper_lower');
    expect(s.generated).toBeUndefined();
    expect(s.id).toBe(CURRENT.id);
    expect(s.sessionsPerWeek).toBe(3);
    // Houden schrijft geen minuten: het blok had er geen, dus blijft het zonder.
    expect('minutesPerSession' in s).toBe(false);
    const fresh = draftStrategy({ draft, current: CURRENT, over: true, templateIds: [], today: TODAY, id: 'strength_nieuw', now: NOW });
    expect('minutesPerSession' in fresh).toBe(false);
    // Had het blok wel minuten, dan blijven die, ook als je in de wizard andere koos.
    const withMinutes = draftStrategy({ draft: { ...draft, minutes: 45 }, current: { ...CURRENT, minutesPerSession: 75 }, over: false, templateIds: [], today: TODAY, id: 'x', now: NOW });
    expect(withMinutes.minutesPerSession).toBe(75);
  });

  it('ook bij een voorbij blok: een nieuw blok met dezelfde lijst', () => {
    const s = draftStrategy({ draft: { ...DRAFT, layout: 'keep' }, current: CURRENT, over: true, templateIds: [], today: TODAY, id: 'strength_nieuw', now: NOW });
    expect(s.id).toBe('strength_nieuw');
    expect(s.sessionTemplateIds).toEqual(CURRENT.sessionTemplateIds);
    expect(s.startDate).toBe(TODAY);
  });

  it('kan alleen als het aantal klopt: "Je hebt er 3 en kiest 4 keer."', () => {
    expect(keepAvailable(CURRENT, EXISTING, 3)).toEqual({ ok: true });
    expect(keepAvailable(CURRENT, EXISTING, 4)).toEqual({ ok: false, reason: 'Je hebt er 3 en kiest 4 keer.' });
    expect(keepAvailable(CURRENT, ['tpl_upper_a', 'tpl_lower_a'], 3)).toEqual({ ok: false, reason: 'Je hebt er 2 en kiest 3 keer.' });
    expect(keepAvailable(undefined, EXISTING, 3).ok).toBe(false);
    expect(draftLayouts(3, true)).toEqual(['auto', 'full_body', 'upper_lower_upper', 'keep']);
    expect(draftLayouts(4, false)).toEqual(['auto', 'upper_lower']);
  });
});

describe('naar het blok', () => {
  it('een nieuw blok: vandaag, de lengte die je koos, de minuten, uit de regel', () => {
    const { strategy, templates } = build({ ...DRAFT, weeks: 6, layout: 'upper_lower_upper' });
    expect(strategy).toEqual({
      id: 'strength_nieuw', source: 'manual', startDate: TODAY, plannedBlockWeeks: 6, plannedEndDate: '2027-01-16', status: 'active', createdAt: NOW, updatedAt: NOW,
      sessionsPerWeek: 3, sessionTemplateIds: templates.map((t) => t.id), splitType: 'upper_lower_upper', minutesPerSession: 60, generated: true,
    });
  });

  it('een lopend blok aanpassen houdt id en begin; het einde schuift alleen bij een andere lengte', () => {
    const same = draftStrategy({ draft: DRAFT, current: CURRENT, over: false, templateIds: ['a', 'b', 'c'], today: TODAY, id: 'x', now: NOW });
    expect([same.id, same.startDate, same.plannedEndDate, same.createdAt]).toEqual([CURRENT.id, CURRENT.startDate, CURRENT.plannedEndDate, CURRENT.createdAt]);
    expect(same.sessionTemplateIds).toEqual(['a', 'b', 'c']);
    const shorter = draftStrategy({ draft: { ...DRAFT, weeks: 4 }, current: CURRENT, over: false, templateIds: ['a'], today: TODAY, id: 'x', now: NOW });
    expect([shorter.startDate, shorter.plannedBlockWeeks, shorter.plannedEndDate]).toEqual([CURRENT.startDate, 4, '2026-12-21']);
  });

  it('de instellingen: je doel en de niveaus in forgePlan van dit blok, met de spieren van Meer', () => {
    const model = draftStrengthModel({ strengthAim: 'uiterlijk', forgeMode: 'slim', forgePlan: { ander: { focus: { muscles: ['chest'], from: '2026-10-01' } } } }, { ...DRAFT, aim: 'lopen_bergen', levels: { rug: 'meer', romp: 'meer', benen: 'onderhouden' } }, 'blok', TODAY);
    expect(model.strengthAim).toBe('lopen_bergen');
    expect(model.forgeMode).toBe('slim');
    expect(model.forgePlan!.ander).toEqual({ focus: { muscles: ['chest'], from: '2026-10-01' } });
    expect(model.forgePlan!.blok.focus).toEqual({ muscles: ['lats', 'upper_back', 'rear_delts', 'core'], from: TODAY, levels: { rug: 'meer', romp: 'meer', benen: 'onderhouden' } });
  });

  it('dezelfde niveaus houden hun dag van kiezen; alles Normaal is geen focus', () => {
    const before: StrengthSettings = { forgePlan: { blok: { focus: { muscles: ['chest'], from: '2026-11-01', levels: { borst: 'meer' } } } } };
    expect(draftStrengthModel(before, DRAFT, 'blok', TODAY).forgePlan!.blok.focus!.from).toBe('2026-11-01');
    expect(draftStrengthModel(before, { ...DRAFT, levels: { rug: 'meer' } }, 'blok', TODAY).forgePlan!.blok.focus!.from).toBe(TODAY);
    expect(draftStrengthModel(before, { ...DRAFT, levels: {} }, 'blok', TODAY).forgePlan!.blok).toEqual({});
  });

  it('het voorbeeld en de regel zijn dezelfde week', () => {
    expect(draftPreview(DRAFT).week).toEqual(weekFromRules(draftWeekInput(DRAFT)));
  });
});
