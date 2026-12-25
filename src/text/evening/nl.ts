// The card "De avond ervoor" on Vandaag: bare labels beside its pictures.

export const nl = {
  tomorrow: 'Morgen',
  lampSentence: (until: boolean, time: string) => `Donker ${until ? 'tot' : 'vanaf'} ${time}, neem een lampje mee.`,
  lampAllDay: 'Donker de hele dag, neem een lampje mee.',
  gap: (first: string, hours: number) => `Begin hier liefst ${hours} uur na ${first} aan.`,
  after: (first: string) => `Doe deze training na ${first}. Hoeveel tijd ertussen zit, maakt niet uit.`,
  tooMuch: 'Twee zware trainingen op één dag is te veel. Verplaats deze liever naar een andere dag.',
  otherwise: 'Lukt dat niet,',
  coverSkin: 'bedek je huid',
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
  toTraining: 'Naar deze training',
  both: (names: string, minutes: number) => `${names}, samen ${minutes} min`,
};

export type EveningText = typeof nl;
