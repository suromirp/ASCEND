// The settings of this group, joined from forge/. The order here is the order on screen.

import type { SettingDef } from './types';
import { FORGE_CORE_CHOICES, FORGE_CORE } from './forge/forgeCoreDefs';
import { FORGE_VIEW_CHOICES, FORGE_VIEW } from './forge/forgeViewDefs';
import { FORGE_SESSION_CHOICES, FORGE_SESSION } from './forge/forgeSessionDefs';
import { FORGE_GYM_CHOICES, FORGE_GYM } from './forge/forgeGymDefs';
import { FORGE_DURATION_CHOICES, FORGE_DURATION } from './forge/forgeDurationDefs';
import { FORGE_MODEL_CHOICES, FORGE_MODEL } from './forge/forgeModelDefs';
import { FORGE_BLOCK_CHOICES, FORGE_BLOCK } from './forge/forgeBlockDefs';
import { FORGE_LOG_CHOICES, FORGE_LOG } from './forge/forgeLogDefs';
import { FORGE_AIM_CHOICES, FORGE_AIM } from './forge/forgeAimDefs';

export const FORGE_CHOICES = {
  ...FORGE_CORE_CHOICES,
  ...FORGE_VIEW_CHOICES,
  ...FORGE_SESSION_CHOICES,
  ...FORGE_GYM_CHOICES,
  ...FORGE_DURATION_CHOICES,
  ...FORGE_MODEL_CHOICES,
  ...FORGE_BLOCK_CHOICES,
  ...FORGE_LOG_CHOICES,
  ...FORGE_AIM_CHOICES,
} as const;

export const FORGE: SettingDef[] = [
  ...FORGE_CORE,
  ...FORGE_VIEW,
  ...FORGE_SESSION,
  ...FORGE_GYM,
  ...FORGE_DURATION,
  ...FORGE_MODEL,
  ...FORGE_BLOCK,
  ...FORGE_LOG,
  ...FORGE_AIM,
];
