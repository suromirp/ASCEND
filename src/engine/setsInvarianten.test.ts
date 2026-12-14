import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS } from '../models/exercise';
import type { PlannedSession, SessionTemplate } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { FOCUS_LEVEL_GROUPS, SETS_PER_SESSION_ADVICE, type FocusLevels, type StrengthAim } from './strengthSettings';
import { layoutsFor, type RunDay } from './weekFromRules';
import { draftPreview, draftTemplates, type DraftLayout, type KrachtblokDraft } from './krachtblokDraft';
import { BUDGET_ADVICE, slotValue, sessionValue, TARGET_MUSCLES, weekValue } from './muscleBudget';
import { exercisesForVariant } from './substitutions';
import { focusCapacity } from './focusPlan';
import { planMerge, type MergeContext, type MergePlan } from './mergeSessions';
import { setsOf } from './prescribedSets';
import { rampEntryFor, rampSlots, rampTrainingCap, rampWeek, trainingGrow } from './strengthRamp';
import type { WeekVolume } from './muscleVolume';
import type { SessionLog } from '../models/training';

// I-419 (docs/onderzoek/Sets per training en per week 2026-12-13.md, hoofdstuk 7 en 8): de invariantentest over alle
// scenario's van Forge. De matrix is die van hoofdstuk 7.2 deel b: vier doelen, 2 tot 5 dagen, 30 tot 90 minuten, elke
// opzet, tien keuzes voor niveaus en drie loopweken (5400 scenario's), met de echte engine en nagemaakte invoer.
//
// Twee soorten controle:
// - Hard: altijd rood bij een overtreding. Een nieuwe regel die dit breekt wordt nooit stil toegelaten.
// - Zacht, met ratchet: het aantal overtredingen mag niet stijgen boven `setsInvarianten.baseline.json`. Daalt het,
//   dan zegt de test dat het getal in dat bestand omlaag moet, zodat de lijst alleen kan verbeteren. Elk getal heeft
//   een backlogpunt (I-416 en verder); samenvoegen boven `sessionCap` (I-416) staat er als bekende uitzondering in.
// Een grens verandert alleen met een besluit (docs/beslissingen/2026-12-13-een-telwijze-voor-sets.md).

const LIMITS = {
  // Harde grens per spier per sessie (muscleBudget.ts#BUDGET_ADVICE.sessionCap).
  sessionCap: BUDGET_ADVICE.sessionCap,
  // Voorgestelde zachte grenzen (Scout-rapport hoofdstuk 6), nog geen regel van de app.
  softSessionMuscle: 8,
  exerciseSets: 4,
  exerciseSetsKracht: 3,
  setsPerMinute: 0.32,
  weekMuscleMax: BUDGET_ADVICE.groeiMax,
  skew: 4,
  krachtExerciseWeek: 5,
} as const;
const EPS = 1e-9;

const AIMS: StrengthAim[] = ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'];
const MINUTES = [30, 45, 60, 75, 90];
const LEVEL_SETS: { name: string; levels: FocusLevels }[] = [
  { name: 'geen nadruk', levels: {} },
  ...FOCUS_LEVEL_GROUPS.map((g) => ({ name: g, levels: { [g]: 'meer' } as FocusLevels })),
  { name: 'rug borst schouders', levels: { rug: 'meer', borst: 'meer', schouders: 'meer' } },
];
const RUN_WEEKS: { name: string; runs: RunDay[] }[] = [
  { name: 'geen loop', runs: [] },
  { name: 'een lange loop', runs: [{ weekday: 5, kind: 'lang' }] },
  { name: 'drie beenzware dagen', runs: [{ weekday: 1, kind: 'interval' }, { weekday: 3, kind: 'heuvel' }, { weekday: 5, kind: 'lang' }] },
];

