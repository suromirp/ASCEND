// The clock is fixed to Europe/Amsterdam, because the texts show local times.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { WORKOUTS } from '../../data/workoutStructure';
import { getModalities, modalitySport } from '../../data/modalities';
import { placeBriefKeys } from '../../data/placeBrief';
import { resolveWatchModel } from '../integrations/watchFields';
import { briefing, hasBriefing, howWithoutSport, placeTransition } from './briefing/briefing';
import { OTHER_PLACE, placeRow, watchPlaceLine, PLACE_ROW_MAX } from './briefing/briefingRows';
import type { BriefingInput } from './briefing/briefingModel';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { setAmbition, setKindAmounts } from '../planning/substitutions';
import { buildSessionBrief, durationLabel } from './sessionBrief';
import { racePaces } from '../running/racePaces';
import { missionCardView } from './missionCard';
import { placeChoices, shortPlaceLabels } from '../route/trainingPlace';
import { addDays } from '../../utils/dates';

// A fixed start: buildDefaultProgramData starts on the Monday of the real week, and the lengths below depend on the
// phase.
const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-11-09' };
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;
const HILLS = byId('tpl_hill_intervals');
const DESCENT = byId('tpl_hills_descent');
const EASY = byId('tpl_easy_run');
const LONG = byId('tpl_long_run');
const TEST = byId('tpl_test_run');
const TODAY = '2026-11-11';
const NOW = new Date(2026, 10, 11, 8, 0);
// Made up: 5 km in 29:05.
const PACES = racePaces([{ date: '2026-10-29', km: 5, minutes: 29 + 5 / 60 }])!;

const plan = (templateId: string): PlannedSession => ({ id: 'p1', templateId, scheduledDate: TODAY, weekStartDate: '2026-11-09', status: 'planned', order: 0 });

function input(template: SessionTemplate, over: Partial<BriefingInput> = {}): BriefingInput {
  return {
    template,
    session: plan(template.id),
    date: TODAY,
    now: NOW,
    program: null,
    logs: [],
    routeOn: true,
    watchLink: { linked: true, autoTick: true, activities: true },
    watch: { showStatus: true, fieldsShown: true, model: resolveWatchModel(undefined), store: undefined, hasZonesNote: false, brand: 'garmin' },
    watchStatus: { kind: 'sent', sentAt: new Date(2026, 10, 11, 7, 18).toISOString() },
    weatherOn: true,
    clothingOn: true,
    fuelOn: true,
    ...over,
  };
}
const view = (t: SessionTemplate, place?: string, over: Partial<BriefingInput> = {}) => briefing(input(t, { storedPlace: place, ...over }))!;
describe('the flat version', () => {
  it('has no hills nearby, no climb and no second how-to', () => {
    for (const [t, way] of [[HILLS, 'hill_blocks_flat'], [LONG, 'long_run_flat']] as const) {
      const flat = view(t, way);
      expect(flat.hills).toBe(false);
      expect(flat.placeLine).toBeUndefined();
      expect(allText(flat)).not.toMatch(/bergop|heuvelop|omhoog/i);
      expect(flat.map.kind).toBe('route');
      expect(JSON.stringify(flat.map)).not.toMatch(/hoogtemeters/);
    }
    expect(view(HILLS, 'hill_repeats_outdoor').hills).toBe(true);
  });
});
const allText = (v: ReturnType<typeof view>) => [
  v.head.purpose, ...v.heart.facts.map((f) => `${f.value} ${f.label}`), v.heart.paceNote, v.placeLine, ...v.rows.map((r) => r.line), ...v.stopSignals,
  ...(v.heart.plan?.timeline.map((s) => `${s.label} ${s.detail ?? ''}`) ?? []),
].filter(Boolean).join(' | ');

