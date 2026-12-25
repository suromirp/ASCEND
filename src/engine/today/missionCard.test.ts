import { describe, expect, it } from 'vitest';
import { missionCardView, missionChipsShown } from './missionCard';
import { TODAY_CARD_RANK, capAboveMission, placeTodayCards, type TodayCardId } from './todayCards';
import type { tomorrowEntry } from './yourDay';
import { standingTomorrow, tomorrowEntryOf, tomorrowText, trainingRowsForYourDay } from './yourDay';
import { canTickOffAsPlanned } from './asPlanned';
import { missionFacts } from './missionFacts';
import { buildSessionBrief } from './sessionBrief';
import { briefingEntry, missionButton } from './briefing/briefing';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { MissionChip } from './missionFacts';
import type { PlannedSession } from '../../models/training';

// Trainings from the demo programme.
const { program, templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const viewFor = (id: string, { watchTicks = false, quickComplete = false } = {}) => {
  const template = tpl(id);
  const briefingReach = !quickComplete && briefingEntry(template);
  return missionCardView({ briefingReach, briefingButton: !quickComplete && watchTicks && briefingReach, quickComplete, inAppStrength: template.type === 'strength' });
};

describe('missionCardView: a training that is already running', () => {
  it('shows Training starten only without a running training', () => {
    const base = { briefingReach: false, briefingButton: false, quickComplete: false, inAppStrength: true };
    expect(missionCardView(base).startShown).toBe(true);
    expect(missionCardView({ ...base, trainingRunning: true }).startShown).toBe(false);
  });
});

describe('missionCardView: what the card shows', () => {
  it('a run: everything known beforehand is in the Briefing; weather and watch only as a warning', () => {
    const v = viewFor('tpl_easy_run');
    expect(v).toMatchObject({ nameOpensBriefing: true, zone: false, pace: false, otherFacts: false, weather: 'warning', watch: 'failed', beforehand: false, button: 'done' });
  });
  it('with a watch that checks off: the button is Briefing; without: Gedaan', () => {
    expect(viewFor('tpl_long_run', { watchTicks: true }).button).toBe('briefing');
    expect(viewFor('tpl_long_run').button).toBe('done');
  });
  it('a trek and a backpack hike: the Briefing, like every training on foot', () => {
    for (const id of ['tpl_mountain_hike', 'tpl_ruck_walk', 'tpl_hike_day_one']) expect(viewFor(id).nameOpensBriefing).toBe(true);
  });
  it('a test run: the Briefing; the button stays Gedaan, also with a watch (missionButton)', () => {
    expect(viewFor('tpl_test_run').nameOpensBriefing).toBe(true);
    expect(viewFor('tpl_test_run').button).toBe('done');
  });
  it('strength in ASCEND: Training starten, no Briefing, what the card had stays', () => {
    expect(viewFor('tpl_upper_a')).toMatchObject({ nameOpensBriefing: false, zone: true, pace: true, weather: 'full', watch: 'full', beforehand: true, button: 'start' });
  });
  it('strength in MacroFactor: the short form, no Briefing', () => {
    expect(viewFor('tpl_upper_a', { quickComplete: true })).toMatchObject({ nameOpensBriefing: false, button: 'elsewhere' });
  });
  it('a training without a Briefing (cycling) keeps its zone and its weather', () => {
    expect(viewFor('tpl_bike')).toMatchObject({ nameOpensBriefing: false, zone: true, weather: 'full', beforehand: true, button: 'done' });
  });
  it('already done: missionButton gives Gedaan, never Briefing', () => {
    const session = { id: 'ps1', templateId: 'tpl_long_run', scheduledDate: '2026-11-12', status: 'planned' } as PlannedSession;
    const logs = [{ id: 'l1', plannedSessionId: 'ps1', templateId: 'tpl_long_run', completedDate: '2026-11-12' }] as never;
    expect(missionButton({ template: tpl('tpl_long_run'), session, logs, watchLink: undefined, watchSource: undefined })).toBe('done');
  });
});

describe('missionChipsShown: the duration always stays', () => {
  const chips: MissionChip[] = [
    { text: '4 × 4 min', kind: 'duur' },
    { text: 'Zone 4', kind: 'zone' },
    { text: '5:10 tot 5:30 /km', kind: 'tempo' },
    { text: 'Praten kan', kind: 'overig' },
  ];
  // The pace lives in the Briefing.
  it('with the Briefing only the duration: the pace is in the Briefing', () => {
    expect(missionChipsShown(chips, viewFor('tpl_intervals')).map((c) => c.kind)).toEqual(['duur']);
  });
  it('without a Briefing everything', () => {
    expect(missionChipsShown(chips, viewFor('tpl_bike'))).toHaveLength(4);
  });
});

describe('placeTodayCards: rule 6 around the mission', () => {
  it('Alles reads as two: never more than two ordinary cards above the mission', () => {
    expect(capAboveMission('all')).toBe(2);
    expect(capAboveMission(1)).toBe(1);
    expect(capAboveMission(2)).toBe(2);
    // A decision ("Nieuw begonnen") goes before a notice (building up again).
    expect(placeTodayCards(['ramp', 'freshStart', 'backup', 'morning'], 'all').above).toEqual(['freshStart', 'ramp']);
  });
  it('the morning question sits directly under the mission, never above it', () => {
    for (const limit of [1, 2, 'all'] as const) {
      const p = placeTodayCards(['morning'], limit);
      expect(p.above).toEqual([]);
      expect(p.underMission).toEqual(['morning']);
    }
  });
  it('the backup, an advice and Niet gedaan? sit under Je dag, in the fixed order', () => {
    const p = placeTodayCards(['backupDue', 'backup', 'missed', 'advice'], 2);
    expect(p.above).toEqual([]);
    expect(p.underDay).toEqual(['advice', 'missed', 'backup', 'backupDue']);
  });
  it('safety is always on top, also above the limit, and counts', () => {
    const p = placeTodayCards(['ill', 'weatherWarning', 'freshStart', 'morning'], 1);
    expect(p.above).toEqual(['ill', 'weatherWarning']);
    expect(p.underMission).toEqual(['morning']);
    expect(p.underDay).toEqual(['freshStart']);
  });
  it('every present card comes back exactly once, with every combination and every limit', () => {
    const ids = TODAY_CARD_RANK.map((c) => c.id);
    for (let mask = 0; mask < 1 << ids.length; mask++) {
      const present: TodayCardId[] = ids.filter((_, i) => mask & (1 << i));
      for (const limit of [1, 2, 'all'] as const) {
        const p = placeTodayCards(present, limit);
        const out = [...p.above, ...p.underMission, ...p.underDay];
        expect(out.length).toBe(present.length);
        expect(new Set(out)).toEqual(new Set(present));
        expect(p.above.filter((id) => !TODAY_CARD_RANK.find((c) => c.id === id)!.always).length).toBeLessThanOrEqual(capAboveMission(limit));
      }
    }
  });
  it('a card that has no place on top waits under Je dag', () => {
    expect(placeTodayCards(['ramp', 'freshStart'], 1)).toEqual({ above: ['ramp'], underMission: [], underDay: ['freshStart'] });
  });
});

describe('two trainings on one day', () => {
  it('the first is the mission; the second is a row in Je dag, the mission is not repeated there', () => {
    const sessions = [{ id: 'a' }, { id: 'b' }];
    expect(trainingRowsForYourDay(sessions, 'a', () => 'planned').map((s) => s.id)).toEqual(['b']);
  });
  it('when the first is done, it shows as done in Je dag', () => {
    const sessions = [{ id: 'a' }, { id: 'b' }];
    expect(trainingRowsForYourDay(sessions, 'b', (s) => (s.id === 'a' ? 'completed' : 'planned')).map((s) => s.id)).toEqual(['a']);
  });
});

describe('Morgen not twice on Vandaag', () => {
  const tomorrow = { kind: 'training' } as ReturnType<typeof tomorrowEntry>;
  it('next to the card of a training is the line Morgen in Stand en morgen', () => {
    expect(standingTomorrow(tomorrow, true)).toBe(tomorrow);
  });
  it('on a rest day, a quiet day or after Vandaag zit erop the card names tomorrow already: no second line', () => {
    expect(standingTomorrow(tomorrow, false)).toBeUndefined();
  });
});

describe('the blocks of a training on foot stay on the card', () => {
  it.each([['tpl_intervals', /\d+ × 4 min hard/], ['tpl_tempo_run', /\d+ × \d+ min op drempel/]])('%s shows its blocks', (id, blocks) => {
    const shown = missionChipsShown(missionFacts(id, buildSessionBrief(tpl(id), '2026-10-13', program), undefined).chips, viewFor(id));
    expect(shown.map((c) => c.text).join(' | ')).toMatch(blocks);
  });
});

describe('a planned walk', () => {
  const walk = tpl('tpl_walk');
  const session = { id: 'w', templateId: walk.id } as PlannedSession;

  it('tomorrow is a walk, not a rest day', () => {
    expect(tomorrowText(tomorrowEntryOf({ date: '2026-10-14', strip: [], stripRest: false, walk: { session, template: walk, done: false } }, program))).toBe('Wandeling');
  });

  it('can be ticked off whatever the rest day setting', () => {
    expect(canTickOffAsPlanned(walk, false, 'rest')).toBe(true);
  });
});
