// The sheet Versie in the Android app: looking for a new version by hand.

export const nl = {
  search: 'Zoeken naar update',
  searching: 'Zoeken naar een nieuwe versie',
  fetching: 'Nieuwe versie ophalen',
  percent: (n: number) => `${n}%`,
  use: 'Nu gebruiken',
  switching: 'De app start zo opnieuw',
  download: 'Downloaden',
  latest: 'Je hebt de nieuwste versie.',
  ready: (day: string, time: string) => `De versie van ${day} om ${time} staat klaar.`,
  losesUndo: 'Wat je net hebt gewijzigd, kun je daarna niet meer ongedaan maken.',
  held: 'De nieuwe versie staat klaar. Rond eerst je training af en zoek dan opnieuw.',
  saving: 'De app is nog iets aan het opslaan. Zoek over een minuut opnieuw.',
  rejected: 'De nieuwste versie startte niet goed op deze telefoon. Je houdt deze tot er weer een nieuwe is.',
  needsApp: 'Voor de nieuwe versie moet je de app zelf downloaden. Installeer hem over deze heen, dan blijft alles staan.',
  offline: 'Je hebt geen verbinding. Zoek opnieuw zodra je weer internet hebt.',
  slow: 'Het duurde te lang. Probeer het straks nog eens.',
  failed: 'Bijwerken lukte niet. Probeer het straks nog eens.',
  switchFailed: 'Opnieuw starten lukte niet. Sluit de app helemaal en open hem weer, dan heb je de nieuwe versie.',
};

export type AppUpdateText = typeof nl;
