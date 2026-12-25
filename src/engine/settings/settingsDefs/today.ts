// The settings of this group, joined from today/. The order here is the order on screen.

import type { SettingDef } from './types';
import { TODAY_CARDS_CHOICES, TODAY_CARDS } from './today/todayCardDefs';
import { TODAY_MISSION_CHOICES, TODAY_MISSION } from './today/todayMissionDefs';
import { TODAY_NOTICE_CHOICES, TODAY_NOTICE } from './today/todayNoticeDefs';
import { TODAY_WEATHER } from './today/todayWeatherDefs';
import { TODAY_ROUTE_CHOICES, TODAY_ROUTE } from './today/todayRouteDefs';
import { TODAY_DRIVE_CHOICES, TODAY_DRIVE } from './today/todayDriveDefs';
import { TODAY_OUTDOOR_CHOICES, TODAY_OUTDOOR } from './today/todayOutdoorDefs';
import { TODAY_INSIGHT } from './today/todayInsightDefs';
import { TODAY_ROUTINE_CHOICES, TODAY_ROUTINE } from './today/todayRoutineDefs';

export const TODAY_CHOICES = {
  ...TODAY_CARDS_CHOICES,
  ...TODAY_MISSION_CHOICES,
  ...TODAY_NOTICE_CHOICES,
  ...TODAY_ROUTE_CHOICES,
  ...TODAY_DRIVE_CHOICES,
  ...TODAY_OUTDOOR_CHOICES,
  ...TODAY_ROUTINE_CHOICES,
} as const;

export const TODAY: SettingDef[] = [
  ...TODAY_CARDS,
  ...TODAY_MISSION,
  ...TODAY_NOTICE,
  ...TODAY_WEATHER,
  ...TODAY_ROUTE,
  ...TODAY_DRIVE,
  ...TODAY_OUTDOOR,
  ...TODAY_INSIGHT,
  ...TODAY_ROUTINE,
];
