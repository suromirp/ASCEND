// The settings of this group, joined from planning/. The order here is the order on screen.

import type { SettingDef } from './types';
import { PLANNING_DAYS_CHOICES, PLANNING_DAYS } from './planning/planningDaysDefs';
import { PLANNING_SPORTS_CHOICES, PLANNING_SPORTS } from './planning/planningSportDefs';
import { PLANNING_GROWTH_CHOICES, PLANNING_GROWTH } from './planning/planningGrowthDefs';
import { PLANNING_TESTS_CHOICES, PLANNING_TESTS } from './planning/planningTestDefs';
import { PLANNING_WEEK_CHOICES, PLANNING_WEEK } from './planning/planningWeekDefs';
import { PLANNING_LEAVE_CHOICES, PLANNING_LEAVE } from './planning/planningLeaveDefs';
import { PLANNING_MISSED_CHOICES, PLANNING_MISSED } from './planning/planningMissedDefs';
import { PLANNING_MOVES_CHOICES, PLANNING_MOVES } from './planning/planningMoveDefs';

export const PLANNING_CHOICES = {
  ...PLANNING_DAYS_CHOICES,
  ...PLANNING_SPORTS_CHOICES,
  ...PLANNING_GROWTH_CHOICES,
  ...PLANNING_TESTS_CHOICES,
  ...PLANNING_WEEK_CHOICES,
  ...PLANNING_LEAVE_CHOICES,
  ...PLANNING_MISSED_CHOICES,
  ...PLANNING_MOVES_CHOICES,
} as const;

export const PLANNING: SettingDef[] = [
  ...PLANNING_DAYS,
  ...PLANNING_SPORTS,
  ...PLANNING_GROWTH,
  ...PLANNING_TESTS,
  ...PLANNING_WEEK,
  ...PLANNING_LEAVE,
  ...PLANNING_MISSED,
  ...PLANNING_MOVES,
];