interface Scenario {
  key: string;
  draft: KrachtblokDraft;
  runs: RunDay[];
}
function scenarios(): Scenario[] {
  const out: Scenario[] = [];
  for (const aim of AIMS) for (const days of [2, 3, 4, 5]) for (const layout of layoutsFor(days) as DraftLayout[]) for (const minutes of MINUTES) for (const l of LEVEL_SETS) for (const r of RUN_WEEKS) {
    out.push({ key: `${aim} ${days}d ${layout} ${minutes}m ${l.name} ${r.name}`, draft: { aim, days, layout, minutes, weeks: 8, levels: l.levels }, runs: r.runs });
  }
  return out;
}

type Counts = Record<string, number>;
const hard: Record<string, string[]> = {};
const soft: Counts = {};
const hit = (bag: Counts, name: string) => {
  bag[name] = (bag[name] ?? 0) + 1;
};
const fail = (name: string, key: string) => {
  (hard[name] ??= []).push(key);
};

const valueOf = (slots: readonly Parameters<typeof slotValue>[0][]) => sessionValue(slots as never);
const overCap = (slots: readonly Parameters<typeof slotValue>[0][], cap: number) => MUSCLE_GROUPS.filter((m) => valueOf(slots)[m] > cap + EPS);

function runScenario(s: Scenario) {
  const preview = draftPreview(s.draft, { runs: s.runs });
  const week = preview.week;
  const templates = draftTemplates({ draft: s.draft, week, blockId: 'inv', existingIds: [] });
  const capSets = focusCapacity(1, s.draft.minutes, SETS_PER_SESSION_ADVICE);

  // Hard 1: geen spier boven sessionCap, in de hele training en in de korte en de minimale versie.
  for (const t of templates) {
    for (const v of ['full', 'short', 'minimum'] as const) {
      if (overCap(exercisesForVariant(t, v), LIMITS.sessionCap).length > 0) fail(`spier boven sessionCap (${v})`, s.key);
    }
  }
  // Hard 2: nooit een stil weektekort. Elke doelspier onder zijn ondergrens staat in `short`, en `low` is een deel van `short`.
  for (const m of MUSCLE_GROUPS) {
    const t = week.targets[m];
    if (t > 0 && week.week[m] < Math.min(BUDGET_ADVICE.minimum, t) - EPS && !week.short.includes(m)) fail('stil weektekort', s.key);
  }
  if (week.low.some((m) => !week.short.includes(m))) fail('low is geen deel van short', s.key);
  // Hard 3: de korte versie is korter dan de hele training (bij minstens twee oefeningen).
  for (const t of templates) {
    const ex = t.exercises ?? [];
    if (ex.length >= 2 && setsOf(exercisesForVariant(t, 'short')) >= setsOf(ex)) fail('short niet korter dan full', s.key);
    // Hard 4: de minimale versie heeft minstens een oefening en twee sets.
    if (ex.length >= 1) {
      const min = exercisesForVariant(t, 'minimum');
      if (min.length < 1 || setsOf(min) < 2) fail('minimum te klein', s.key);
    } else fail('lege training', s.key);
    // Hard 5: een tijdmodel. De sets passen in Sets per training, de duur is een uitkomst onder je minuten.
    if (setsOf(ex) > capSets) fail('meer sets dan Sets per training', s.key);
    if (t.durationVariants.full > s.draft.minutes) fail('duur boven je minuten', s.key);
  }
  for (const d of week.days) if (d.minutes > s.draft.minutes) fail('duur boven je minuten', s.key);

  // Zacht: wat nog rood is. Per scenario hoogstens een keer geteld per soort.
  let softMuscle = false;
  let exTooMany = false;
  let tooFull = false;
  for (const t of templates) {
    const ex = t.exercises ?? [];
    if (overCap(ex, LIMITS.softSessionMuscle).length > 0) softMuscle = true;
    const limit = s.draft.aim === 'kracht' ? LIMITS.exerciseSetsKracht : LIMITS.exerciseSets;
    if (ex.some((e) => e.sets > limit)) exTooMany = true;
    if (setsOf(ex) > LIMITS.setsPerMinute * s.draft.minutes + EPS) tooFull = true;
  }
  if (softMuscle) hit(soft, 'spier boven zacht plafond 8 per sessie');
  if (exTooMany) hit(soft, 'oefening boven 4 sets per sessie (3 bij kracht)');
  if (tooFull) hit(soft, 'sessie boven 0,32 sets per minuut');
  if (MUSCLE_GROUPS.some((m) => week.week[m] > LIMITS.weekMuscleMax + EPS)) hit(soft, 'spier boven 20 per week (I-416)');
  // Scheef: een spier in twee of meer sessies met meer dan 4 sets verschil.
  const perSession = templates.map((t) => valueOf(t.exercises ?? []));
  if (TARGET_MUSCLES.some((m) => {
    const v = perSession.map((p) => p[m]).filter((x) => x > 0);
    return v.length >= 2 && Math.max(...v) - Math.min(...v) > LIMITS.skew + EPS;
  })) hit(soft, 'scheef verdeeld over de sessies');
  if (s.draft.aim === 'kracht') {
    const byExercise = new Map<string, number>();
    for (const t of templates) for (const e of t.exercises ?? []) byExercise.set(e.exerciseName, (byExercise.get(e.exerciseName) ?? 0) + e.sets);
    if ([...byExercise.values()].some((n) => n > LIMITS.krachtExerciseWeek)) hit(soft, 'kracht: dezelfde oefening boven 5 sets per week');
  }
}

