import { describe, it, expect } from 'vitest';
import type { MorningCheckIn } from '../../models/checkIn';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { AdviceInputs } from '../today/adviceEngine';
import { LEG_CARD_TARGET, isCompactAsk, legsChoicesShown, MORNING_CARD_UNTIL_HOUR, NOTHING_PLANNED_TEXT, lastLookedText, legsShortText, maxEffortYesterday, morningConsequence, morningPrefill, showMorningCard, sleepFetchView, suggestLegs } from './morningCard';

const TODAY = '2026-10-22';
const fresh = { index: 2, painRecent: false, contributions: [{ id: 'a' }] } as Parameters<typeof suggestLegs>[0] & object;

describe('showMorningCard with a check-in of today', () => {
  const answered = { enabled: true, minutes: 8 * 60, fromMinutes: 5 * 60, checkIn: { date: '2026-11-30', allNormal: true } as const, trainedToday: false };
  it('stays until noon, also after reload', () => {
    expect(showMorningCard(answered)).toBe(true);
    expect(showMorningCard({ ...answered, checkIn: { date: '2026-11-30', legs: 'fris' } })).toBe(true);
  });
  it('is gone after noon and after a training today', () => {
    expect(showMorningCard({ ...answered, minutes: MORNING_CARD_UNTIL_HOUR * 60 })).toBe(false);
    expect(showMorningCard({ ...answered, trainedToday: true })).toBe(false);
  });
});

describe('showMorningCard', () => {
  const base = { enabled: true, minutes: 8 * 60, fromMinutes: 5 * 60, checkIn: undefined as MorningCheckIn | undefined, trainedToday: false };

  it('shows in the morning while today is not filled in', () => {
    expect(showMorningCard(base)).toBe(true);
    expect(showMorningCard({ ...base, minutes: (MORNING_CARD_UNTIL_HOUR - 1) * 60 })).toBe(true);
  });

  it('is gone from noon, after a training of today is logged, once filled in, or when switched off', () => {
    expect(showMorningCard({ ...base, minutes: MORNING_CARD_UNTIL_HOUR * 60 })).toBe(false);
    expect(showMorningCard({ ...base, trainedToday: true })).toBe(false);
    expect(showMorningCard({ ...base, enabled: false })).toBe(false);
  });

  it('is not there yet after midnight, only from the chosen hour', () => {
    expect(showMorningCard({ ...base, minutes: 0 })).toBe(false);
    expect(showMorningCard({ ...base, minutes: 4 * 60 })).toBe(false);
    expect(showMorningCard({ ...base, minutes: 5 * 60 })).toBe(true);
    expect(showMorningCard({ ...base, minutes: 4 * 60, fromMinutes: 4 * 60 })).toBe(true);
  });
});

describe('suggestLegs', () => {
  it('knows nothing without a leg index or without anything that still counts', () => {
    expect(suggestLegs(undefined)).toBeUndefined();
    expect(suggestLegs({ ...fresh, index: 0, contributions: [] })).toBeUndefined();
  });

  it('follows the words of the leg index: fris, wat vermoeid, vermoeid', () => {
    expect(suggestLegs(fresh)).toBe('fris');
    expect(suggestLegs({ ...fresh, index: 10 })).toBe('stijf');
    expect(suggestLegs({ ...fresh, index: 15 })).toBe('spierpijn');
  });

  it('never suggests flinke spierpijn, and never fris with leg pain in the last days', () => {
    expect(suggestLegs({ ...fresh, index: 40 })).toBe('spierpijn');
    expect(suggestLegs({ ...fresh, painRecent: true })).toBe('stijf');
  });
});

describe('morningPrefill', () => {
  it('gives every value its source', () => {
    const p = morningPrefill({ legIndex: fresh, reading: { date: TODAY, lines: [], suggestedSleep: 'goed', suggestedEnergy: 'moe' } });
    expect(p).toEqual({
      legs: { value: 'fris', from: 'beenindex' },
      sleep: { value: 'goed', from: 'horloge' },
      energy: { value: 'moe', from: 'horloge' },
    });
  });

  it('leaves out what it does not know', () => {
    expect(morningPrefill({ legIndex: undefined, reading: undefined })).toEqual({});
  });
});

