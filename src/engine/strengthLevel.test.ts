// Krachtblok-wizard fase 4: je niveau (E4.3, E4.4, E4.10, E4.11, E4.13, E4.14, E4.17, E4.18, E4.19, E4.21; R30,
// R31, R32, R33, R36, R37). Alle data is nagemaakt.

import { describe, expect, it } from 'vitest';
import type { SessionLog, SetLog } from '../models/training';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import { addDays } from '../utils/dates';
import { strengthLevelFor } from './strengthReadiness';
import { acceptLevelProposal, assumedLevel, chooseLevel, declineLevelProposal, levelEntry, levelForBlock, levelNow, levelProposal, levelReasonLine, levelsByPart, proposalText, reachedLevel, resolveLevelMode, type ProposalInput } from './strengthLevel';
import { normalizeStrengthSettings, strengthModelKey, withLevelEntry, type LevelEntry, type StrengthSettings } from './strengthSettings';
import { reachedMilestones } from './strengthMilestones';

const TODAY = '2026-12-06';
let n = 0;
function log(date: string, entries: { id: string; name?: string; sets: SetLog[] }[]): SessionLog {
  n += 1;
  return { id: `log-${n}`, templateId: 'kracht-a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: entries.map((e) => ({ exerciseId: e.id, exerciseName: e.name ?? e.id, sets: e.sets })) } as SessionLog;
}
// `count` trainingen om de `every` dagen, eindigend op `last`.
function series(count: number, every: number, last: string, id = 'leg-press'): SessionLog[] {
  return Array.from({ length: count }, (_, i) => log(addDays(last, -(count - 1 - i) * every), [{ id, sets: [{ reps: 10, weightKg: 50 }] }]));
}
const row = (id: string, clearedDate: string, extra: Partial<StrengthMilestoneRow> = {}): StrengthMilestoneRow => {
  const [milestoneId, figure] = id.split('|');
  return { id, milestoneId, clearedDate, sourceSessionLogId: 'x', ...(figure ? { figure: figure as 'man' } : {}), ...extra };
};
const entry = (level: LevelEntry['level'], from: string, source: LevelEntry['source'] = 'zelf', part?: LevelEntry['part']): LevelEntry => ({ level, from, source, ...(part ? { part } : {}) });

describe('het niveau van nu (E4.3, E4.18, E4.21)', () => {
  it('de laatste regel zonder part; een regel met part telt in de stand Eén niveau niet', () => {
    const history = [entry('beginner', '2026-01-01', 'profiel'), entry('gevorderd', '2026-06-01', 'voorstel'), entry('ervaren', '2026-07-01', 'zelf', 'benen')];
    expect(levelNow({ levelHistory: history }, [], TODAY).level).toBe('gevorderd');
    expect(levelEntry(history, 'benen')?.level).toBe('ervaren');
    expect(levelsByPart({ levelHistory: history }, [], TODAY)).toEqual({ boven: 'gevorderd', benen: 'gevorderd' });
    expect(levelsByPart({ levelHistory: history, levelMode: 'onderdeel' }, [], TODAY)).toEqual({ boven: 'gevorderd', benen: 'ervaren' });
  });

  it('zonder levelMode of met een onbekende waarde: één niveau', () => {
    expect(resolveLevelMode(undefined)).toBe('een');
    expect(resolveLevelMode('per-spier')).toBe('een');
    expect(resolveLevelMode('onderdeel')).toBe('onderdeel');
    const history = [entry('beginner', '2026-07-01', 'zelf', 'benen')];
    expect(levelsByPart({ levelHistory: history, levelMode: 'raar' as 'een' }, [], TODAY)).toEqual({ boven: 'gevorderd', benen: 'gevorderd' });
  });

  it('geen regel wordt ooit gewijzigd of verwijderd: elke actie zet hoogstens een regel achteraan', () => {
    const start: StrengthSettings = { levelHistory: [entry('beginner', '2026-01-01', 'profiel')] };
    const before = JSON.stringify(start.levelHistory);
    const chosen = chooseLevel(start, 'gevorderd', '2026-02-01', 'zelf');
    expect(chosen.levelHistory?.slice(0, 1)).toEqual(JSON.parse(before));
    expect(chosen.levelHistory).toHaveLength(2);
    expect(JSON.stringify(start.levelHistory)).toBe(before);
    // Dezelfde keuze nog eens schrijft niets.
    expect(chooseLevel(chosen, 'gevorderd', '2026-03-01', 'zelf').levelHistory).toEqual(chosen.levelHistory);
    // Precies dezelfde regel twee keer achter elkaar (de start twee keer op een dag) schrijft één keer.
    const twice = withLevelEntry(withLevelEntry({}, entry('beginner', TODAY, 'profiel')), entry('beginner', TODAY, 'profiel'));
    expect(twice.levelHistory).toHaveLength(1);
    expect(withLevelEntry(twice, entry('beginner', addDays(TODAY, 1), 'profiel')).levelHistory).toHaveLength(2);
    // Een ongeldige regel verandert niets.
    expect(withLevelEntry(chosen, { level: 'meester' as 'ervaren', from: '2026-03-01', source: 'zelf' }).levelHistory).toEqual(chosen.levelHistory);
  });

  it('normalize bewaart regels met part en laat een onbekend part, niveau of bron vallen, in volgorde', () => {
    const raw = { levelHistory: [entry('beginner', '2026-01-01', 'profiel'), { level: 'gevorderd', from: '2026-02-01', source: 'zelf', part: 'romp' }, entry('ervaren', '2026-03-01', 'zelf', 'benen'), { level: 'x', from: '2026-01-01', source: 'zelf' }, { level: 'ervaren', from: '2026-02-30', source: 'zelf' }, { level: 'ervaren', from: '2026-02-03', source: 'iemand' }], levelAsked: { 'lift:squat:1|man': '2026-04-01', kapot: 'gisteren' }, levelMode: 'onderdeel' };
    expect(normalizeStrengthSettings(raw)).toEqual({ levelHistory: [entry('beginner', '2026-01-01', 'profiel'), entry('ervaren', '2026-03-01', 'zelf', 'benen')], levelAsked: { 'lift:squat:1|man': '2026-04-01' }, levelMode: 'onderdeel' });
    expect(normalizeStrengthSettings({ levelMode: 'alles' })).toEqual({});
  });
});

describe('de aanname zonder regel (E4.4)', () => {
  it('Gevorderd, of Ervaren bij meer dan 730 dagen en minstens 100 trainingen in 12 maanden; nooit Beginner', () => {
    expect(assumedLevel([], TODAY).level).toBe('gevorderd');
    // 100 trainingen in het laatste jaar plus één training 731 dagen geleden.
    const year = series(100, 3, TODAY);
    const old = log(addDays(TODAY, -731), [{ id: 'leg-press', sets: [{ reps: 10, weightKg: 50 }] }]);
    expect(assumedLevel([...year, old], TODAY)).toMatchObject({ level: 'ervaren', yearCount: 100, historyDays: 731 });
    // Precies 730 dagen: nog niet.
    const edge = log(addDays(TODAY, -730), [{ id: 'leg-press', sets: [{ reps: 10, weightKg: 50 }] }]);
    expect(assumedLevel([...year, edge], TODAY).level).toBe('gevorderd');
    // 99 trainingen in het jaar: nog niet.
    expect(assumedLevel([...series(99, 3, TODAY), old], TODAY).level).toBe('gevorderd');
  });

  it('de zin bij de aanname en bij een regel', () => {
    const now = levelNow(undefined, series(84, 4, TODAY), TODAY);
    expect(levelReasonLine(now, (d) => d)).toBe('Gevorderd. Dat neemt de app aan uit 84 krachttrainingen in het afgelopen jaar.');
    const set = levelNow({ levelHistory: [{ level: 'gevorderd', from: '2026-12-03', source: 'voorstel', reason: 'lift:squat:2|man' }] }, [], TODAY);
    expect(levelReasonLine(set, () => '3 december')).toBe('Gevorderd. Sinds 3 december, na je mijlpaal op de squat.');
  });

  it('strengthLevelFor blijft gelijk (E4.17)', () => {
    expect(strengthLevelFor(730)).toBe('gevorderd');
    expect(strengthLevelFor(731)).toBe('ervaren');
  });
});

describe('wanneer omhoog (E4.10, E4.19, R32)', () => {
  const two = [row('lift:squat:1|man', '2026-10-01'), row('lift:bankdrukken:1|man', '2026-11-01')];
  const reach = (logs: SessionLog[], rows: StrengthMilestoneRow[], part?: 'boven' | 'benen', figure: 'man' | 'vrouw' | undefined = 'man') => reachedLevel({ logs, rows, figure, today: TODAY, part });

  it('Gevorderd: 36 trainingen over minstens 12 weken en twee tilmijlpalen van trede 1', () => {
    expect(reach(series(36, 3, TODAY), two).level).toBe('gevorderd');
    expect(reach(series(35, 3, TODAY), two).level).toBe('beginner');
    // 36 trainingen in 83 dagen: te kort. In 84: genoeg.
    const short = series(36, 1, TODAY).map((l, i) => (i === 0 ? { ...l, completedDate: addDays(TODAY, -83) } : l));
    expect(reach(short, two).level).toBe('beginner');
    const ok = series(36, 1, TODAY).map((l, i) => (i === 0 ? { ...l, completedDate: addDays(TODAY, -84) } : l));
    expect(reach(ok, two).level).toBe('gevorderd');
  });

  it('twee tilmijlpalen op dezelfde oefening zijn er één; een andere kolom telt niet', () => {
    expect(reach(series(36, 3, TODAY), [row('lift:squat:1|man', '2026-10-01'), row('lift:squat:2|man', '2026-11-01')]).level).toBe('beginner');
    expect(reach(series(36, 3, TODAY), two, undefined, 'vrouw').level).toBe('beginner');
    expect(reach(series(36, 3, TODAY), two.map((r) => ({ ...r, figure: 'x' }))).level).toBe('beginner');
    expect(reachedLevel({ logs: series(36, 3, TODAY), rows: two, figure: undefined, today: TODAY }).level).toBe('beginner');
  });

  it('of eigen vooruitgang op twee oefeningen, ook alleen op toestellen (R32)', () => {
    const progress = [row('vooruitgang:leg-press', '2026-10-01'), row('vooruitgang:lat-pulldown', '2026-11-01')];
    expect(reach(series(36, 3, TODAY), progress).level).toBe('gevorderd');
    expect(reach(series(36, 3, TODAY), progress.slice(0, 1)).level).toBe('beginner');
  });

  it('Ervaren: 730 dagen, 100 trainingen in 12 maanden, en twee tilmijlpalen van trede 2 of 300 trainingen', () => {
    const logs = [...series(100, 3, TODAY), log(addDays(TODAY, -731), [{ id: 'leg-press', sets: [{ reps: 10, weightKg: 50 }] }])];
    expect(reach(logs, [row('lift:squat:2|man', '2026-01-01'), row('lift:deadlift:2|man', '2026-02-01')]).level).toBe('ervaren');
    expect(reach(logs, [row('lift:squat:2|man', '2026-01-01'), row('lift:deadlift:1|man', '2026-02-01')]).level).toBe('gevorderd');
    expect(reach(logs, []).level).toBe('beginner');
    // Een gehaalde rij blijft gehaald (append-only), ook als de logs er later anders uitzien.
    expect(reach(logs, [row('volhouden:300', '2026-02-01')]).level).toBe('ervaren');
    // Met 300 trainingen (volhouden:300) over meer dan twee jaar.
    const many = series(300, 3, TODAY);
    expect(reach(many, [row('volhouden:300', TODAY)]).level).toBe('ervaren');
    // 300 trainingen geteld telt ook zonder de rij, in beide standen; de rij telt ook per onderdeel.
    expect(reach(many, []).level).toBe('ervaren');
    expect(reach(series(300, 3, TODAY, 'back-squat'), [], 'benen').level).toBe('ervaren');
    const upper = [...series(100, 3, TODAY, 'bench-press'), log(addDays(TODAY, -731), [{ id: 'bench-press', sets: [{ reps: 10, weightKg: 50 }] }])];
    expect(reach(upper, [row('volhouden:300', '2026-02-01')], 'boven').level).toBe('ervaren');
    expect(reach(upper, [], 'boven').level).toBe('beginner');
    expect(reach(series(299, 3, TODAY), []).level).toBe('beginner');
  });

  it('per onderdeel: alleen trainingen en mijlpalen van dat onderdeel; de deadlift hoort bij benen', () => {
    const legs = series(36, 3, TODAY, 'back-squat');
    const rows = [row('lift:squat:1|man', '2026-10-01'), row('lift:deadlift:1|man', '2026-11-01')];
    expect(reach(legs, rows, 'benen').level).toBe('gevorderd');
    expect(reach(legs, rows, 'boven').level).toBe('beginner');
    expect(reach(series(36, 3, TODAY, 'bench-press'), rows, 'benen').level).toBe('beginner');
  });
});

describe('het voorstel (E4.11, R30, R31, R33, R36, R37)', () => {
  const logs = series(40, 3, TODAY);
  const rows = [row('lift:squat:1|man', '2026-11-20', { weightKg: 80, reps: 5, bodyKg: 80 }), row('lift:bankdrukken:1|man', '2026-12-01', { weightKg: 60, reps: 5, bodyKg: 80 })];
  const input = (settings: ProposalInput['settings'], more: Partial<ProposalInput> = {}): ProposalInput => ({ settings, logs, rows, figure: 'man', today: TODAY, ...more });
  const beginner: StrengthSettings = { levelHistory: [entry('beginner', '2026-06-01', 'profiel')] };

  it('komt als de voorwaarde gehaald is en het niveau lager staat', () => {
    const p = levelProposal(input(beginner));
    expect(p?.steps).toEqual([{ from: 'beginner', to: 'gevorderd', rows }]);
    expect(p?.newest.id).toBe('lift:bankdrukken:1|man');
    // Zonder regel neemt de app Gevorderd aan: dan geen voorstel.
    expect(levelProposal(input(undefined))).toBeUndefined();
    expect(levelProposal(input({ levelHistory: [entry('gevorderd', '2026-06-01', 'profiel')] }))).toBeUndefined();
  });

  it('Akkoord schrijft één regel met source voorstel; Liever niet niets aan het niveau', () => {
    const p = levelProposal(input(beginner))!;
    const yes = acceptLevelProposal(beginner, p, TODAY);
    expect(yes.levelHistory).toEqual([...beginner.levelHistory!, { level: 'gevorderd', from: TODAY, source: 'voorstel', reason: 'lift:bankdrukken:1|man' }]);
    const no = declineLevelProposal(beginner, p, TODAY);
    expect(no.levelHistory).toEqual(beginner.levelHistory);
    expect(no.levelAsked).toEqual({ 'lift:squat:1|man': TODAY, 'lift:bankdrukken:1|man': TODAY });
  });

  it('na Liever niet: een week later weer een mijlpaal geeft geen voorstel binnen acht weken (R30)', () => {
    const no = declineLevelProposal(beginner, levelProposal(input(beginner))!, TODAY);
    const later = [...rows, row('lift:deadlift:1|man', addDays(TODAY, 7))];
    expect(levelProposal(input(no, { rows: later, today: addDays(TODAY, 7) }))).toBeUndefined();
    expect(levelProposal(input(no, { rows: later, today: addDays(TODAY, 55) }))).toBeUndefined();
    expect(levelProposal(input(no, { rows: later, today: addDays(TODAY, 56) }))?.newest.id).toBe('lift:deadlift:1|man');
    // Na acht weken zonder nieuwe mijlpaal: niet.
    expect(levelProposal(input(no, { today: addDays(TODAY, 100) }))).toBeUndefined();
  });

  it('je zet het zelf lager: geen voorstel op mijlpalen die er al waren, wel op een nieuwe (R31, R37)', () => {
    const self: StrengthSettings = { levelHistory: [entry('gevorderd', '2026-06-01', 'voorstel'), entry('beginner', TODAY, 'zelf')] };
    expect(levelProposal(input(self))).toBeUndefined();
    expect(levelProposal(input(self, { today: addDays(TODAY, 10), rows: [...rows, row('lift:deadlift:1|man', addDays(TODAY, 10))] }))?.steps[0].to).toBe('gevorderd');
  });

  it('zelf Beginner na je tilmijlpalen: een volhoudmijlpaal daarna is geen aanleiding (R31, E4.12)', () => {
    // Tilmijlpalen in juni en juli, op 1 augustus zet je het zelf op Beginner, op 20 november haal je 50 trainingen.
    const self: StrengthSettings = { levelHistory: [entry('beginner', '2026-08-01', 'zelf')] };
    const summer = [row('lift:squat:1|man', '2026-06-10', { weightKg: 80, reps: 5, bodyKg: 80 }), row('lift:bankdrukken:1|man', '2026-07-10', { weightKg: 60, reps: 5, bodyKg: 80 }), row('volhouden:50', '2026-11-20')];
    expect(levelProposal(input(self, { rows: summer }))).toBeUndefined();
    // Een eerste blok of eigen vooruitgang naar Ervaren is ook geen aanleiding; een tilmijlpaal wel, en de tekst
    // noemt dan zijn gewicht en herhalingen.
    expect(levelProposal(input(self, { rows: [...summer, row('volhouden:blok', '2026-11-25')] }))).toBeUndefined();
    const lift = row('lift:roeien:1|man', '2026-11-30', { weightKg: 50, reps: 6, bodyKg: 80 });
    const p = levelProposal(input(self, { rows: [...summer, lift] }));
    expect(p?.newest.id).toBe('lift:roeien:1|man');
    expect(proposalText(p!, logs, 'hypertrofie', TODAY).fact).toBe('Je roeit nu 50 kg voor 6.');
  });

  it('een mijlpaal op de dag van je keuze telt, behalve als hij al in een voorstel stond', () => {
    const self: StrengthSettings = { levelHistory: [entry('beginner', '2026-12-01', 'zelf')] };
    expect(levelProposal(input(self))?.newest.id).toBe('lift:bankdrukken:1|man');
    const asked: StrengthSettings = { ...self, levelAsked: { 'lift:bankdrukken:1|man': '2026-12-01' } };
    expect(levelProposal(input(asked, { today: addDays('2026-12-01', 56) }))).toBeUndefined();
  });

  it('een keuze en een mijlpaal op dezelfde dag: het tijdstip beslist, niet de datum (R31, Warden fase 4 punt E)', () => {
    const at = '2026-12-01T10:00:00.000Z';
    const self: StrengthSettings = { levelHistory: [{ ...entry('beginner', '2026-12-01', 'zelf'), at }] };
    const before = [rows[0], { ...rows[1], recordedAt: '2026-12-01T09:00:00.000Z' }];
    const after = [rows[0], { ...rows[1], recordedAt: '2026-12-01T18:00:00.000Z' }];
    // Eerder die dag gehaald, daarna zelf Beginner gekozen: geen voorstel.
    expect(levelProposal(input(self, { rows: before }))).toBeUndefined();
    // Na je keuze gehaald: wel.
    expect(levelProposal(input(self, { rows: after }))?.newest.id).toBe('lift:bankdrukken:1|man');
    // Een oude rij of een oude regel zonder tijdstip: de dag zelf telt, zoals eerst.
    expect(levelProposal(input(self))?.newest.id).toBe('lift:bankdrukken:1|man');
    expect(levelProposal(input({ levelHistory: [entry('beginner', '2026-12-01', 'zelf')] }, { rows: before }))?.newest.id).toBe('lift:bankdrukken:1|man');
    // Een kapot tijdstip telt als geen tijdstip.
    expect(levelProposal(input({ levelHistory: [{ ...entry('beginner', '2026-12-01', 'zelf'), at: 'gisteren' }] }, { rows: before }))?.newest.id).toBe('lift:bankdrukken:1|man');
  });

  it('het tijdstip van een regel blijft bewaard bij het lezen; een kapot tijdstip valt weg', () => {
    const at = '2026-12-01T10:00:00.000Z';
    expect(normalizeStrengthSettings({ levelHistory: [{ ...entry('beginner', '2026-12-01'), at }, { ...entry('gevorderd', '2026-12-02'), at: 5 }] })?.levelHistory).toEqual([{ ...entry('beginner', '2026-12-01'), at }, entry('gevorderd', '2026-12-02')]);
  });

  it('na een import met veel oude mijlpalen: hoogstens één voorstel (R36)', () => {
    const old = [row('lift:squat:1|man', '2025-01-01'), row('lift:bankdrukken:1|man', '2025-02-01'), row('lift:roeien:1|man', '2025-03-01'), row('volhouden:50', '2025-04-01')];
    const p = levelProposal(input(beginner, { rows: old }));
    expect(p).toBeUndefined();
    const fresh = levelProposal(input({ levelHistory: [entry('beginner', '2024-06-01', 'profiel')] }, { rows: old }));
    expect(fresh?.steps).toHaveLength(1);
  });

  it('per onderdeel: twee onderdelen tegelijk geven één voorstel met twee stappen (R33)', () => {
    const both = [...series(40, 3, TODAY, 'back-squat'), ...series(40, 3, TODAY, 'bench-press')];
    const parted = [row('lift:squat:1|man', '2026-11-01'), row('lift:deadlift:1|man', '2026-11-02'), row('lift:bankdrukken:1|man', '2026-11-03'), row('lift:roeien:1|man', '2026-11-04')];
    const p = levelProposal(input({ levelMode: 'onderdeel', levelHistory: [entry('beginner', '2026-06-01', 'profiel')] }, { logs: both, rows: parted }));
    expect(p?.steps.map((s) => [s.part, s.from, s.to])).toEqual([['boven', 'beginner', 'gevorderd'], ['benen', 'beginner', 'gevorderd']]);
    const yes = acceptLevelProposal({ levelHistory: [] }, p!, TODAY);
    expect(yes.levelHistory?.map((e) => e.part)).toEqual(['boven', 'benen']);
  });

  it('de tekst noemt een echte set en het niveau, geen setgetal zolang het niveau niet aan de planning hangt', () => {
    const squatLogs = [log('2026-09-02', [{ id: 'back-squat', sets: [{ reps: 5, weightKg: 80 }] }]), ...series(40, 3, TODAY)];
    const p = { steps: [{ from: 'beginner' as const, to: 'gevorderd' as const, rows: [] }], newest: row('lift:squat:2|man', '2026-12-03', { weightKg: 100, reps: 5, bodyKg: 80 }) };
    const t = proposalText(p, squatLogs, 'hypertrofie', TODAY);
    expect(t).toEqual({
      eyebrow: 'Kracht',
      title: 'Je bent sterker geworden',
      fact: 'Je squat nu 100 kg voor 5. In september was dat 80 kg.',
      milestone: 'Gehaald: 1,25 keer je gewicht op de squat.',
      milestoneDate: '2026-12-03',
      question: 'Wil je je niveau daarop aanpassen?',
      changes: ['Je niveau wordt Gevorderd.'],
      when: 'Vanaf je volgende blok.',
    });
    const legs = proposalText({ ...p, steps: [{ ...p.steps[0], part: 'benen' }] }, squatLogs, 'hypertrofie', TODAY);
    expect(legs.title).toBe('Je benen zijn sterker geworden');
    expect(legs.changes).toEqual(['Benen en bil wordt Gevorderd.']);
    const up = proposalText({ ...p, steps: [{ from: 'gevorderd', to: 'ervaren', rows: [] }] }, squatLogs, 'hypertrofie', TODAY);
    expect(up.changes).toEqual(['Je niveau wordt Ervaren.']);
    for (const line of [t, legs, up].flatMap((x) => [x.title, x.fact ?? '', x.milestone, x.question, ...x.changes, x.when])) {
      expect(line).not.toMatch(/je max|maximum|\b1RM\b|level|rang|punten|elite|[–—]/i);
      expect(line).not.toMatch(/sets per week|lichte week/);
    }
  });

  it('volgt uit echte logs: van sets naar mijlpalen naar een voorstel', () => {
    const lifts = Array.from({ length: 40 }, (_, i) => log(addDays(TODAY, -(39 - i) * 3), [{ id: 'back-squat', sets: [{ reps: 5, weightKg: 85 }] }, { id: 'bench-press', sets: [{ reps: 5, weightKg: 65 }] }]));
    const found = reachedMilestones({ logs: lifts, weights: [{ date: '2026-01-01', kg: 80, source: 'manual' }], figure: 'man', today: TODAY });
    expect(found.map((r) => r.id)).toEqual(expect.arrayContaining(['lift:squat:1|man', 'lift:bankdrukken:1|man']));
    // Gehaald na de regel van de start (Beginner in juni): een voorstel naar Gevorderd.
    const p = levelProposal({ settings: { levelHistory: [entry('beginner', '2026-06-01', 'profiel')] }, logs: lifts, rows: found, figure: 'man', today: TODAY });
    expect(p?.steps[0].to).toBe('gevorderd');
    // Antwoordde je vandaag pas Beginner bij de start, dan waren al die mijlpalen er al: geen voorstel (R37).
    const today = { levelHistory: [entry('beginner', TODAY, 'profiel')] };
    expect(levelProposal({ settings: today, logs: lifts, rows: found, figure: 'man', today: TODAY })).toBeUndefined();
    const tomorrow = addDays(TODAY, 1);
    expect(levelProposal({ settings: today, logs: lifts, rows: [...found, row('lift:roeien:1|man', tomorrow)], figure: 'man', today: tomorrow })?.newest.id).toBe('lift:roeien:1|man');
  });
});

describe('een hoger niveau geldt vanaf het volgende blok (E4.13) en raakt geen gewicht (E4.14)', () => {
  it('een blok rekent met wat gold op zijn eerste dag', () => {
    const s: StrengthSettings = { levelHistory: [entry('beginner', '2026-06-01', 'profiel'), entry('gevorderd', '2026-11-15', 'voorstel')] };
    expect(levelForBlock(s, [], '2026-11-02')).toBe('beginner');
    expect(levelForBlock(s, [], '2026-11-15')).toBe('gevorderd');
    expect(levelForBlock(s, [], '2026-12-07')).toBe('gevorderd');
  });

  it('niveau, gevraagd en stand staan niet in strengthModelKey', () => {
    const base: StrengthSettings = { enabled: true, progression: 'weight_first' };
    const key = strengthModelKey(base);
    expect(strengthModelKey({ ...base, levelHistory: [entry('ervaren', TODAY, 'zelf')], levelAsked: { a: TODAY }, levelMode: 'onderdeel' })).toBe(key);
  });
});
