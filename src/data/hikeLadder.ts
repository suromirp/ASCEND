// Duration and elevation per week of the mountain hike and of the first hiking day. The pack weight is left out on
// purpose: engine/goals/packLadder.ts calculates it from the pack weight of your goal, and never raises it in a week
// in which the elevation goes up. No values are imported: data/defaultProgram.ts and
// engine/planning/programProgression.ts both read this file, and it must not import either of them back.

import type { WeeklyProgressionStep } from '../models/training';

/**
 * The elevation goes up in Bergcapaciteit week 2 and 6 and in Expeditieklaar week 1 and 3, and then the pack stays
 * the same. In the other weeks the pack may go up.
 */
export const MOUNTAIN_HIKE_LADDER: WeeklyProgressionStep[] = [
  { phaseId: 'phase_3', weekInPhase: 1, targetMinutes: 120, elevationGainM: 400, note: 'Wennen' },
  { phaseId: 'phase_3', weekInPhase: 2, targetMinutes: 150, elevationGainM: 500, note: 'Meer hoogtemeters' },
  { phaseId: 'phase_3', weekInPhase: 3, targetMinutes: 165, elevationGainM: 500, note: 'Rugzak zwaarder' },
  { phaseId: 'phase_3', weekInPhase: 4, targetMinutes: 105, elevationGainM: 300, note: 'Rustweek' },
  { phaseId: 'phase_3', weekInPhase: 5, targetMinutes: 180, elevationGainM: 500, note: 'Rugzak zwaarder' },
  { phaseId: 'phase_3', weekInPhase: 6, targetMinutes: 195, elevationGainM: 650, note: 'Meer hoogtemeters' },
  { phaseId: 'phase_3', weekInPhase: 7, targetMinutes: 225, elevationGainM: 650, note: 'Zwaarste week, rugzak zwaarder' },
  { phaseId: 'phase_3', weekInPhase: 8, targetMinutes: 150, elevationGainM: 400, note: 'Rustweek' },
  { phaseId: 'phase_4', weekInPhase: 1, targetMinutes: 240, elevationGainM: 800, note: 'Tweede dag op rij, meer hoogtemeters' },
  { phaseId: 'phase_4', weekInPhase: 2, targetMinutes: 270, elevationGainM: 800, note: 'Rugzak naar tochtgewicht en erboven' },
  { phaseId: 'phase_4', weekInPhase: 3, targetMinutes: 300, elevationGainM: 1000, note: 'Zwaarste weekend' },
  { phaseId: 'phase_4', weekInPhase: 4, targetMinutes: 180, elevationGainM: 500, note: 'Rustweek' },
  { phaseId: 'phase_taper', weekInPhase: 1, targetMinutes: 150, elevationGainM: 500, note: 'Minder volume, zelfde tempo' },
  { phaseId: 'phase_taper', weekInPhase: 2, targetMinutes: 90, elevationGainM: 200, note: 'Kort en fris, weinig dalen' },
];

/**
 * The Saturday of Expeditieklaar: the same pack as on Sunday with less elevation. It goes up in the same weeks as
 * that of the mountain hike, so the other weeks stay free for the pack here too.
 */
export const HIKE_DAY_ONE_LADDER: WeeklyProgressionStep[] = [
  { phaseId: 'phase_4', weekInPhase: 1, targetMinutes: 150, elevationGainM: 500, note: 'Wennen aan twee dagen' },
  { phaseId: 'phase_4', weekInPhase: 2, targetMinutes: 180, elevationGainM: 500, note: 'Iets langer' },
  { phaseId: 'phase_4', weekInPhase: 3, targetMinutes: 180, elevationGainM: 600, note: 'Zwaarste weekend' },
  { phaseId: 'phase_4', weekInPhase: 4, targetMinutes: 90, elevationGainM: 250, note: 'Rustweek' },
];
