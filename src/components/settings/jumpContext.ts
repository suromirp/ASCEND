import { createContext } from 'react';
import type { SettingsPageId } from '../../data/settingsLayout';

// The row the page jumps to. A row under "Fijn afstellen" has a page of its own; the group page then sends you there.
export const SettingsJumpContext = createContext<{ target?: string }>({});

// The rows of this group with a setting that differs from the advice
// (engine/settings/settingsAvailability.ts#adjustedRows). They get the small label "aangepast".
export const SettingsAdjustedContext = createContext<ReadonlySet<string>>(new Set());

// Which page of the group this is. A section with `advanced` shows one row to "Fijn afstellen" on the group page, and only
// its advanced rows on that page.
export const SettingsAdvancedContext = createContext<{ page?: SettingsPageId; onAdvanced: boolean }>({ onAdvanced: false });
