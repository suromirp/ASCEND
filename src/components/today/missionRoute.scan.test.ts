// "Route voorstellen" on Vandaag opens the route start screen, not the sheet with a search of its own.
import { describe, expect, it } from 'vitest';
import card from './TodayMissionCard.tsx?raw';
import screen from './MissionRoute.tsx?raw';
import line from '../route/RouteProposalLine.tsx?raw';

describe('Route voorstellen on Vandaag', () => {
  it('opens the route start screen', () => {
    expect(card).toContain('onOpen={(way) => setRoute(way ? { way } : {})}');
    expect(card).toContain('<MissionRoute template={template}');
    expect(screen).toContain('<RouteStartScreen template={template}');
    expect(line).toContain('onClick={onOpen ? () => onOpen(way) : () => setOpen(true)}');
  });
});
