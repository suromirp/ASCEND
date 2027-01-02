// The map after a search for an address: tap where you begin, and keep that spot with a name.

export const nl = {
  screen: 'Kies waar je begint',
  tapElsewhere: 'Tik op de kaart als je ergens anders begint.',
  tapFirst: 'Tik op de kaart waar je begint.',
  nothing: 'Nog geen punt gekozen',
  point: 'Gekozen punt',
  from: (distance: string, address: string) => `${distance} van ${address}`,
  known: (name: string) => `Deze plek heb je al als ${name}.`,
  start: 'Start hier',
  keep: 'Bewaar deze plek',
  keepAs: 'Waaronder bewaar je deze plek?',
  work: 'Werk',
  home: 'Thuis',
  other: 'Andere naam',
  nameHint: 'Geef de plek een naam',
  save: 'Bewaar plek',
  saveAndStart: 'Bewaar en start hier',
  saving: 'De plek wordt bewaard',
  failed: 'De plek kon niet bewaard worden. Probeer het nog eens.',
  pointOut: 'Wijs aan op de kaart',
  clear: 'Wis wat je typte',
  info: 'Waar gaat je adres heen?',
  // The sheet of the settings page, where a place is only kept.
  add: { eyebrow: 'Je plekken', title: 'Nieuwe plek' },
};

export type StartSpotText = typeof nl;
