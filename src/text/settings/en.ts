import type { SettingsText } from './nl';

export const en: SettingsText = {
  notInWeek: 'Not in your week',
  groups: {
    week: 'My week',
    goal: 'My goal',
    body: 'Body and watch',
    app: 'The app',
    guides: 'Guides and knowledge',
    advanced: 'Fine tuning',
    noBackup: 'No backup',
  },
  newWay: {
    title: 'New route when you leave it',
    note: 'If you leave your route while running, the app finds a new one by itself. The advice is on.',
    lead: 'If you leave your route while running, the app finds a new one by itself that joins your route further on. The advice is on.',
    points: [
      { head: 'On', text: 'your place at that moment goes to the route planner, without your name. Your old route stays one tap away for two minutes.' },
      { head: 'Off', text: 'your place stays on your phone. An arrow points to the nearest piece you still have to run.' },
      { head: 'Without a network', text: 'there is no new route and the arrow shows the way.' },
    ],
  },
  runGround: {
    title: 'Surface of your run',
    note: 'After a run with a route ASCEND looks at the map of OpenFreeMap how much was paved and unpaved, so that road runs stand apart from hills and trail. The map only hears which squares are needed, never those of your start and finish. Your route is not kept.',
    lead: 'This keeps road runs apart from hills and trail, so your pace in zone 2 is fair.',
    points: [
      { head: 'On', text: 'after a run with a route you see how much was paved and unpaved. This works once you said yes to the question whether ASCEND may look for routes.' },
      { head: 'What leaves your phone', text: 'the map of OpenFreeMap hears which squares of about 1.5 km are needed, never those of your start and finish. Your route is not kept.' },
      { head: 'Off', text: 'the map is not asked. For a run outside you tell yourself where you ran.' },
    ],
  },
  askGround: {
    title: 'Ask where you ran',
    note: 'If the surface of a run is not known, you get the question whether it was road, mixed or trail. Off: no question, and that run does not count in your pace in zone 2.',
    lead: 'If the surface of a run is not known, one tap tells where you ran.',
    points: [
      { head: 'Where', text: 'with your pace in zone 2 on your standing page and with the run in the logbook. You change your answer there too.' },
      { head: 'Off', text: 'no question. A run like that does not count in your pace in zone 2.' },
    ],
  },
  openingSound: { head: 'When it opens', text: 'in the Android app a soft horn sounds once a day with the logo. When your phone is on silent or do not disturb, or music is playing, you hear nothing.' },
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
