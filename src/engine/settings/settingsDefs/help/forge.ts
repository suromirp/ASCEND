// The explanations of the Forge group, joined from forge/.

import type { SettingsHelp } from '../../../../data/settingsHelp';
import { FORGE_CORE_HELP } from './forge/forgeCoreHelp';
import { FORGE_VIEW_HELP } from './forge/forgeViewHelp';
import { FORGE_SESSION_HELP } from './forge/forgeSessionHelp';
import { FORGE_GYM_HELP } from './forge/forgeGymHelp';
import { FORGE_DURATION_HELP } from './forge/forgeDurationHelp';
import { FORGE_MODEL_HELP } from './forge/forgeModelHelp';
import { FORGE_BLOCK_HELP } from './forge/forgeBlockHelp';
import { FORGE_LOG_HELP } from './forge/forgeLogHelp';
import { FORGE_AIM_HELP } from './forge/forgeAimHelp';

export const FORGE_HELP: Record<string, SettingsHelp> = {
  ...FORGE_CORE_HELP,
  ...FORGE_VIEW_HELP,
  ...FORGE_SESSION_HELP,
  ...FORGE_GYM_HELP,
  ...FORGE_DURATION_HELP,
  ...FORGE_MODEL_HELP,
  ...FORGE_BLOCK_HELP,
  ...FORGE_LOG_HELP,
  ...FORGE_AIM_HELP,
};
