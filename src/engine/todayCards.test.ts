import { describe, expect, it } from 'vitest';
import { ABOVE_MISSION_ADVICE, ABOVE_MISSION_CHOICES, QUIET_TODAY_LINES, TODAY_CARD_RANK, aboveMissionOverflow, arrangeToday, isSafetyCard, placeTodayCards, resolveAboveMission, todayCardKind, type TodayCardId } from './todayCards';

const ALL: TodayCardId[] = ['backup', 'missed', 'advice', 'freshStart', 'ramp', 'morning', 'illnessSign', 'ill'];

describe('arrangeToday', () => {
  it('geeft elke kaart een vaste plek: veiligheid, ochtend, opbouwen, vandaag, gisteren, onderhoud', () => {
    expect(TODAY_CARD_RANK.map((c) => c.id)).toEqual(['ill', 'illnessSign', 'weatherWarning', 'morning', 'ramp', 'advice', 'stagePosition', 'missed', 'sportAsk', 'sportRest', 'freshStart', 'backup', 'backupDue']);
    expect(TODAY_CARD_RANK.map((c) => c.group)).toEqual(['safety', 'safety', 'safety', 'morning', 'recovery', 'today', 'today', 'yesterday', 'yesterday', 'yesterday', 'upkeep', 'upkeep', 'upkeep']);
  });

  it('laat met het advies één kaart boven de missie, de rest eronder in dezelfde volgorde', () => {
    expect(arrangeToday(['backup', 'missed', 'advice', 'freshStart', 'ramp', 'morning'], 1)).toEqual({ above: ['morning'], below: ['ramp', 'advice', 'missed', 'freshStart', 'backup'] });
  });

  it('veiligheid staat altijd boven, ook boven het maximum, en telt mee', () => {
    // Ziek gemeld en een ziektesignaal (in de praktijk niet tegelijk): allebei boven, verder niets.
    expect(arrangeToday(ALL, 1)).toEqual({ above: ['ill', 'illnessSign'], below: ['morning', 'ramp', 'advice', 'missed', 'freshStart', 'backup'] });
    expect(arrangeToday(['ill', 'morning', 'backup'], 1)).toEqual({ above: ['ill'], below: ['morning', 'backup'] });
    expect(arrangeToday(['ill', 'morning', 'backup'], 2)).toEqual({ above: ['ill', 'morning'], below: ['backup'] });
  });

  it('in de opbouwdagen gaat een kaart die een antwoord vraagt voor weer opbouwen', () => {
    expect(arrangeToday(['ramp', 'illnessSign', 'morning'], 1)).toEqual({ above: ['illnessSign'], below: ['morning', 'ramp'] });
    expect(arrangeToday(['ramp', 'morning'], 1)).toEqual({ above: ['morning'], below: ['ramp'] });
    // Weer opbouwen komt boven als er plek is.
    expect(arrangeToday(['ramp', 'advice', 'backup'], 1)).toEqual({ above: ['ramp'], below: ['advice', 'backup'] });
  });

  it('de volgorde hangt niet af van de volgorde waarin de kaarten binnenkomen', () => {
    expect(arrangeToday([...ALL].reverse(), 1)).toEqual(arrangeToday(ALL, 1));
  });

  it('zonder ziekte staat de ochtendkaart boven', () => {
    expect(arrangeToday(['backup', 'morning', 'missed'], 1)).toEqual({ above: ['morning'], below: ['missed', 'backup'] });
  });

  it('een advies of een vraag over gisteren komt nooit boven de missie, ook als hij alleen is', () => {
    expect(arrangeToday(['advice'], 1)).toEqual({ above: [], below: ['advice'] });
    expect(arrangeToday(['missed', 'advice'], 'all')).toEqual({ above: [], below: ['advice', 'missed'] });
  });

  it('de back-up mag boven als er niets voor gaat dat boven mag', () => {
    expect(arrangeToday(['advice', 'missed', 'backup'], 1)).toEqual({ above: ['backup'], below: ['advice', 'missed'] });
  });

  it('Tijd voor je back-up (de automatische back-up) staat altijd onder de missie', () => {
    expect(arrangeToday(['backupDue'], 1)).toEqual({ above: [], below: ['backupDue'] });
    expect(arrangeToday(['backupDue', 'missed'], 'all')).toEqual({ above: [], below: ['missed', 'backupDue'] });
  });

  it('twee boven als je dat kiest', () => {
    expect(arrangeToday(['ramp', 'illnessSign', 'morning', 'backup'], 2)).toEqual({ above: ['illnessSign', 'morning'], below: ['ramp', 'backup'] });
  });

  it('alles: wat boven mag, staat boven', () => {
    expect(arrangeToday(ALL, 'all')).toEqual({ above: ['ill', 'illnessSign', 'morning', 'ramp', 'freshStart', 'backup'], below: ['advice', 'missed'] });
  });

  it('geen kaarten, niets te doen', () => {
    expect(arrangeToday([], 1)).toEqual({ above: [], below: [] });
  });

  it('een kaart die twee keer meldt staat er één keer', () => {
    expect(arrangeToday(['morning', 'morning'], 1)).toEqual({ above: ['morning'], below: [] });
  });
});