// Samenvoegen (I-416): `planMerge` toetst tijd en 48 uur maar niet `sessionCap`. Bekende uitzondering, niet opgelost.
const MON = '2026-11-09';
let merged = 0;
function mergeScenarios(): void {
  const ps = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0 });
  for (const aim of AIMS) for (const days of [3, 4, 5]) for (const minutes of [60, 75, 90]) for (const l of [LEVEL_SETS[0], LEVEL_SETS.at(-1)!]) {
    const draft: KrachtblokDraft = { aim, days, layout: 'auto', minutes, weeks: 8, levels: l.levels };
    const templates: SessionTemplate[] = draftTemplates({ draft, week: draftPreview(draft).week, blockId: 'inv', existingIds: [] });
    const sessions = templates.map((t, i) => ps(`s${i}`, t.id, addDays(MON, i)));
    for (let g = 0; g < sessions.length; g++) for (let h = g + 1; h < sessions.length; h++) {
      const ctx: MergeContext = { sessions, templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today: addDays(MON, g + 1) };
      const plan = planMerge(sessions[g], sessions[h], ctx);
      if (typeof plan === 'string') continue;
      merged += 1;
      if (overCap((plan as MergePlan).slots, LIMITS.sessionCap).length > 0) hit(soft, 'samenvoegen boven sessionCap (I-416)');
    }
  }
}

const RAW = import.meta.glob<string>('./setsInvarianten.baseline.json', { query: '?raw', import: 'default', eager: true });
const baseline = JSON.parse(Object.values(RAW)[0]) as Record<string, number>;
const ALL = scenarios();

