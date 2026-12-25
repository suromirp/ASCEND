import { describe, expect, it } from 'vitest';
import line from './RouteProposalLine.tsx?raw';
import missionCard from '../today/TodayMissionCard.tsx?raw';
import guideSheet from '../today/TrainingGuideSheet.tsx?raw';
import logger from '../forge/exercises/ExerciseLogger.tsx?raw';
// The state and draft of the form live in a shared hook.
import logForm from '../history/logForm/useLogForm.ts?raw';
import evening from '../today/useEveningBefore.ts?raw';
import today from '../../pages/Today.tsx?raw';
import todaySheets from '../../pages/TodaySheets.tsx?raw';
import walkSheet from './WalkPlanSheet.tsx?raw';
import logOrPlan from '../history/LogOrPlan.tsx?raw';
import ascend from '../../pages/Ascend.tsx?raw';

// A route only outdoors and on foot, everywhere: with the treadmill chosen there is none on
// Today, behind the info button, on the training screen or in the evening before. All go through
// RouteProposalLine or EveningInput and so through routeShownFor.
describe('the route follows the choice Waar train je? everywhere', () => {
  it('RouteProposalLine reads the saved choice and uses the rule of the engine, never only the training', () => {
    expect(line).toContain('useTrainingPlaces()');
    expect(line).toContain('routeShownFor(');
    expect(line).not.toMatch(/wantsRoute\(/);
    // No route until the choices are read.
    expect(line).toContain('if (!places) return null;');
  });
  // A route of a training on Today only goes through RouteProposalLine. A route without a
  // training has two entries to the same sheet (WalkPlanSheet), which knows no training and
  // searches with useRouteSearch and `walk`. Today and Ascend draw no RoutePanel of their own.
  it('a route with a training only via RouteProposalLine, without training only via Wandeling plannen', () => {
    expect(missionCard).toContain('<RouteProposalLine');
    expect(missionCard).not.toMatch(/wantsRoute(At)?\(/);
    expect(missionCard).not.toContain('<RoutePanel');
    for (const page of [today, todaySheets, ascend, logOrPlan]) {
      expect(page).not.toContain('<RoutePanel');
      expect(page).not.toMatch(/useRouteSearch\(/);
    }
    expect(today).toContain('<LogOrPlan');
    expect(logOrPlan).toContain('<WalkPlanSheet');
    expect(ascend).toContain('<WalkPlanSheet');
  });
  it('Wandeling plannen searches with the existing direction and plans or logs nothing', () => {
    expect(walkSheet).toMatch(/useRouteSearch\(\{ walk,/);
    expect(walkSheet).toContain('<RoutePanelView');
    expect(walkSheet).not.toMatch(/findRoutes|proposeRoutes/);
    expect(walkSheet).not.toMatch(/plannedSession|PlannedSession|logSession|applyProposal|addSession/i);
    // The distance comes from the setting and is not saved silently.
    expect(walkSheet).not.toMatch(/updateSettings\(\{ walkPlanKm/);
  });
  // The sheet behind the info button ("Waarom deze training") shows no route; it is on the
  // training screen and in the Briefing.
  it('the sheet behind the i shows no route', () => {
    expect(guideSheet).not.toContain('<RouteProposalLine');
    expect(guideSheet).not.toMatch(/wantsRoute(At)?\(/);
    expect(guideSheet).not.toContain('<RoutePanel');
  });
  it('the training screen passes its own choice along', () => {
    expect(logger).toMatch(/<RouteProposalLine[^>]*place=\{/);
  });
  it('the draft keeps the choice only if you tapped it yourself', () => {
    expect(logForm).toContain('modalityKey: placeTouched.current ? modalityKey : undefined');
  });
  it('De avond ervoor gets the saved choices', () => {
    expect(evening).toContain('trainingPlaces');
    expect(evening).toContain('useTrainingPlaces()');
  });
});
