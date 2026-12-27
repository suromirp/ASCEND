import { describe, expect, it } from 'vitest';
import { reasonText } from './runInsight';

describe('the reason about heart rate', () => {
  it('holds with an average on screen and no series, and with no heart rate at all', () => {
    const text = reasonText({ code: 'unavailableMetric', metric: 'noHeartRate' }, 'runs');
    expect(text).toBe('er is te weinig hartslag van onderweg bewaard');
  });
});

describe('a reason with a count is about the earlier runs, never about today', () => {
  it('names how many of them, and the piece that was looked for', () => {
    expect(reasonText({ code: 'unavailableMetric', metric: 'noSteadyBlock', flat: { minutes: 45, after: 10 }, count: 3 }, 'runs')).toBe('bij drie van je eerdere lopen was er na de eerste 10 minuten geen vlak stuk van 45 minuten in gelijk tempo');
    expect(reasonText({ code: 'unavailableMetric', metric: 'noSteadyBlock', flat: { minutes: 15, after: 10, within: 40 } }, 'runs')).toBe('er was tussen minuut 10 en 40 geen vlak stuk van 15 minuten in gelijk tempo');
    expect(reasonText({ code: 'tooFew', count: 1 }, 'hikes')).toBe('er is pas één vergelijkbare tocht en er zijn er drie nodig');
  });

  it('for every reason that can be either', () => {
    const either = [
      ...(['treadmill', 'noDetail', 'otherKind'] as const).map((code) => ({ code })),
      ...(['legDay', 'descent', 'pain', 'index'] as const).map((cause) => ({ code: 'legsTired' as const, cause })),
      ...(['noSteadyBlock', 'noHeartRate', 'hilly', 'outsideZone', 'noStretch', 'altitudeDisagrees', 'noDynamics', 'paceChanged', 'tooShort'] as const).map((metric) => ({ code: 'unavailableMetric' as const, metric })),
    ];
    for (const reason of either) {
      expect(reasonText({ ...reason, count: 2 }, 'runs')).toMatch(/^bij twee van je eerdere lopen /);
      expect(reasonText(reason, 'runs')).not.toContain('eerdere');
    }
  });

  it('has a true sentence for what only the earlier runs can be', () => {
    expect(reasonText({ code: 'outdoor', count: 3 }, 'runs')).toBe('bij drie van je eerdere lopen liep je buiten');
    expect(reasonText({ code: 'unavailableMetric', metric: 'otherHeartRate', count: 2 }, 'runs')).toBe('bij twee van je eerdere lopen was je hartslag duidelijk hoger of lager');
    expect(reasonText({ code: 'temperature', count: 2 }, 'runs')).toBe('het weer verschilde te veel');
  });
});
