// I-333: het loopinzicht (Beter en Let op, met Waarom) staat ook in Run in detail, onder de kaart Hoe de loop liep.
// Het scherm leest dezelfde hook als het logblad (useRunInsight), met de tijdsgrens en de zichtbare uitkomst van de kaart.
import { describe, expect, it } from 'vitest';
import screen from './RunDetailScreen.tsx?raw';
import extras from './RunDetailExtras.tsx?raw';

describe('Run in detail toont het loopinzicht', () => {
  it('het scherm zet de kaart onder Hoe de loop liep, alleen waar het inzicht iets kan zeggen', () => {
    expect(screen).toMatch(/<RunDetailInsight\b/);
    expect(screen.indexOf('<RunDetailInsight')).toBeGreaterThan(screen.indexOf('Hoe de loop liep'));
    expect(screen.indexOf('<RunDetailInsight')).toBeLessThan(screen.indexOf('Zo was je test opgebouwd'));
  });
  it('de kaart leest useRunInsight zonder rem en kent lezen, mislukt en klaar', () => {
    expect(extras).toMatch(/export function RunDetailInsight/);
    expect(extras).toMatch(/useRunInsight\(logId, \{ brake: false \}\)/);
    expect(extras).toMatch(/READING_TEXT/);
    expect(extras).toMatch(/INSIGHT_FAILED_TEXT/);
    expect(extras).toMatch(/insightRows\(/);
    expect(extras).toMatch(/RunInsightSheet/);
  });
});