describe('hill intervals per way', () => {
  it('hill (the default): hard uphill, on the hill, back down', () => {
    const v = view(HILLS);
    expect(v.place).toBe('hill_repeats_outdoor');
    expect(v.heart.facts.map((f) => f.label)).toEqual(['totaal', 'hard bergop', 'op de heuvel']);
    expect(v.stopSignals.join(' ')).toContain('terug naar beneden');
    expect(v.heart.plan?.timeline.some((s) => s.label === 'Hard bergop')).toBe(true);
  });
  it('StairMaster: no hill, no uphill, no back down', () => {
    const v = view(HILLS, 'stairmaster_intervals');
    const text = allText(v).toLowerCase();
    for (const word of ['bergop', 'heuvel op', 'op de heuvel', 'naar beneden']) expect(text).not.toContain(word);
    expect(v.heart.facts.map((f) => f.label)).toEqual(['totaal', 'stevig traplopen', 'op de trap']);
    expect(v.stopSignals.join(' ')).toContain('rustig doorstappen');
    expect(v.heart.plan?.timeline.map((s) => s.label)).toContain('Stevig traplopen');
  });
  it('treadmill on incline: on the incline and on the belt', () => {
    const v = view(HILLS, 'incline_treadmill_intervals');
    const text = allText(v).toLowerCase();
    expect(text).not.toContain('op de heuvel');
    expect(text).not.toContain('naar beneden');
    expect(v.heart.facts.map((f) => f.label)).toEqual(['totaal', 'hard op de helling', 'op de loopband']);
    expect(v.stopSignals.join(' ')).toContain('rustig op de band');
  });
  it('hill sprints and descending on the belt or the StairMaster says honestly that the descent is missing', () => {
    expect(view(DESCENT, 'incline_treadmill_intervals').heart.facts[2].value).toBe('Geen afdaling');
    expect(view(DESCENT, 'stairmaster_intervals').heart.facts[2].value).toBe('Geen afdaling');
    expect(allText(view(DESCENT, 'stairmaster_intervals')).toLowerCase()).not.toContain('bergop');
  });
  it('which sport a way counts stays: StairMaster counts as walking', () => {
    expect(modalitySport('stairmaster_intervals')).toBe('hiking');
    expect(view(HILLS, 'stairmaster_intervals').head.eyebrow).toBe('WANDELEN · TRAP');
    expect(view(HILLS, 'stairmaster_intervals').head.purpose).toBe('Klimkracht in je benen, in korte stevige blokken op de trap.');
    expect(view(HILLS, 'stairmaster_intervals').heart.label).toBe('Wat je doet');
    expect(view(HILLS).heart.label).toBe('Wat je loopt');
    expect(view(HILLS).head.eyebrow).toBe('HARDLOPEN · BERGOP');
  });
  it('every own text belongs to a way that the training really knows', () => {
    for (const { place, templateId } of placeBriefKeys()) expect(getModalities(templateId)?.some((m) => m.key === place)).toBe(true);
  });
});

describe('no sentence double in one block', () => {
  it('"telt als wandelen" is once in the line under the chips', () => {
    const line = view(HILLS, 'stairmaster_intervals').placeLine!;
    expect(line.match(/telt als wandelen/gi)).toHaveLength(1);
    expect(howWithoutSport('A. Telt als wandelen, niet als hardlopen.', undefined)).toContain('Telt als');
  });
  it('for every training and every way: no sentence twice in the line, the stop rules or the key figures', () => {
    for (const t of templates) {
      for (const p of placeChoices(t.id)) {
        const v = briefing(input(t, { storedPlace: p.key }));
        if (!v) continue;
        for (const block of [splitSentences(v.placeLine ?? ''), v.stopSignals, v.heart.facts.map((f) => `${f.value} ${f.label}`)]) {
          const seen = block.map((s) => s.toLowerCase().replace(/^dit /, ''));
          expect(new Set(seen).size, `${t.id} ${p.key}: ${block.join(' / ')}`).toBe(seen.length);
        }
      }
    }
  });
});

function splitSentences(s: string): string[] {
  return s.split(/(?<=\.)\s+/).map((x) => x.trim()).filter(Boolean);
}

