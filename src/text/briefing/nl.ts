// The Briefing: the map with the training as a panel over it.

export const nl = {
  back: 'Terug',
  why: 'Waarom deze training',
  more: 'Meer keuzes',
  panel: 'Je training',
  grip: 'Laat meer van je training zien',
  gripDown: 'Laat meer van de kaart zien',
  stopRules: 'Wanneer stoppen?',
  toQuestion: 'Naar de vraag over deze training',
  weather: (facts: string) => `Weer en kleding: ${facts}`,
  darkFrom: (time: string) => `donker ${time}`,
  darkUntil: (time: string) => `licht ${time}`,
  homeWeather: 'weer van thuis',
  indoors: 'Wat je instelt',
  speed: 'km per uur',
  minutes: 'minuten',
  perKm: 'per km',
  // The talk test in two or three words, beside the zone bar.
  talk: { 1: 'praten gaat vanzelf', 2: 'praten kan', 3: 'korte zinnen', 4: 'praten lukt nauwelijks', 5: 'praten lukt niet' } as Record<1 | 2 | 3 | 4 | 5, string>,
  range: (from: string, to: string) => `${from} tot ${to}`,
  changeRoute: 'Route wijzigen',
  openMap: 'Open de kaart en kies je route',
  weatherPage: 'Weer en kleding',
  steps: 'De stappen',
  stepsLabel: 'De stappen van deze training',
  tiles: 'Leg klaar',
  drink: 'Drinken',
  eat: 'Eten',
  warmup: 'Opwarmen',
  andStretch: 'en rekken',
  stretch: 'Rekken',
  about: 'Meer hierover',
  climb: {
    title: 'Hoogtemeters',
    question: (here: string, asked: string) => `Hier haal je ongeveer ${here} m omhoog en je training vraagt ${asked} m. Wil je deze training op ${here} m zetten?`,
    other: 'Zoek een plek met meer klim',
    accept: 'Akkoord',
    later: 'Niet nu',
    undo: 'Terugzetten',
  },
  shortTest: {
    title: 'Wil je elke week een korte test?',
    line: (pace: string) => `Je begint je eerste rustige loop van de week met 4 minuten op ${pace} per km. Je zones veranderen er nooit door.`,
  },
  hills: {
    title: 'Zoeken naar een helling in de buurt?',
    line: 'Je plek gaat dan afgerond op een kilometer naar kaartdiensten buiten ASCEND, zonder naam of adres.',
    accept: 'Ja, zoek',
    decline: 'Liever niet',
  },
  flat: { title: 'Geen heuvel in de buurt?', hillToo: 'Wil je niet naar de heuvel?', line: (minutes: string) => `Je kunt deze ${minutes} ook vlak lopen.` },
  longer: 'Langer voor de rit',
  start: {
    title: 'Waar begint je route?',
    walkTitle: 'Waar begint je wandeling?',
    from: (place: string) => `Je route begint bij ${place}`,
    fromHere: 'Je route begint waar je nu bent',
    here: 'waar je nu bent',
    home: 'je bewaarde punt',
    approx: 'afgerond op 1 km',
    line: 'Je plek gaat naar kaartdiensten buiten ASCEND, zonder naam of adres.',
    details: 'Wat gaat waarheen',
  },
  // What leads on the card of an easy run: your heart rate, or the pace you really ran at it.
  aim: {
    around: (pace: string) => `rond ${pace}`,
    measured: (runs: number) => `Zo snel liep je op de weg bij deze hartslag, in je laatste ${runs} lopen.`,
    estimate: (pace: string) => `Dat is ongeveer ${pace} per km, geschat uit een tijd die je eerder liep. Je hartslag gaat voor.`,
    fromTest: 'Dit tempo is geschat uit een tijd die je eerder liep.',
    // In the sheet with all zones: only zone 2 is measured, the others still come from the test.
    source: (runs: number) => `Je tempo in zone 2 komt uit je laatste ${runs} lopen op de weg.`,
  },
  // Your own way, without a route of ASCEND.
  without: {
    title: (today: boolean): string => (today ? 'Hoe loop je vandaag?' : 'Hoe loop je deze training?'),
    name: 'Zonder route',
    line: 'je loopt je eigen rondje',
    search: 'Zoek een route',
    searchHill: 'Zoek een helling',
    notKept: 'Je keuze geldt nu, maar bewaren lukte niet.',
  },
  exercises: (n: number) => `${n} ${n === 1 ? 'oefening' : 'oefeningen'}`,
  sentSince: (day: string) => `Staat erop sinds ${day}`,
  // The fixed words, also for Vandaag, Week and the sheets of the Briefing.
  words: {
    title: 'Briefing',
    // The line under the row "Briefing" in Week when there is nothing else to say, and the name of the heart card for a
    // screen reader.
    run: 'Wat je loopt',
    doing: 'Wat je doet',
    watch: 'Horloge',
    weather: 'Weer',
    fuel: 'Mee',
    stretch: 'Voor en na',
    spots: 'Plekken',
    spotsLine: 'Waar kun je dit doen?',
    // The sheet behind the row "Mee".
    fuelSheet: 'Eten en drinken',
    // The sheet behind the row "Voor en na".
    warmup: 'Opwarmen',
    cooldown: 'Rekken',
    watchSent: 'Staat erop',
    watchStale: 'Wijziging nog niet erop',
    watchPending: 'Nog niet erop',
    watchLater: 'Gaat later erop',
    watchFailed: 'Versturen lukte niet',
    watchManual: 'Workout zelf instellen',
    watchFields: 'Datavelden',
    noWeather: 'Nog geen weer',
    // Used when the amount to drink is unknown for lack of weather.
    drink: 'drinken',
    // In the row "Horloge": who ticks the training off.
    watchTicks: 'Afvinken gaat vanzelf',
    // On Vandaag under the button "Briefing": why there is no "Gedaan". Without "horloge" or "loop": it can be a hike,
    // recorded by a phone.
    missionTicks: 'Wordt na afloop vanzelf afgevinkt.',
    manual: 'Zelf invullen',
    testRun: 'Een testloop vul je zelf in.',
    race: 'Een wedstrijd vul je zelf in.',
    done: 'Deze training is al gedaan.',
    result: 'Je uitslag.',
    // The row in the sheet of a finished training that opens the Briefing with the result.
    resultRow: 'Je uitslag',
    doneButton: 'Gedaan',
    stop: 'Stop of schakel terug als',
  },
  bail: (distance: string) => `Wil je eerder stoppen, dan ben je bij het rondje op de kaart hemelsbreed ${distance} van je start.`,
  better: 'Er wordt nog een betere route gezocht.',
  search: { title: 'Nog geen route gezocht' },
};

export type BriefingScreenText = typeof nl;