describe('resolveAboveMission', () => {
  it('leest 1, 2 en alles, en anders het advies', () => {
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

describe('de rustige regels van ronde 2', () => {
  it('de etappe-regel hoort bij vandaag, de vraag over een sport bij gisteren, en geen van beide komt boven de missie', () => {
    const ids = TODAY_CARD_RANK.map((c) => c.id);
    expect(ids.indexOf('stagePosition')).toBe(ids.indexOf('advice') + 1);
    expect(ids.indexOf('sportAsk')).toBe(ids.indexOf('missed') + 1);
    expect(QUIET_TODAY_LINES).toEqual(['stagePosition', 'sportAsk', 'sportRest']);
    expect(arrangeToday(['sportAsk', 'stagePosition'], 'all')).toEqual({ above: [], below: ['stagePosition', 'sportAsk'] });
  });

  it('een drukke ochtend: ochtendkaart, back-up, Nieuw begonnen, Niet gedaan?, de rustdag terug, padel en de etappe', () => {
    const busy: TodayCardId[] = ['backup', 'freshStart', 'missed', 'advice', 'morning', 'sportAsk', 'stagePosition', 'backupDue'];
    expect(arrangeToday(busy, 1)).toEqual({ above: ['morning'], below: ['advice', 'stagePosition', 'missed', 'sportAsk', 'freshStart', 'backup', 'backupDue'] });
  });
});

describe('aboveMissionOverflow', () => {
  const ids = TODAY_CARD_RANK.map((c) => c.id);
  it('wat arrangeToday boven zet, gaat nooit over het maximum, voor elke combinatie van kaarten', () => {
    for (let mask = 0; mask < 1 << ids.length; mask++) {
      const present = ids.filter((_, i) => mask & (1 << i));
      for (const limit of ABOVE_MISSION_CHOICES) expect(aboveMissionOverflow(arrangeToday(present, limit).above, limit)).toBe(0);
    }
  });

  it('telt wat te veel is: gewone kaarten boven het maximum en kaarten die nooit boven mogen', () => {
    expect(aboveMissionOverflow(['morning', 'backup'], 1)).toBe(1);
    expect(aboveMissionOverflow(['ill', 'morning'], 1)).toBe(1);
    expect(aboveMissionOverflow(['ill', 'illnessSign'], 1)).toBe(0);
    expect(aboveMissionOverflow(['advice'], 'all')).toBe(1);
    expect(aboveMissionOverflow(['sportAsk', 'morning'], 2)).toBe(1);
    expect(aboveMissionOverflow(['morning', 'ramp', 'backup'], 'all')).toBe(0);
  });

  it('veiligheid is herkenbaar', () => {
    expect(isSafetyCard('ill')).toBe(true);
    expect(isSafetyCard('illnessSign')).toBe(true);
    expect(isSafetyCard('morning')).toBe(false);
  });
});

describe('placeTodayCards: drie soorten (regel 6)', () => {
  const ids = TODAY_CARD_RANK.map((c) => c.id);
  const order = { beslissing: 0, melding: 1, tip: 2 } as const;
  const every = (fn: (present: TodayCardId[], limit: (typeof ABOVE_MISSION_CHOICES)[number]) => void) => {
    for (let mask = 0; mask < 1 << ids.length; mask++) {
      const present = ids.filter((_, i) => mask & (1 << i));
      for (const limit of ABOVE_MISSION_CHOICES) fn(present, limit);
    }
  };

  it('elke kaart heeft een soort', () => {
    for (const c of TODAY_CARD_RANK) expect(['beslissing', 'melding', 'tip']).toContain(c.kind);
    expect(todayCardKind('backup')).toBe('melding');
    expect(todayCardKind('backupDue')).toBe('melding');
    expect(todayCardKind('advice')).toBe('beslissing');
    expect(todayCardKind('stagePosition')).toBe('tip');
  });

  it('een tip mag nooit boven de missie, en staat er ook nooit', () => {
    for (const c of TODAY_CARD_RANK) if (c.kind === 'tip') expect(c.lead).toBe(false);
    every((present, limit) => {
      expect(placeTodayCards(present, limit).above.filter((id) => todayCardKind(id) === 'tip')).toEqual([]);
    });
  });

  it('hoogstens twee boven de missie; alleen veiligheid gaat erboven uit', () => {
    every((present, limit) => {
      const { above } = placeTodayCards(present, limit);
      expect(above.filter((id) => !isSafetyCard(id)).length).toBeLessThanOrEqual(2);
      expect(aboveMissionOverflow(above, limit === 1 ? 1 : 2)).toBe(0);
    });
  });

  it('op elke plek: veiligheid, dan beslissing, dan melding, dan tip', () => {
    every((present, limit) => {
      const p = placeTodayCards(present, limit);
      for (const list of [p.above, p.underMission, p.underDay]) {
        const w = list.map((id) => (isSafetyCard(id) ? -1 : order[todayCardKind(id)]));
        expect(w).toEqual([...w].sort((a, b) => a - b));
      }
    });
  });

  it('de back-up blijft onder Je dag, als melding na de beslissingen', () => {
    expect(placeTodayCards(['backup', 'freshStart', 'missed', 'stagePosition'], 1)).toEqual({ above: ['freshStart'], underMission: [], underDay: ['missed', 'backup', 'stagePosition'] });
    expect(placeTodayCards(['backup', 'ramp', 'advice'], 1)).toEqual({ above: ['ramp'], underMission: [], underDay: ['advice', 'backup'] });
  });
});