describe('the total at the top is the end of the timeline', () => {
  it('35 minutes planned and six repeats did not fit (10 + 6 x 3 + 10 = 38)', () => {
    const t: SessionTemplate = {
      ...HILLS,
      durationVariants: { ...HILLS.durationVariants, full: 35 },
      weeklyProgression: [{ weekInPhase: 1, targetMinutes: 30 }],
    };
    const p = buildWorkoutPlan(t, TODAY, null)!;
    expect(p.repeats).toBe(6);
    const seconds = p.timeline.reduce((s, x) => s + x.seconds, 0);
    expect(seconds).toBe(35 * 60);
    // Cooling down gives its time back first, down to 5 minutes; the warm-up then stays at 10.
    expect(p.timeline[0].seconds).toBe(10 * 60);
    expect(p.timeline.at(-1)!.seconds).toBe(7 * 60);
    expect(view(t).heart.facts[0]).toEqual({ value: '35 min', label: 'totaal' });
  });
  // The ambition "Rustig" and the amount "Minder" shorten trainings, and then the repeats most often do not fit.
  const edgesOf = (p: ReturnType<typeof buildWorkoutPlan>) => p!.items.filter((i) => 'step' in i).map((i) => ('step' in i ? i.step.seconds / 60 : 0));
  const withSetting = <T,>(setting: 'rustig' | 'minder', fn: () => T): T => {
    if (setting === 'rustig') setAmbition('rustig');
    else setKindAmounts({ strength: 'less', long: 'less', hard: 'less', ruck: 'less', easy: 'less', cycling: 'less' });
    try { return fn(); } finally { setAmbition('standaard'); setKindAmounts(undefined); }
  };
  for (const setting of ['rustig', 'minder'] as const) {
    it(`${setting}: hill intervals 25, tempo run 30, intervals 40 and fartlek 35 fit; cool-down first, warm-up with hard never under 8`, () => {
      withSetting(setting, () => {
        const cases: [string, string, number, number[]][] = [
          ['tpl_hill_intervals', '2026-11-30', 25, [10, 6]],
          ['tpl_tempo_run', '2026-11-30', 30, [8, 5]],
          ['tpl_intervals', '2026-11-30', 40, [12, 7]],
          ['tpl_fartlek', '2026-11-16', 35, [11.5, 6]],
        ];
        for (const [id, date, minutes, edges] of cases) {
          const p = buildWorkoutPlan(byId(id), date, program)!;
          expect(p.totalMinutes, id).toBe(minutes);
          expect(p.timeline.reduce((s, x) => s + x.seconds, 0), id).toBe(minutes * 60);
          expect(edgesOf(p), id).toEqual(edges);
        }
        // Nine times fartlek does not fit in 35 minutes: cooling down is already 5, the warm-up stops at 8, and 35:30
        // is left.
        const over = buildWorkoutPlan(byId('tpl_fartlek'), '2026-11-23', program)!;
        expect(over.repeats).toBe(9);
        expect(edgesOf(over)).toEqual([8, 5]);
        expect(over.timeline.reduce((s, x) => s + x.seconds, 0)).toBe(35 * 60 + 30);
      });
    });
  }
  it('default: fartlek 40 with seven repeats ends at 40, not at 40:30', () => {
    const p = buildWorkoutPlan(byId('tpl_fartlek'), '2026-09-01', program)!;
    expect(p.timeline.reduce((s, x) => s + x.seconds, 0)).toBe(p.totalMinutes * 60);
  });
  it('for every training, every way and half a year of days', () => {
    for (const t of templates) {
      if (!WORKOUTS[t.id]) continue;
      for (let d = 0; d < 26 * 7; d += 3) {
        const date = addDays('2026-09-01', d);
        const p = buildWorkoutPlan(t, date, program);
        const v = briefing(input(t, { date, program, session: undefined }));
        if (!p || !v || v.heart.facts[0]?.label !== 'totaal') continue;
        const end = Math.round(p.timeline.reduce((s, x) => s + x.seconds, 0) / 60);
        expect(v.heart.facts[0].value, `${t.id} ${date}`).toBe(durationLabel(end));
      }
    }
  });
});