describe('sets-invarianten over alle scenario\'s (I-419)', () => {
  it('de matrix is 5400 scenario\'s', () => {
    expect(ALL).toHaveLength(5400);
  });

  it('harde invarianten en zachte tellingen', () => {
    for (const s of ALL) runScenario(s);
    mergeScenarios();
    // De samenvoeg-rekening heeft echt plannen gemaakt (anders toetst hij niets).
    expect(merged).toBeGreaterThan(100);
    // Hard: nul overtredingen, met per soort de eerste drie scenario's in het bericht.
    const failures = Object.entries(hard).map(([name, keys]) => `${name}: ${keys.length}x, bijvoorbeeld ${keys.slice(0, 3).join(' | ')}`);
    expect(failures).toEqual([]);
    // Zacht: het aantal mag niet stijgen, en daalt het dan hoort het getal in het bestand omlaag.
    const names = new Set([...Object.keys(soft), ...Object.keys(baseline)]);
    const up: string[] = [];
    const down: string[] = [];
    for (const name of names) {
      const now = soft[name] ?? 0;
      const was = baseline[name];
      if (was === undefined) up.push(`${name}: ${now} en nog niet in het bestand`);
      else if (now > was) up.push(`${name}: ${now} is meer dan ${was}`);
      else if (now < was) down.push(`${name}: ${now} is minder dan ${was}, zet het getal in setsInvarianten.baseline.json omlaag`);
    }
    expect(up).toEqual([]);
    expect(down).toEqual([]);
  }, 300_000);

  // I-430 (besluit 2026-12-14-opbouw-per-training.md): tijdens de opbouw groeit een training per week nooit meer dan 2
  // sets of het percentage, op wat je de laatste keer in die training deed. Een steekproef van de matrix, vanaf niets,
  // vanaf 30 procent en vanaf de helft, elke week alles gedaan wat er stond. Een oefening houdt altijd minstens 1 set.
  it('tijdens de opbouw groeit een training per week nooit meer dan 2 sets of het percentage', () => {
    const FROM = '2026-12-07';
    let checked = 0;
    for (const s of ALL.filter((_, i) => i % 45 === 0)) {
      const preview = draftPreview(s.draft, { runs: s.runs });
      const templates = draftTemplates({ draft: s.draft, week: preview.week, blockId: 'inv', existingIds: [] }).filter((t) => (t.exercises ?? []).length > 0);
      const full = weekValue(templates.map((t) => t.exercises!));
      for (const fraction of [0, 0.3, 0.5]) {
        const startSets = templates.map((t) => Math.round(setsOf(t.exercises!) * fraction));
        const trainingStart = startSets.reduce((a, b) => a + b, 0) / startSets.length;
        const volume = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, full[m] * fraction]));
        const entry = rampEntryFor({ weeks: fraction > 0 ? [{ weekStart: '2026-11-30', sets: volume as never, unknownSets: 0 }] : [], today: '2026-12-08', full, at: '2026-12-08T09:00:00.000Z', ...(trainingStart > 0 ? { trainingStart } : {}) });
        if (!entry) continue;
        const logs: SessionLog[] = [];
        const weeks: WeekVolume[] = [];
        const before = new Map<string, number>();
        for (let w = 1; w <= 12; w++) {
          const monday = addDays(FROM, 7 * (w - 1));
          const date = addDays(monday, 2);
          const wk = rampWeek({ entry, weeks, date, step: 0.2 });
          if (!wk) break;
          const made = templates.map((t) => {
            const cap = rampTrainingCap({ entry, week: w, templateId: t.id, logs, date, step: 0.2 });
            const slots = rampSlots(t.exercises!, wk.ratio, cap);
            const sets = setsOf(slots);
            const was = before.get(t.id) ?? (w === 1 ? trainingStart : undefined);
            const floor = t.exercises!.length;
            if (cap !== undefined && sets > Math.max(cap, floor)) fail('opbouw: training boven de grens per training', s.key);
            if (was !== undefined && was > 0 && sets > Math.max(trainingGrow(was, 0.2), floor)) fail('opbouw: training groeit meer dan 2 sets of het percentage', s.key);
            if (slots.some((x) => setsOf([x]) < 1)) fail('opbouw: oefening onder 1 set', s.key);
            before.set(t.id, sets);
            logs.push({ id: `${t.id}-${w}`, templateId: t.id, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, strengthData: [{ exerciseId: 'bench_press', exerciseName: 'Bankdrukken', sets: Array.from({ length: sets }, () => ({ reps: 8, weightKg: 60 })) }] } as unknown as SessionLog);
            return slots;
          });
          weeks.push({ weekStart: monday, sets: weekValue(made), unknownSets: 0 });
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(Object.fromEntries(Object.entries(hard).filter(([k]) => k.startsWith('opbouw')))).toEqual({});
  }, 300_000);
});