// The leg index counts a test lightly (about 3.5), so its "Klopt: fris" would answer for the user.
describe('the morning after a test or race', () => {
  const { templates: tpls } = buildDefaultProgramData();
  const done = (templateId: string, date: string): SessionLog => ({ id: `${templateId}-${date}`, templateId, type: 'cardio', completedDate: date, completedAt: `${date}T09:00:00Z`, variant: 'full', durationMinutes: 30, source: 'manual' });
  const ask = (logs: SessionLog[], enabled = true) => maxEffortYesterday({ logs, templates: tpls, today: TODAY, enabled });

  it('a test or race of yesterday, recognised by the role', () => {
    expect(ask([done('tpl_test_run', '2026-10-21')])).toEqual({ kind: 'test', line: 'Gisteren liep je je test. Wat je benen vanochtend zeggen, telt meer dan de beenindex.' });
    expect(ask([done('tpl_race', '2026-10-21')])?.kind).toBe('race');
    expect(ask([done('tpl_race', '2026-10-21')])?.line).toBe('Gisteren liep je je wedstrijd. Wat je benen vanochtend zeggen, telt meer dan de beenindex.');
    // A race goes before a test on the same day.
    expect(ask([done('tpl_test_run', '2026-10-21'), done('tpl_race', '2026-10-21')])?.kind).toBe('race');
    const own = { ...tpls.find((t) => t.id === 'tpl_tempo_run')!, id: 'tpl_own_test', roles: ['test' as const] };
    expect(maxEffortYesterday({ logs: [done('tpl_own_test', '2026-10-21')], templates: [...tpls, own], today: TODAY, enabled: true })?.kind).toBe('test');
  });

  it('nothing for an older test, one of today, another training, or with the setting off', () => {
    expect(ask([done('tpl_test_run', '2026-10-20')])).toBeUndefined();
    expect(ask([done('tpl_test_run', TODAY)])).toBeUndefined();
    expect(ask([done('tpl_tempo_run', '2026-10-21')])).toBeUndefined();
    expect(ask([done('tpl_test_run', '2026-10-21')], false)).toBeUndefined();
  });

  it('the legs are not filled in from the leg index that morning; sleep and energy from the watch stay', () => {
    const reading = { date: TODAY, lines: [], suggestedSleep: 'goed' as const, suggestedEnergy: 'moe' as const };
    expect(morningPrefill({ legIndex: fresh, reading, afterEffort: true })).toEqual({ sleep: { value: 'goed', from: 'horloge' }, energy: { value: 'moe', from: 'horloge' } });
    expect(morningPrefill({ legIndex: fresh, reading, afterEffort: false }).legs).toEqual({ value: 'fris', from: 'beenindex' });
  });
});

