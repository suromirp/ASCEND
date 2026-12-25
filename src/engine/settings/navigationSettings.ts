// The settings for the back button and for resuming after a restart. A missing key means the advice.

// 'today': back from another tab goes to Vandaag, and back on Vandaag closes the app, like most Android apps.
// 'previous': back goes to the tab you had before, in the order in which you opened them.
export type TabBackMode = 'today' | 'previous';

export const TAB_BACK_MODES: TabBackMode[] = ['today', 'previous'];
export const DEFAULT_TAB_BACK: TabBackMode = 'today';

// After a restart the app opens the page where you were when that was less than this many minutes ago. 0 always starts
// on Vandaag.
export const RESUME_MINUTE_CHOICES = [0, 60, 120, 240, 480] as const;
export const DEFAULT_RESUME_MINUTES = 120;

export interface NavigationSettings {
  tabBack: TabBackMode;
  resumeMinutes: number;
}

export function resolveNavigation(raw: { tabBack?: unknown; resumeMinutes?: unknown } | undefined): NavigationSettings {
  const tabBack = TAB_BACK_MODES.find((m) => m === raw?.tabBack) ?? DEFAULT_TAB_BACK;
  const minutes = RESUME_MINUTE_CHOICES.find((m) => m === raw?.resumeMinutes) ?? DEFAULT_RESUME_MINUTES;
  return { tabBack, resumeMinutes: minutes };
}

export function resumeLabel(minutes: number): string {
  if (minutes <= 0) return 'Uit';
  if (minutes < 60) return `${minutes} minuten`;
  return `${minutes / 60} uur`;
}
