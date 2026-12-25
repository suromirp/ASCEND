// A training out of a .fit file that the user picks.

export const nl = {
  row: 'Uit een bestand',
  rowSub: 'Een .fit-bestand van een andere app',
  eyebrow: 'Loggen',
  title: 'Uit een bestand',
  intro: 'Getraind met een andere app? Bewaar de training daar als .fit-bestand en kies het hier. Het bestand blijft op je telefoon.',
  pick: 'Kies bestand',
  pickOther: 'Ander bestand',
  pickLabel: 'Kies een .fit-bestand',
  reading: 'Bestand lezen…',
  saving: 'Opslaan…',
  save: 'Opslaan',
  agree: 'Akkoord',
  otherTraining: 'Andere training',
  align: (name: string) => `Je vulde ${name} die dag zelf in. Met Akkoord krijgt die training deze cijfers. Je eigen cijfers blijven bewaard en kun je terugzetten.`,
  alignSlow: 'Dat duurt langer dan verwacht. Kijk zo in je logboek of de cijfers er staan.',
  alignFailed: 'Bijwerken lukte niet. Er is niets veranderd.',
  already: (name: string) => `Deze training staat al in je logboek, als ${name}. Er komt niets dubbel bij.`,
  perhaps: (name: string) => `Deze training lijkt al in je logboek te staan, als ${name}. Was dit een andere? Tik op Andere training.`,
  equal: (name: string) => `Je vulde ${name} al in met dezelfde cijfers. Er verandert niets.`,
  noPlace: 'Deze sport telt nog niet mee in ASCEND. Log hem met de hand onder Anders.',
  future: 'De datum van dit bestand ligt in de toekomst. Er is niets opgeslagen.',
  training: 'een training',
  source: 'Bestand',
  sourceNoun: 'je bestand',
  // On a log that came from a file.
  detail: {
    row: 'Kilometer na kilometer, uit je bestand',
    again: 'De kilometers van deze training ontbreken. Kies hetzelfde bestand nog een keer bij Losse training, Uit een bestand.',
    test: 'Dit is de hele loop. Voor je beste 5 km kies je hetzelfde bestand nog een keer bij Losse training, Uit een bestand.',
    from: 'Gegevens uit je bestand.',
  },
  problem: {
    other: 'Dit is geen .fit-bestand. Kies in je app voor exporteren als .fit of als origineel bestand.',
    damaged: 'Dit bestand is niet heel aangekomen. Exporteer het opnieuw en probeer het nog eens.',
    noActivity: 'In dit bestand staat geen training, maar bijvoorbeeld een route of een schema.',
    manySports: 'In dit bestand staan meer sporten na elkaar. Dat leest ASCEND nog niet.',
    manyFiles: 'In dit bestand zitten meer trainingen. Kies ze een voor een, elk in een eigen bestand.',
    tooLarge: 'Dit bestand is te groot voor één training.',
    unreadable: 'Dit bestand gaat niet open. Bewaar het eerst op je telefoon en kies het dan opnieuw.',
    slow: 'Het lezen duurde te lang. Er is niets opgeslagen.',
  },
  aligned: {
    title: 'Bijgewerkt uit je bestand',
    why: 'De training die je zelf invulde heeft nu de lengte, afstand, hartslag en hoogtemeters uit je bestand. Wat jij invulde, zoals gevoel, inspanning en pijn, bleef staan. Met Ongedaan maken, of later in je logboek, komen je eigen cijfers terug.',
  },
};

export type ActivityFileText = typeof nl;
