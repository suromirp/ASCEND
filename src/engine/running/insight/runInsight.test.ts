import { describe, expect, it } from 'vitest';
import { reasonText } from './runInsight';

describe('the reason about heart rate', () => {
  it('holds with an average on screen and no series, and with no heart rate at all', () => {
    const text = reasonText({ code: 'unavailableMetric', metric: 'noHeartRate' }, 'lopen');
    expect(text).toBe('er is te weinig hartslag van onderweg bewaard');
  });
});