describe('the row with ways does not fall off', () => {
  it('at most three chips; with more the default and a chip to the sheet, with the chosen name (like Start bij)', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((key) => ({ key }));
    expect(placeRow(many.slice(0, 3), 'c')).toEqual({ chips: many.slice(0, 3), more: false });
    expect(placeRow(many, 'd')).toEqual({ chips: [many[0]], more: true, other: many[3] });
    expect(placeRow(many, 'a')).toEqual({ chips: [many[0]], more: true });
    expect(placeRow(many, undefined)).toEqual({ chips: [many[0]], more: true });
  });
  it('the hill intervals: Heuvel, Loopband, StairMaster, Vlak', () => {
    expect(shortPlaceLabels(placeChoices('tpl_hill_intervals').map((p) => p.label))).toEqual(['Heuvel', 'Loopband', 'StairMaster', 'Vlak']);
  });
  it('every training on foot: the short names in the row fit in 328 px (rough measure: 7,5 px per character, 34 px border, Meer 90 px; Lookout measures the real size at 360 px)', () => {
    for (const t of templates) {
      const places = placeChoices(t.id).filter((p) => !p.locked);
      if (places.length < 2 || !hasBriefing(t)) continue;
      for (const chosen of places) {
        const row = placeRow(places, chosen.key);
        const shown = row.more ? [...row.chips, row.other ?? { label: OTHER_PLACE }] : row.chips;
        // The short names as the row shows them; the chip to the sheet has an extra arrow of 20 px.
        const all = shortPlaceLabels(places.map((p) => p.label));
        const names = shown.map((p) => ('key' in p ? all[places.indexOf(p as typeof places[number])] : p.label));
        const width = names.reduce((s, n, i) => s + Math.min(n.length * 7.5, 136) + 34 + (row.more && i === names.length - 1 ? 20 : 0), 0) + 8 * (names.length - 1);
        expect(width, `${t.id} ${chosen.key}`).toBeLessThanOrEqual(328);
        expect(row.chips.length).toBeLessThanOrEqual(PLACE_ROW_MAX);
      }
    }
  });
});

describe('the watch with another way', () => {
  it('StairMaster: says honestly that the running workout is on it and what you start', () => {
    expect(watchPlaceLine(HILLS, 'stairmaster_intervals', 'on')).toBe('Er staat een hardloopworkout op. Start Stair Stepper zonder workout.');
    const row = view(HILLS, 'stairmaster_intervals').rows.find((r) => r.id === 'watch')!;
    expect(row.line).toBe('Er staat een hardloopworkout op. Start Stair Stepper zonder workout. Afvinken gaat vanzelf.');
    expect(row.tone).toBe('warn');
  });
  it('not sent yet (pending, later): a workout comes to your watch', () => {
    for (const kind of ['pending', 'later'] as const) {
      const row = view(HILLS, 'stairmaster_intervals', { watchStatus: kind === 'later' ? { kind, goesOn: '2026-11-12' } : { kind } }).rows.find((r) => r.id === 'watch')!;
      expect(row.line).toBe(`Er komt ${kind === 'later' ? 'morgen ' : ''}een hardloopworkout op je horloge. Start Stair Stepper zonder workout. Afvinken gaat vanzelf.`);
      expect(row.tone).toBe('warn');
    }
  });
  it('setting yourself: the ordinary tone, no amber', () => {
    const row = view(HILLS, 'stairmaster_intervals', { watchStatus: { kind: 'unlinked' } }).rows.find((r) => r.id === 'watch')!;
    expect(row.tone).toBeUndefined();
  });
  it('the treadmill is running too: no line, the workout fits', () => {
    expect(watchPlaceLine(HILLS, 'incline_treadmill_intervals', 'on')).toBeUndefined();
    expect(watchPlaceLine(EASY, 'run_treadmill', 'on')).toBeUndefined();
    expect(view(HILLS, 'incline_treadmill_intervals').rows.find((r) => r.id === 'watch')?.tone).toBeUndefined();
  });
  it('a watch that does not tick off: the same line, without Afvinken gaat vanzelf', () => {
    const row = view(HILLS, 'stairmaster_intervals', { watchLink: { linked: true, autoTick: false, activities: true } }).rows.find((r) => r.id === 'watch')!;
    expect(row.line).toBe('Er staat een hardloopworkout op. Start Stair Stepper zonder workout.');
  });
  it('Horlogestatus tonen off: still the honest line, because the workout is on it', () => {
    const v = view(HILLS, 'stairmaster_intervals', { watch: { showStatus: false, fieldsShown: true, model: resolveWatchModel(undefined), store: undefined, hasZonesNote: false, brand: 'garmin' } });
    expect(v.rows.find((r) => r.id === 'watch')?.line).toContain('Er staat een hardloopworkout op.');
  });
  it('no workout of ASCEND on your watch (not connected): only what you start, no Workout zelf instellen', () => {
    const v = view(HILLS, 'stairmaster_intervals', { watchStatus: { kind: 'unlinked' }, watchLink: { linked: false, autoTick: false, activities: false } });
    const line = v.rows.find((r) => r.id === 'watch')?.line ?? '';
    expect(line).toBe('Start Stair Stepper zonder workout.');
    expect(watchPlaceLine(HILLS, 'stairmaster_intervals', undefined)).toBe('Start Stair Stepper zonder workout.');
  });
});

