import type { EveningText } from './nl';

export const en: EveningText = {
  lampSentence: (until: boolean, time: string) => `Dark ${until ? 'until' : 'from'} ${time}, take a light with you.`,
  lampAllDay: 'Dark all day, take a light with you.',
  coverSkin: 'cover your skin',
  tooMuch: 'a lot for one day',
  hoursLater: (hours) => `${hours} hours later`,
  later: 'later on',
  feels: (c) => `feels like ${c}`,
  wind: (kmh) => `${kmh} km/h`,
  darkUntil: (time) => `dark until ${time}`,
  darkFrom: (time) => `dark from ${time}`,
  darkAllDay: 'dark all day',
  litres: (n) => `${n} litres`,
  drink: 'bring a drink',
  homeWeather: (name) => `The weather in ${name} did not load, this is home`,
  routeSaved: (km, climb) => `The route you chose, ${km} km${climb ? ` with ${climb} m of climbing` : ''}, is in the Briefing.`,
  routeShape: (km) => `The route you chose, ${km} km`,
  routeOpen: (km) => `A route of ${km} km, still to choose`,
  climb: (m) => `${m} m up`,
  watch: {
    sent: 'On your watch',
    stale: 'change not on your watch yet',
    pending: 'not on your watch yet',
    failed: 'sending failed',
  },
  both: (names, minutes) => `${names}, ${minutes} min together`,
};
