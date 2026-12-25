import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { isKeySession } from '../today/adviceShared';
import { DEFAULT_KEY_FOCUS, isKeyFor, keyFocusOf, keyLabel, keyPhrase, keyRank, nextKeySession, type KeyFocus } from './keySession';

// A made-up week with the built-in templates. Today is a Monday.
const TODAY = '2026-11-16';
const templates = buildDefaultProgramData().templates;
let n = 0;
const at = (templateId: string, date: string, minutes: number, over: Partial<PlannedSession> = {}): PlannedSession =>
  ({ id: `s${++n}-${templateId}`, templateId, scheduledDate: date, status: 'planned', plannedMinutes: minutes, ...over } as PlannedSession);

// The minutes per day follow below. For a trek there is a mountain hike on Saturday and a pack walk on Wednesday.
const week = () => [
  at('tpl_lower_a', '2026-11-16', 75),
  at('tpl_easy_run', '2026-11-17', 40),
  at('tpl_upper_a', '2026-11-18', 60),
  at('tpl_tempo_run', '2026-11-19', 50),
  at('tpl_hill_intervals', '2026-11-21', 55),
  at('tpl_long_run', '2026-11-22', 70),
];
const next = (sessions: PlannedSession[], focus: KeyFocus, logs: SessionLog[] = [], leave: LeavePeriod[] = []) =>
  nextKeySession(sessions, templates, logs, TODAY, focus, undefined, leave);

const TEN_K: KeyFocus = { goal: 'run_race', variant: '10k' };

describe('the key session per kind of goal', () => {
  it('10 km: the tempo run, not the longest training (Benen A)', () => {
    expect(next(week(), TEN_K)).toMatchObject({ name: 'Tempoloop', date: '2026-11-19', minutes: 50 });
  });

  it('10 km without tempo or intervals: the hill intervals, and then the long endurance run', () => {
    const noTempo = week().filter((s) => s.templateId !== 'tpl_tempo_run');
    expect(next(noTempo, TEN_K)?.name).toBe('Heuvelintervallen');
    expect(next(noTempo.filter((s) => s.templateId !== 'tpl_hill_intervals'), TEN_K)?.name).toBe('Lange duurloop');
  });

  it('marathon: the long endurance run', () => {
    expect(next(week(), { goal: 'run_race', variant: 'marathon' })?.name).toBe('Lange duurloop');
  });

  it('trek or GR5: the mountain trek, then the backpack walk, then the long endurance run', () => {
    const trek: KeyFocus = { goal: 'trek_hut' };
    const withHike = [...week(), at('tpl_ruck_walk', '2026-11-18', 60), at('tpl_mountain_hike', '2026-11-21', 180)];
    expect(next(withHike, trek)?.name).toBe('Bergtocht');
    expect(next(withHike.filter((s) => s.templateId !== 'tpl_mountain_hike'), trek)?.name).toBe('Rugzakwandeling');
    expect(next(week(), trek)?.name).toBe('Lange duurloop');
  });

  it('trail: the long endurance run or mountain trek with metres of climb', () => {
    expect(next(week(), { goal: 'trail', variant: 'kort' })?.name).toBe('Lange duurloop');
  });

  it('triathlon: the longest duration of bike or run', () => {
    expect(next([...week(), at('tpl_bike', '2026-11-20', 90)], { goal: 'triathlon' })?.name).toBe('Fietstocht');
    expect(next(week(), { goal: 'triathlon' })?.name).toBe('Lange duurloop');
  });

  it('a goal without a kind (own sport, old goal): the long endurance run or the mountain trek, as always', () => {
    expect(next(week(), DEFAULT_KEY_FOCUS)?.name).toBe('Lange duurloop');
  });

  it('without a goal it follows the direction', () => {
    expect(next(week(), { direction: 'maintain' })?.name).toBe('Lange duurloop');
    expect(next(week(), { direction: 'stronger' })?.name).toBe('Benen A (zwaar)');
    expect(next(week(), { direction: 'easy' })).toBeUndefined();
  });
});