describe('the own walking workout on the StairMaster', () => {
  const row = (watchStatus: BriefingInput['watchStatus'], over: Partial<BriefingInput> = {}) => view(HILLS, 'stairmaster_intervals', { watchStatus, watchLink: { linked: true, autoTick: false, activities: true }, ...over }).rows.find((r) => r.id === 'watch')!;
  it('sent: the walking workout is on it, without amber and without Start zonder workout', () => {
    const r = row({ kind: 'sent', wants: 'Walk', wrote: 'Walk' });
    expect(r.line).toBe('Er staat een wandelworkout op. Start hem bij Wandelen.');
    expect(r.tone).toBeUndefined();
  });
  it('chosen after sending: the running workout is still on it', () => {
    const r = row({ kind: 'stale', wants: 'Walk', wrote: 'Run' });
    expect(r.line).toBe('Er staat nog een hardloopworkout op. De wandelworkout komt eraan.');
    expect(r.tone).toBe('warn');
  });
  it('chosen before sending, the day itself or the evening before: it is coming', () => {
    expect(row({ kind: 'pending', wants: 'Walk' }).line).toBe('Er komt een wandelworkout op je horloge.');
    // More than 7 days ahead: with the day on which it goes. Today is a Wednesday.
    expect(row({ kind: 'later', goesOn: '2026-11-12', wants: 'Walk' }).line).toBe('Er komt morgen een wandelworkout op je horloge.');
    expect(row({ kind: 'later', goesOn: '2026-11-14', wants: 'Walk' }).line).toBe('Er komt op zaterdag 14 november een wandelworkout op je horloge.');
    expect(row({ kind: 'pending', wants: 'Walk' }).tone).toBeUndefined();
  });
  it('sending failed or the connection expired: the old one stays and the line says so', () => {
    const r = row({ kind: 'failed', reason: 'sleutel niet herkend', wants: 'Walk', wrote: 'Run' });
    expect(r.line).toBe('Versturen lukte niet: er staat nog een hardloopworkout op. Start Stair Stepper zonder workout.');
    expect(r.tone).toBe('warn');
    expect(row({ kind: 'failed', reason: 'geen verbinding', wants: 'Walk' }).line).toBe('Versturen lukte niet. Start Stair Stepper zonder workout.');
  });
  it('sending to the watch is off: nothing comes, only what you start', () => {
    expect(row({ kind: 'unlinked' }).line).toBe('Start Stair Stepper zonder workout.');
  });
  it('the setting off after the walking workout was on it: the line says what is really there', () => {
    expect(row({ kind: 'stale', wants: 'Run', wrote: 'Walk' }).line).toBe('Er staat een wandelworkout op. Start Stair Stepper zonder workout.');
  });
  it('back to outdoors: the line says the walking workout is still on it, also if sending fails', () => {
    const outside = (watchStatus: BriefingInput['watchStatus']) => view(HILLS, 'hill_repeats_outdoor', { watchStatus, watchLink: { linked: true, autoTick: false, activities: true } }).rows.find((x) => x.id === 'watch')!;
    expect(outside({ kind: 'stale', wants: 'Run', wrote: 'Walk' }).line).toBe('Er staat nog een wandelworkout op. De hardloopworkout komt eraan.');
    const failed = outside({ kind: 'failed', reason: 'geen verbinding', wants: 'Run', wrote: 'Walk' });
    expect(failed.line).toBe('Versturen lukte niet: er staat nog een wandelworkout op.');
    expect(failed.tone).toBe('warn');
    // Sent again: the ordinary line.
    expect(outside({ kind: 'sent', sentAt: new Date(2026, 10, 11, 7, 18).toISOString() }).line).toContain('Staat erop');
  });
  it('failed with an older walking workout on it: the line does not contradict itself', () => {
    const r = row({ kind: 'failed', reason: 'geen verbinding', wants: 'Walk', wrote: 'Walk' });
    expect(r.line).toBe('Er staat een wandelworkout op. Een wijziging versturen lukte niet. Start hem bij Wandelen.');
    expect(r.line).not.toContain('zonder workout');
    expect(r.tone).toBe('warn');
  });
  it('the long run as a walk outdoors: no own workout, the honest line as before', () => {
    const r = view(LONG, 'long_hike_outdoor').rows.find((x) => x.id === 'watch')!;
    expect(r.line).toContain('Er staat een hardloopworkout op.');
  });
  it('fits on 360 px: no line longer than three lines of 40 characters', () => {
    for (const st of [{ kind: 'sent', wants: 'Walk', wrote: 'Walk' }, { kind: 'stale', wants: 'Walk', wrote: 'Run' }, { kind: 'failed', wants: 'Walk', wrote: 'Run' }, { kind: 'failed', wants: 'Walk', wrote: 'Walk' }] as const) {
      expect(view(HILLS, 'stairmaster_intervals', { watchStatus: st }).rows.find((r) => r.id === 'watch')!.line.length).toBeLessThanOrEqual(120);
    }
  });
});