describe('morningConsequence', () => {
  const { templates } = buildDefaultProgramData();
  const day = '2026-11-03';
  const ps = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-11-02', status: 'planned', order: 0 });
  const inputs = (planned: PlannedSession[]): AdviceInputs => ({ logs: [], plannedSessions: planned, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: day, legEase: 'uit' });
  const ctx = (planned: PlannedSession[], answered: string[] = []) => ({ inputs: inputs(planned), answeredAdviceIds: new Set(answered) });
  const entry = (legs: MorningCheckIn['legs'], extra: Partial<MorningCheckIn> = {}): MorningCheckIn => ({ date: day, legs, energy: 'gewoon', sleep: 'goed', ...extra });

  it('lets a test run stand with fresh legs', () => {
    const c = morningConsequence(entry('fris'), ctx([ps('t', 'tpl_test_run', day)]));
    expect(c.kind).toBe('blijft');
    expect(c.answer).toBe('Fris genoteerd.');
    expect(c.line).toBe('Testloop 5 km blijft staan.');
    expect(c.summary).toBe('Benen fris. Testloop 5 km blijft staan.');
    expect(c.adviceId).toBeUndefined();
  });

  it('says with stiff legs on a test day that you warm up easy, without planning anything', () => {
    const planned = [ps('t', 'tpl_test_run', day)];
    const c = morningConsequence(entry('stijf'), ctx(planned));
    expect(c.line).toBe('Testloop 5 km blijft staan, warm rustig in.');
    expect(planned).toEqual([ps('t', 'tpl_test_run', day)]);
  });

  it('with muscle soreness only in the upper body there is no reason to warm up easy', () => {
    const c = morningConsequence(entry('spierpijn', { soreWhere: 'upper' }), ctx([ps('t', 'tpl_test_run', day)]));
    expect(c.line).toBe('Testloop 5 km blijft staan.');
    expect(c.answer).toBe('Spierpijn in je bovenlichaam genoteerd.');
  });

  it('names a proposal with title and the fixed sentence that nothing changes without approval', () => {
    const planned = [ps('legs', 'tpl_lower_a', '2026-11-04'), ps('easy', 'tpl_easy_run', '2026-11-05')];
    const c = morningConsequence(entry('spierpijn'), ctx(planned));
    expect(c.kind).toBe('voorstel');
    expect(c.line).toMatch(/^Voorstel: .*Benen A.*\.$/);
    expect(c.detail).toContain('Eerst een voorstel, pas na Akkoord verandert er iets.');
    expect(c.adviceId).toBe(`morning:${day}:legs`);
  });

  it('skips a proposal that you already answered', () => {
    const planned = [ps('legs', 'tpl_lower_a', '2026-11-04'), ps('easy', 'tpl_easy_run', '2026-11-05')];
    const c = morningConsequence(entry('spierpijn'), ctx(planned, [`morning:${day}:legs`]));
    expect(c.kind).not.toBe('voorstel');
  });

  it('points to the card Benen if it speaks for the training of today', () => {
    const c = morningConsequence(entry('spierpijn'), { inputs: { ...inputs([ps('legs', 'tpl_lower_a', day)]), legEase: 'voorstel' }, answeredAdviceIds: new Set() });
    expect(c.kind).toBe('kaart-benen');
    expect(c.adviceId).toBe(LEG_CARD_TARGET);
    expect(c.line).toContain('De kaart Benen staat klaar voor');
  });

  it('names the test first with two trainings, also if it is later in the day', () => {
    const planned = [{ ...ps('b', 'tpl_upper_b', day), order: 0 }, { ...ps('t', 'tpl_test_run', day), order: 1 }];
    const c = morningConsequence(entry('fris'), ctx(planned));
    expect(c.kind).toBe('blijft');
    expect(c.line).toBe('Testloop 5 km en Bovenlichaam B blijven staan.');
    expect(c.summary).toBe('Benen fris. Testloop 5 km en Bovenlichaam B blijven staan.');
  });

  it('names the order of the day with two trainings without a test', () => {
    const planned = [{ ...ps('e', 'tpl_easy_run', day), order: 1 }, { ...ps('b', 'tpl_upper_b', day), order: 0 }];
    const c = morningConsequence(entry('fris'), ctx(planned));
    expect(c.line).toBe('Bovenlichaam B en Rustige duurloop blijven staan.');
  });

  it('names with three trainings the first two and how many more there are', () => {
    const planned = [{ ...ps('t', 'tpl_test_run', day), order: 2 }, { ...ps('b', 'tpl_upper_b', day), order: 0 }, { ...ps('e', 'tpl_easy_run', day), order: 1 }];
    expect(morningConsequence(entry('fris'), ctx(planned)).line).toBe('Testloop 5 km, Bovenlichaam B en nog 1 andere blijven staan.');
  });

  it('a lighter consequence is also right with two trainings', () => {
    const planned = [ps('t', 'tpl_test_run', day), { ...ps('b', 'tpl_upper_b', day), order: 1 }];
    expect(morningConsequence(entry('stijf'), ctx(planned)).line).toBe('Testloop 5 km en Bovenlichaam B blijven staan, warm rustig in.');
  });

  it('a recovery walk is a rest day', () => {
    const c = morningConsequence(entry('fris'), ctx([ps('r', 'tpl_herstel', day)]));
    expect(c.kind).toBe('rustdag');
    expect(c.line).toBe('Herstelwandeling blijft staan.');
  });

  it('without a training today everything stays as it is', () => {
    const c = morningConsequence(entry('fris'), ctx([ps('later', 'tpl_easy_run', '2026-11-06')]));
    expect(c.kind).toBe('rustdag');
    expect(c.line).toBe(NOTHING_PLANNED_TEXT);
  });

  it('a logged or skipped training does not count as a training of today', () => {
    const skipped = { ...ps('s', 'tpl_easy_run', day), status: 'skipped' as const };
    expect(morningConsequence(entry('fris'), ctx([skipped])).line).toBe(NOTHING_PLANNED_TEXT);
  });

  it('falls back on only the answer if the consequence cannot be determined', () => {
    const broken = { inputs: { ...inputs([]), templates: undefined as unknown as AdviceInputs['templates'] }, answeredAdviceIds: new Set<string>() };
    const c = morningConsequence(entry('fris'), broken);
    expect(c.answer).toBe('Fris genoteerd.');
    expect(c.line).toBeUndefined();
    expect(c.adviceId).toBeUndefined();
  });

  it('knows Gaat goed and the short answer', () => {
    expect(morningConsequence({ date: day, allNormal: true }, ctx([])).answer).toBe('Gaat goed genoteerd.');
    expect(legsShortText({ legs: 'flink' })).toBe('Benen flinke spierpijn');
    expect(legsShortText({ allNormal: true })).toBe('Gaat goed');
  });
});

