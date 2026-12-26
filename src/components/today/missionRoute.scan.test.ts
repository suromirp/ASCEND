// "Route voorstellen" on Vandaag opens the route start screen of the Briefing, not a search of its own.
import { describe, expect, it } from 'vitest';
import card from './TodayMissionCard.tsx?raw';
import briefing from './briefing/TrainingBriefing.tsx?raw';
import line from '../route/RouteProposalLine.tsx?raw';

describe('Route voorstellen on Vandaag', () => {
  it('opens the Briefing with the route screen on top', () => {
    expect(card).toContain('{ onOpen: () => { setOnRoute(true); setShowBriefing(true); } }');
    expect(card).toContain('onRoute={onRoute}');
    expect(briefing).toContain("requestAnimationFrame(() => { setAgain(true); setSheet('route'); })");
    expect(line).toContain('onClick={onOpen ?? (() => setOpen(true))}');
  });
});
