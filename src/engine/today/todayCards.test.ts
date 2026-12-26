import { describe, expect, it } from 'vitest';
import { ABOVE_MISSION_ADVICE, ABOVE_MISSION_CHOICES, QUIET_TODAY_LINES, TODAY_CARD_RANK, aboveMissionOverflow, arrangeToday, isSafetyCard, placeTodayCards, resolveAboveMission, todayCardKind, type TodayCardId } from './todayCards';

const ALL: TodayCardId[] = ['backup', 'missed', 'advice', 'freshStart', 'ramp', 'morning', 'illnessSign', 'ill'];

describe('arrangeToday', () => {
  it('gives every card a fixed place: safety, morning, build up, today, yesterday, upkeep', () => {
    expect(TODAY_CARD_RANK.map((c) => c.id)).toEqual(['ill', 'illnessSign', 'weatherWarning', 'morning', 'planWaiting', 'ramp', 'advice', 'stagePosition', 'missed', 'sportAsk', 'sportRest', 'freshStart', 'backup', 'backupDue']);
    expect(TODAY_CARD_RANK.map((c) => c.group)).toEqual(['safety', 'safety', 'safety', 'morning', 'recovery', 'recovery', 'today', 'today', 'yesterday', 'yesterday', 'yesterday', 'upkeep', 'upkeep', 'upkeep']);
  });

  it('with the advice leaves one card above the mission, the rest under it in the same order', () => {
    expect(arrangeToday(['backup', 'missed', 'advice', 'freshStart', 'ramp', 'morning'], 1)).toEqual({ above: ['morning'], below: ['ramp', 'advice', 'missed', 'freshStart', 'backup'] });
  });

  it('safety is always on top, also above the maximum, and counts', () => {
    // Reported ill and a sign of illness (not at the same time in practice): both above, nothing else.
    expect(arrangeToday(ALL, 1)).toEqual({ above: ['ill', 'illnessSign'], below: ['morning', 'ramp', 'advice', 'missed', 'freshStart', 'backup'] });
    expect(arrangeToday(['ill', 'morning', 'backup'], 1)).toEqual({ above: ['ill'], below: ['morning', 'backup'] });
    expect(arrangeToday(['ill', 'morning', 'backup'], 2)).toEqual({ above: ['ill', 'morning'], below: ['backup'] });
  });

  it('in the build up days a card that asks for an answer goes before building up again', () => {
    expect(arrangeToday(['ramp', 'illnessSign', 'morning'], 1)).toEqual({ above: ['illnessSign'], below: ['morning', 'ramp'] });
    expect(arrangeToday(['ramp', 'morning'], 1)).toEqual({ above: ['morning'], below: ['ramp'] });
    // Building up again stands above when there is room.
    expect(arrangeToday(['ramp', 'advice', 'backup'], 1)).toEqual({ above: ['ramp'], below: ['advice', 'backup'] });
  });

  it('the order does not depend on the order in which the cards come in', () => {
    expect(arrangeToday([...ALL].reverse(), 1)).toEqual(arrangeToday(ALL, 1));
  });

  it('without illness the morning card is on top', () => {
    expect(arrangeToday(['backup', 'morning', 'missed'], 1)).toEqual({ above: ['morning'], below: ['missed', 'backup'] });
  });

  it('an advice or a question about yesterday never comes above the mission, also when it is alone', () => {
    expect(arrangeToday(['advice'], 1)).toEqual({ above: [], below: ['advice'] });
    expect(arrangeToday(['missed', 'advice'], 'all')).toEqual({ above: [], below: ['advice', 'missed'] });
  });

  it('a proposal about the whole plan stands above the mission, after safety and the morning question', () => {
    expect(arrangeToday(['planWaiting', 'advice', 'backup'], 1)).toEqual({ above: ['planWaiting'], below: ['advice', 'backup'] });
    expect(arrangeToday(['planWaiting', 'morning', 'ill'], 1)).toEqual({ above: ['ill'], below: ['morning', 'planWaiting'] });
    expect(arrangeToday(['planWaiting', 'morning', 'ramp'], 2)).toEqual({ above: ['morning', 'planWaiting'], below: ['ramp'] });
  });

  it('the backup may go on top when nothing goes before it that may go on top', () => {
    expect(arrangeToday(['advice', 'missed', 'backup'], 1)).toEqual({ above: ['backup'], below: ['advice', 'missed'] });
  });

  it('Tijd voor je back-up (the automatic backup) is always under the mission', () => {
    expect(arrangeToday(['backupDue'], 1)).toEqual({ above: [], below: ['backupDue'] });
    expect(arrangeToday(['backupDue', 'missed'], 'all')).toEqual({ above: [], below: ['missed', 'backupDue'] });
  });

  it('two on top when you choose that', () => {
    expect(arrangeToday(['ramp', 'illnessSign', 'morning', 'backup'], 2)).toEqual({ above: ['illnessSign', 'morning'], below: ['ramp', 'backup'] });
  });

  it('all: what may go on top is on top', () => {
    expect(arrangeToday(ALL, 'all')).toEqual({ above: ['ill', 'illnessSign', 'morning', 'ramp', 'freshStart', 'backup'], below: ['advice', 'missed'] });
  });

  it('no cards, nothing to do', () => {
    expect(arrangeToday([], 1)).toEqual({ above: [], below: [] });
  });

  it('a card that reports twice is there once', () => {
    expect(arrangeToday(['morning', 'morning'], 1)).toEqual({ above: ['morning'], below: [] });
  });
});

