// The screen where you choose a route before you start: the map with a panel you fold in and out.

export const nl = {
  screen: 'Route kiezen op de kaart',
  back: 'Terug',
  grip: {
    strip: 'Paneel groter maken',
    half: 'Paneel helemaal openen',
    open: 'Paneel kleiner maken',
  },
  minutes: 'min',
  km: 'km',
  climb: 'm omhoog',
  fitsLabel: (minutes: number) => `Past bij je training van ${minutes} minuten`,
  profile: 'Hoogteprofiel van deze route',
  other: 'Andere route',
  kind: 'Soort route',
  searching: 'Routes zoeken',
  retry: 'Opnieuw zoeken',
  searchingOther: 'Een andere route zoeken',
  noRoute: 'Hier is geen route te vinden. Kies een andere plek of zoek opnieuw.',
  share: 'Route naar je horloge of als bestand',
  gpx: 'GPX downloaden',
  wishes: 'Wat wil je anders',
  wish: {
    water: 'Langs water',
    wood: 'Meer groen',
    unpaved: 'Meer onverhard',
    longer: 'Langer',
    shorter: 'Korter',
    reverse: 'Andersom',
  },
  fromHome: 'Vanaf huis',
  fromHere: 'Vanaf hier',
  home: 'Thuis',
  places: 'Waar loop je',
  placeLabel: (name: string, travel: string | undefined, advised: boolean) => [name, travel, advised ? 'advies' : undefined].filter(Boolean).join(', '),
  travel: {
    walk: (minutes: number) => `${minutes} minuten lopen`,
    drive: (minutes: number) => `${minutes} minuten rijden`,
  },
  minutesShort: (minutes: number) => `${minutes} min`,
  go: { walk: 'Route erheen', drive: 'Rijd erheen' },
  backToProposal: 'Terug naar het voorstel',
  more: 'Alle opties',
};

export type RouteStartText = typeof nl;
