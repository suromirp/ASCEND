import type { SettingsText } from './nl';

export const en: SettingsText = {
  groups: {
    week: 'My week',
    goal: 'My goal',
    body: 'Body and watch',
    app: 'The app',
    guides: 'Guides and knowledge',
    advanced: 'Fine tuning',
    noBackup: 'No backup',
  },
  runGround: {
    title: 'Surface of your run',
    note: 'After a run with a route ASCEND looks at the map of OpenFreeMap how much was paved and unpaved, so that road runs stand apart from hills and trail. The map only hears which squares are needed, never those of your start and finish. Your route is not kept.',
  },
  aboveMissionPlan: { head: 'Above when there is room', text: 'a proposal about your whole plan that waits for your Akkoord, as one row.' },
  darkAfterSunset: 'Dark after sunset',
  darkFrom: (from) => `Dark ${from}`,
  languageIncomplete: 'Not complete yet: part of the app is still in Dutch',
  shown: {
    title: 'Shows and asks',
    line: 'Cards, questions and proposals',
    allOn: 'All on',
    off: (n) => `${n} off`,
    offTitle: 'Switched off',
    places: {
      today: 'Today',
      week: 'The week',
      training: 'At your training',
      after: 'After your training',
      forge: 'In Forge',
      ascend: 'Ascend and Your standing',
    },
  },
};