describe('legsChoicesShown', () => {
  it('hides the choices after Ja at tired until Nee on the leg question', () => {
    expect(legsChoicesShown({ hasSuggestion: true, tired: 'moe', legsDenied: false })).toBe(false);
    expect(legsChoicesShown({ hasSuggestion: true, tired: 'moe', legsDenied: true })).toBe(true);
  });
  it('shows them as normal otherwise', () => {
    expect(legsChoicesShown({ hasSuggestion: true, tired: 'gewoon', legsDenied: false })).toBe(true);
    expect(legsChoicesShown({ hasSuggestion: false, tired: 'moe', legsDenied: false })).toBe(true);
    expect(legsChoicesShown({ hasSuggestion: true, tired: undefined, legsDenied: false })).toBe(true);
  });
});

describe('isCompactAsk', () => {
  const base = { hasSuggestion: true, shortNight: false, missingSleep: false, opened: false };
  it('is compact with a proposal', () => { expect(isCompactAsk(base)).toBe(true); });
  it('is not compact without a proposal or after Anders', () => {
    expect(isCompactAsk({ ...base, hasSuggestion: false })).toBe(false);
    expect(isCompactAsk({ ...base, opened: true })).toBe(false);
  });
  it('shows the short-night question without a tap', () => { expect(isCompactAsk({ ...base, shortNight: true })).toBe(false); });
  it('shows Opnieuw ophalen without a tap when sleep is missing', () => { expect(isCompactAsk({ ...base, missingSleep: true })).toBe(false); });
});

describe('sleepFetchView', () => {
  const now = new Date(2026, 10, 18, 9, 0);
  const at = (h: number, m: number, d = 18) => new Date(2026, 10, d, h, m).toISOString();
  const withoutSleep = { date: '2026-11-18', lines: [{ key: 'hrv' as const, label: 'HRV', value: '70 ms', short: 'HRV 70 ms', note: '', tone: 'normal' as const }] };
  const withSleep = { date: '2026-11-18', lines: [{ key: 'sleep' as const, label: 'Slaap', value: '7 uur', short: 'slaap 7 uur', note: '', tone: 'normal' as const }] };

  it('without any watch number but connected: button and last attempt', () => {
    const v = sleepFetchView({ reading: undefined, linked: true, sleepOn: true, lookedAt: [at(7, 40), at(7, 52)], now });
    expect(v).toEqual({ showButton: true, lastLooked: 'Laatst gekeken 07:52' });
  });

  it('not connected and nothing: no button and no line', () => {
    expect(sleepFetchView({ reading: undefined, linked: false, sleepOn: true, lookedAt: [at(7, 52)], now })).toEqual({ showButton: false, lastLooked: undefined });
  });

  it('sleep off: no button', () => {
    expect(sleepFetchView({ reading: undefined, linked: true, sleepOn: false, lookedAt: [at(7, 52)], now }).showButton).toBe(false);
    expect(sleepFetchView({ reading: withoutSleep, linked: true, sleepOn: false, lookedAt: [], now }).showButton).toBe(false);
  });

  it('something from the watch but no sleep: button as before', () => {
    expect(sleepFetchView({ reading: withoutSleep, linked: false, sleepOn: true, lookedAt: [], now })).toEqual({ showButton: true, lastLooked: undefined });
  });

  it('with sleep: no button', () => {
    expect(sleepFetchView({ reading: withSleep, linked: true, sleepOn: true, lookedAt: [at(7, 52)], now }).showButton).toBe(false);
  });

  it('the time of yesterday or earlier gets the day added', () => {
    expect(lastLookedText([at(21, 5, 17)], now)).toBe('Laatst gekeken gisteren 21:05');
    expect(lastLookedText([at(21, 5, 12)], now)).toBe('Laatst gekeken 12 nov 21:05');
    expect(lastLookedText([undefined, 'geen datum'], now)).toBeUndefined();
  });
});

describe("the question about the legs after Ja at Ben je moe", () => {
  it("is a short question of its own, no Klopt button", async () => {
    const { legsConfirmQuestion } = await import("./morningCard");
    expect(legsConfirmQuestion("fris")).toBe("Voelen je benen fris?");
    expect(legsConfirmQuestion("stijf")).toBe("Voelen je benen wat stijf?");
    expect(legsConfirmQuestion("spierpijn")).toBe("Heb je spierpijn in je benen?");
    expect(legsConfirmQuestion("fris")).not.toMatch(/klopt/i);
  });
});