describe('randgevallen', () => {
  it('a week without a suitable training gives no key session', () => {
    const onlyStrength = [at('tpl_lower_a', '2026-11-16', 75), at('tpl_upper_a', '2026-11-18', 60), at('tpl_easy_run', '2026-11-17', 40)];
    expect(next(onlyStrength, TEN_K)).toBeUndefined();
  });

  it('two equally long candidates: the earliest, and on the same day a fixed order', () => {
    const two = [at('tpl_intervals', '2026-11-24', 50), at('tpl_tempo_run', '2026-11-19', 50)];
    expect(next(two, TEN_K)?.date).toBe('2026-11-19');
    const sameDay = [at('tpl_tempo_run', '2026-11-19', 50, { id: 'b' }), at('tpl_intervals', '2026-11-19', 50, { id: 'a' })];
    expect(next(sameDay, TEN_K)?.sessionId).toBe('a');
    expect(next([...sameDay].reverse(), TEN_K)?.sessionId).toBe('a');
  });

  it('the day itself still counts, until there is a log', () => {
    const today = [at('tpl_tempo_run', TODAY, 50, { id: 'vandaag' }), at('tpl_tempo_run', '2026-11-23', 50, { id: 'later' })];
    expect(next(today, TEN_K)?.sessionId).toBe('vandaag');
    const log = { id: 'l', plannedSessionId: 'vandaag', completedDate: TODAY } as SessionLog;
    expect(next(today, TEN_K, [log])?.sessionId).toBe('later');
  });

  it('a skipped training and a training of yesterday do not count', () => {
    const s = [at('tpl_tempo_run', '2026-11-15', 50), at('tpl_tempo_run', '2026-11-19', 50, { status: 'skipped' }), at('tpl_long_run', '2026-11-22', 70)];
    expect(next(s, TEN_K)?.name).toBe('Lange duurloop');
  });

  it('a vacation without training or an own trek in the week: that training does not count', () => {
    const holiday: LeavePeriod = { id: 'v', kind: 'no_training', startDate: '2026-11-18', endDate: '2026-11-21' };
    expect(next(week(), TEN_K, [], [holiday])?.name).toBe('Lange duurloop');
    const trek: LeavePeriod = { id: 't', kind: 'trek', startDate: '2026-11-19', endDate: '2026-11-22' };
    expect(next(week(), TEN_K, [], [trek])).toBeUndefined();
    // Free days take nothing away, so the tempo run stays the key session.
    const free: LeavePeriod = { id: 'f', kind: 'free_days', startDate: '2026-11-19', endDate: '2026-11-19' };
    expect(next(week(), TEN_K, [], [free])?.name).toBe('Tempoloop');
  });

  it('the key of this week goes before a longer one of next week', () => {
    const two = [at('tpl_long_run', '2026-11-29', 60), at('tpl_long_run', '2026-11-22', 50)];
    expect(next(two, DEFAULT_KEY_FOCUS)).toMatchObject({ date: '2026-11-22', minutes: 50 });
    // This week has only the long run left and next week has the tempo run: this week counts.
    expect(next([at('tpl_long_run', '2026-11-22', 70), at('tpl_tempo_run', '2026-11-26', 50)], TEN_K)?.name).toBe('Lange duurloop');
  });

  it('if the key of this week is done, then that of next week', () => {
    const s = [at('tpl_tempo_run', '2026-11-19', 50, { id: 'deze' }), at('tpl_tempo_run', '2026-11-26', 50, { id: 'volgende' })];
    const log = { id: 'l', plannedSessionId: 'deze', completedDate: '2026-11-19' } as SessionLog;
    expect(next(s, TEN_K, [log])?.sessionId).toBe('volgende');
  });

  it('looks two weeks ahead, not further', () => {
    expect(next([at('tpl_tempo_run', '2026-11-29', 50)], TEN_K)?.date).toBe('2026-11-29');
    expect(next([at('tpl_tempo_run', '2026-11-30', 50)], TEN_K)).toBeUndefined();
  });

  it('a test or race and recovery are never the key session', () => {
    const t = (id: string) => templates.find((x) => x.id === id)!;
    for (const focus of [TEN_K, DEFAULT_KEY_FOCUS, { direction: 'maintain' } as KeyFocus]) {
      expect(keyRank(t('tpl_test_run'), focus)).toBeUndefined();
      expect(keyRank(t('tpl_race'), focus)).toBeUndefined();
      expect(keyRank(t('tpl_herstel'), focus)).toBeUndefined();
    }
  });
});