describe('the pace is in the Briefing', () => {
  it('a long run with test run: the pace as key figure and the sentence about the test run', () => {
    const v = view(EASY, undefined, { paces: PACES });
    expect(v.heart.facts.at(-1)).toEqual({ value: '7:15 tot 8:20', label: 'per km' });
    expect(v.heart.paceNote).toMatch(/^Tempo uit je testloop van 29 oktober\./);
  });
  it('a long run on the treadmill: the pace too (you set the belt to it)', () => {
    expect(view(EASY, 'run_treadmill', { paces: PACES }).heart.facts.at(-1)?.label).toBe('per km');
    expect(view(LONG, 'long_run_treadmill', { paces: PACES }).heart.facts.some((f) => f.label === 'omhoog als het kan')).toBe(false);
  });
  it('no test run: no pace and no test run sentence', () => {
    const v = view(EASY);
    expect(v.heart.facts.some((f) => f.label === 'per km')).toBe(false);
    expect(v.heart.paceNote).toBeUndefined();
  });
  it('hill sprints on the belt with test run: the pace is added, Geen afdaling stays', () => {
    const facts = view(DESCENT, 'incline_treadmill_intervals', { paces: PACES }).heart.facts;
    expect(facts.some((f) => f.value === 'Geen afdaling')).toBe(true);
    expect(facts.at(-1)?.label).toBe('per km');
  });
  it('StairMaster or cycling: no pace per km', () => {
    expect(view(HILLS, 'stairmaster_intervals', { paces: PACES }).heart.facts.some((f) => f.label === 'per km')).toBe(false);
    expect(view(EASY, 'bike_outdoor', { paces: PACES }).heart.facts.some((f) => f.label === 'per km')).toBe(false);
  });
  it('the test run itself: the facts of the test, no made-up pace', () => {
    const v = view(TEST, undefined, { paces: PACES });
    expect(v.heart.facts[0]).toEqual({ value: '5 km', label: 'op tijd' });
    expect(v.heart.facts.some((f) => f.label === 'per km')).toBe(false);
  });
  it('the mission card no longer has a pace for a training with a Briefing', () => {
    expect(missionCardView({ briefingReach: true, briefingButton: false, quickComplete: false, inAppStrength: false }).pace).toBe(false);
    expect(missionCardView({ briefingReach: false, briefingButton: false, quickComplete: false, inAppStrength: false }).pace).toBe(true);
  });
  it('the key figures of the session itself (Vandaag, info) do not change', () => {
    expect(buildSessionBrief(HILLS, TODAY, null).facts.map((f) => f.label)).toEqual(['totaal', 'hard bergop', 'op de heuvel']);
  });
});

describe('beweging', () => {
  it('the transition with another way: in Rustig and Uit straight to the end state', () => {
    expect(placeTransition('full')).toContain('200ms');
    expect(placeTransition('calm')).toBeUndefined();
    expect(placeTransition('off')).toBeUndefined();
  });
});
