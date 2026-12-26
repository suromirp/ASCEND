// The card "De avond ervoor" on Vandaag: bare labels beside its pictures.

export const nl = {
  lampSentence: (until: boolean, time: string) => `Donker ${until ? 'tot' : 'vanaf'} ${time}, neem een lampje mee.`,
  lampAllDay: 'Donker de hele dag, neem een lampje mee.',
  coverSkin: 'bedek je huid',
  tooMuch: 'veel voor één dag',
  hoursLater: (hours: number) => `${hours} uur later`,
  later: 'later',
  feels: (c: string) => `voelt als ${c}`,
  wind: (kmh: number) => `${kmh} km/u`,
  darkUntil: (time: string) => `donker tot ${time}`,
  darkFrom: (time: string) => `donker vanaf ${time}`,
  darkAllDay: 'de hele dag donker',
  litres: (n: string) => `${n} liter`,
  drink: 'drinken mee',
  homeWeather: (name: string) => `Weer in ${name} laadde niet, dit is thuis`,
  routeSaved: (km: string, climb?: string) => `Je gekozen route van ${km} km${climb ? ` met ${climb} hoogtemeters` : ''} staat in de Briefing.`,
  routeShape: (km: string) => `Je gekozen route, ${km} km`,
  routeOpen: (km: string) => `Route van ${km} km, nog te kiezen`,
  climb: (m: string) => `${m} m omhoog`,
  watch: {
    sent: 'Staat op je horloge',
    stale: 'wijziging nog niet op je horloge',
    pending: 'nog niet op je horloge',
    failed: 'versturen mislukt',
  },
  both: (names: string, minutes: number) => `${names}, samen ${minutes} min`,
};

export type EveningText = typeof nl;