describe('resolveAboveMission', () => {
  it('reads 1, 2 and all, and otherwise the advice', () => {
    expect(ABOVE_MISSION_ADVICE).toBe(1);
    expect(resolveAboveMission(1)).toBe(1);
    expect(resolveAboveMission(2)).toBe(2);
    expect(resolveAboveMission('all')).toBe('all');
    expect(resolveAboveMission(undefined)).toBe(1);
    expect(resolveAboveMission(3)).toBe(1);
    expect(resolveAboveMission('2')).toBe(1);
    expect(resolveAboveMission(null)).toBe(1);
  });
});

describe('the quiet lines of round 2', () => {
  it('the stage line belongs to today, the question about a sport to yesterday, and neither comes above the mission', () => {
    const ids = TODAY_CARD_RANK.map((c) => c.id);
    expect(ids.indexOf('stagePosition')).toBe(ids.indexOf('advice') + 1);
    expect(ids.indexOf('sportAsk')).toBe(ids.indexOf('missed') + 1);
    expect(QUIET_TODAY_LINES).toEqual(['stagePosition', 'sportAsk', 'sportRest']);
    expect(arrangeToday(['sportAsk', 'stagePosition'], 'all')).toEqual({ above: [], below: ['stagePosition', 'sportAsk'] });
  });

  it('a busy morning: morning card, backup, Nieuw begonnen, Niet gedaan?, the rest day back, padel and the stage', () => {
    const busy: TodayCardId[] = ['backup', 'freshStart', 'missed', 'advice', 'morning', 'sportAsk', 'stagePosition', 'backupDue'];
    expect(arrangeToday(busy, 1)).toEqual({ above: ['morning'], below: ['advice', 'stagePosition', 'missed', 'sportAsk', 'freshStart', 'backup', 'backupDue'] });
  });
});

describe('aboveMissionOverflow', () => {
  const ids = TODAY_CARD_RANK.map((c) => c.id);
  it('what arrangeToday puts on top never exceeds the maximum, for every combination of cards', () => {
    for (let mask = 0; mask < 1 << ids.length; mask++) {
      const present = ids.filter((_, i) => mask & (1 << i));
      for (const limit of ABOVE_MISSION_CHOICES) expect(aboveMissionOverflow(arrangeToday(present, limit).above, limit)).toBe(0);
    }
  });

  it('counts what is too much: ordinary cards above the maximum and cards that may never go on top', () => {
    expect(aboveMissionOverflow(['morning', 'backup'], 1)).toBe(1);
    expect(aboveMissionOverflow(['ill', 'morning'], 1)).toBe(1);
    expect(aboveMissionOverflow(['ill', 'illnessSign'], 1)).toBe(0);
    expect(aboveMissionOverflow(['advice'], 'all')).toBe(1);
    expect(aboveMissionOverflow(['sportAsk', 'morning'], 2)).toBe(1);
    expect(aboveMissionOverflow(['morning', 'ramp', 'backup'], 'all')).toBe(0);
  });

  it('safety is recognisable', () => {
    expect(isSafetyCard('ill')).toBe(true);
    expect(isSafetyCard('illnessSign')).toBe(true);
    expect(isSafetyCard('morning')).toBe(false);
  });
});

describe('placeTodayCards: three kinds (rule 6)', () => {
  const ids = TODAY_CARD_RANK.map((c) => c.id);
  const order = { beslissing: 0, melding: 1, tip: 2 } as const;
  const every = (fn: (present: TodayCardId[], limit: (typeof ABOVE_MISSION_CHOICES)[number]) => void) => {
    for (let mask = 0; mask < 1 << ids.length; mask++) {
      const present = ids.filter((_, i) => mask & (1 << i));
      for (const limit of ABOVE_MISSION_CHOICES) fn(present, limit);
    }
  };

  it('every card has a kind', () => {
    for (const c of TODAY_CARD_RANK) expect(['beslissing', 'melding', 'tip']).toContain(c.kind);
    expect(todayCardKind('backup')).toBe('melding');
    expect(todayCardKind('backupDue')).toBe('melding');
    expect(todayCardKind('advice')).toBe('beslissing');
    expect(todayCardKind('stagePosition')).toBe('tip');
  });

  it('a tip may never go above the mission, and is never there either', () => {
    for (const c of TODAY_CARD_RANK) if (c.kind === 'tip') expect(c.lead).toBe(false);
    every((present, limit) => {
      expect(placeTodayCards(present, limit).above.filter((id) => todayCardKind(id) === 'tip')).toEqual([]);
    });
  });

  it('two at most above the mission; only safety goes beyond that', () => {
    every((present, limit) => {
      const { above } = placeTodayCards(present, limit);
      expect(above.filter((id) => !isSafetyCard(id)).length).toBeLessThanOrEqual(2);
      expect(aboveMissionOverflow(above, limit === 1 ? 1 : 2)).toBe(0);
    });
  });

  it('in every place: safety, then decision, then notice, then tip', () => {
    every((present, limit) => {
      const p = placeTodayCards(present, limit);
      for (const list of [p.above, p.underMission, p.underDay]) {
        const w = list.map((id) => (isSafetyCard(id) ? -1 : order[todayCardKind(id)]));
        expect(w).toEqual([...w].sort((a, b) => a - b));
      }
    });
  });

  it('the backup stays under Je dag, as a notice after the decisions', () => {
    expect(placeTodayCards(['backup', 'freshStart', 'missed', 'stagePosition'], 1)).toEqual({ above: ['freshStart'], underMission: [], underDay: ['missed', 'backup', 'stagePosition'] });
    expect(placeTodayCards(['backup', 'ramp', 'advice'], 1)).toEqual({ above: ['ramp'], underMission: [], underDay: ['advice', 'backup'] });
  });
});
