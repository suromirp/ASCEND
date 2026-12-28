// The run insight also shows in "Run in detail", below the comparison with earlier runs, with the same hook, time
// limit and visible outcome as the log sheet.
import { describe, expect, it } from 'vitest';
import screen from './RunDetailScreen.tsx?raw';
import extras from './RunDetailInsight.tsx?raw';

describe('Run in detail shows the run insight', () => {
  it('the screen puts the card between the comparison and the list, only where the insight can say something', () => {
    expect(screen).toMatch(/readsInsight\(log, detailsOn\) && <RunDetailInsight\b/);
    expect(screen.indexOf('<RunDetailInsight')).toBeGreaterThan(screen.indexOf('<RunCompare'));
    expect(screen.indexOf('<RunDetailInsight')).toBeLessThan(screen.indexOf('<RunPieceList'));
  });
  it('the card reads useRunInsight without a brake and knows reading, failed and done', () => {
    expect(extras).toMatch(/export function RunDetailInsight/);
    expect(extras).toMatch(/useRunInsight\(logId, \{ brake: false \}\)/);
    expect(extras).toMatch(/READING_TEXT/);
    expect(extras).toMatch(/INSIGHT_FAILED_TEXT/);
    expect(extras).toMatch(/insightRows\(/);
    expect(extras).toMatch(/RunInsightSheet/);
  });
});