describe('one meaning', () => {
  const FOCI: KeyFocus[] = [
    DEFAULT_KEY_FOCUS, TEN_K, { goal: 'run_race', variant: 'marathon' }, { goal: 'trek_hut' }, { goal: 'trek_tent' }, { goal: 'day_hike' },
    { goal: 'mountaineering' }, { goal: 'trail' }, { goal: 'bike' }, { goal: 'triathlon' }, { goal: 'stronger' }, { goal: 'fit' },
    { direction: 'maintain' }, { direction: 'improve' }, { direction: 'stronger' }, { direction: 'easy' },
  ];

  it('the catching up and the line on Ascend use the same definition', () => {
    for (const focus of FOCI) {
      for (const t of templates) expect(isKeySession(t, focus)).toBe(isKeyFor(t, focus));
      const pick = next([...week(), at('tpl_bike', '2026-11-20', 90), at('tpl_ruck_walk', '2026-11-18', 60)], focus);
      if (pick) expect(isKeySession(templates.find((t) => t.name === pick.name)!, focus)).toBe(true);
      expect(keyPhrase(focus) === undefined).toBe(pick === undefined);
    }
  });

  it('the sentence names every training that counts as key', () => {
    for (const focus of FOCI) {
      const phrase = keyPhrase(focus) ?? '';
      for (const t of templates) {
        const label = keyLabel(t, focus);
        for (const part of label?.split(' of ') ?? []) expect(phrase, `${t.name} bij ${JSON.stringify(focus)}`).toContain(part);
      }
      // One readable sentence, with "of" at most once.
      expect(phrase.split(' of ').length, JSON.stringify(focus)).toBeLessThanOrEqual(2);
    }
    expect(keyPhrase(TEN_K)).toBe('de tempoloop, de intervallen, de heuvelintervallen of de lange duurloop');
  });

  it('without focus the catching up is what it was: the long endurance run, the mountain trek and hiking day 1', () => {
    const keys = templates.filter((t) => isKeySession(t)).map((t) => t.id).sort();
    expect(keys).toEqual(['tpl_hike_day_one', 'tpl_long_run', 'tpl_mountain_hike']);
  });

  it('an own template without a role counts by name', () => {
    const own = { id: 'eigen', name: 'Lange duurloop zondag', type: 'cardio' } as SessionTemplate;
    expect(isKeyFor(own)).toBe(true);
    expect(keyRank(own, TEN_K)).toBe(2);
  });
});

describe('the focus from your goals', () => {
  const goal = (over: Partial<TrainingGoal>): TrainingGoal =>
    ({ id: 'g', name: 'Doel', requirements: [], createdAt: '', updatedAt: '', status: 'active', targetDate: '2027-03-14', ...over }) as TrainingGoal;

  it('the goal at the top of Ascend decides it, with the distance', () => {
    expect(keyFocusOf([goal({ kind: 'run_race', details: { distanceKm: 10 } })], new Set(), TODAY, {})).toEqual({ goal: 'run_race', variant: '10k' });
    expect(keyFocusOf([goal({ kind: 'trek_hut', details: { days: 14 } })], new Set(['g']), TODAY, {})).toMatchObject({ goal: 'trek_hut' });
  });

  it('without a goal the chosen direction, and without a choice the advice', () => {
    expect(keyFocusOf([], new Set(), TODAY, { direction: 'stronger' })).toEqual({ direction: 'stronger' });
    expect(keyFocusOf([], new Set(), TODAY, {})).toHaveProperty('direction');
  });

  it('only Fit blijven or Sterker worden as goal is a direction', () => {
    expect(keyFocusOf([goal({ kind: 'stronger', targetDate: undefined })], new Set(), TODAY, {})).toEqual({ direction: 'stronger' });
  });

  it('a goal without a kind: as always', () => {
    expect(keyFocusOf([goal({})], new Set(), TODAY, {})).toEqual(DEFAULT_KEY_FOCUS);
  });
});
