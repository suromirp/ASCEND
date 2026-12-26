import type { AppUpdateText } from './nl';

export const en: AppUpdateText = {
  search: 'Look for an update',
  searching: 'Looking for a new version',
  fetching: 'Fetching the new version',
  percent: (n) => `${n}%`,
  use: 'Use it now',
  switching: 'The app is about to restart',
  download: 'Download',
  latest: 'You have the newest version.',
  ready: (built) => `The version of ${built} is ready.`,
  losesUndo: 'After that you can no longer undo what you just changed.',
  held: 'The new version is ready. Finish your training first, then look again.',
  saving: 'The app is still saving something. Look again in a minute.',
  rejected: 'The newest version did not start well on this phone. You keep this one until there is another.',
  needsApp: 'For the new version you have to download the app yourself. Install it over this one and everything stays.',
  offline: 'You have no connection. Look again once you are back online.',
  slow: 'Your connection is too slow. Try again in a while.',
  failed: 'Looking did not work. Try again in a while.',
  switchFailed: 'Restarting did not work. Close the app completely and open it again, then you have the new version.',
};
