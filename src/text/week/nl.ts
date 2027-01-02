// Vandaag and Week: what a failed tap says, and a planned walk.

export const nl = {
  sportKeptYours: (n: number) => `In ${n} ${n === 1 ? 'week' : 'weken'} staat er een training meer, omdat je die zelf vastzette.`,
  settingNotes: 'Goed om te weten',
  allDone: (n: number) => (n === 1 ? 'Je week is rond: je training is gedaan.' : `Je week is rond: alle ${n} trainingen gedaan.`),
  failed: 'Dat lukte niet.',
  year: { title: 'Jaaroverzicht', toGoal: 'Alle weken tot je doel', all: 'Al je weken op een rij' },
  notSwapped: 'Dat lukte niet, er is niets geruild.',
  lookAtWeek: 'Kijk in je week wat er nu staat.',
  changedMeanwhile: 'Je week is intussen veranderd. Kijk wat er nu staat.',
  tryAgain: 'Er ging iets mis bij het opslaan. Probeer het zo nog eens.',
  answerNotSaved: 'Je antwoord is niet bewaard. Probeer het zo nog eens.',
  stayed: 'Beide trainingen staan nog op hun eigen dag.',
  walk: (minutes: number) => `Wandelen op je eigen tempo, ${minutes} min.`,
  alsoWalk: (days: string) => `Daarnaast wandel je op ${days}.`,
  tomorrow: (what: string) => `Morgen: ${what}`,
  walkName: 'Wandeling',
  openDay: (name: string, weekday: string, done: boolean) => `Open ${name} van ${weekday}${done ? ', gedaan' : ''}`,
  openWeek: (weekday: string) => `${weekday}, open je week`,
  gone: 'Sessie niet gevonden.',
  planStored: 'Je wijziging is opgeslagen. Het bijwerken daarna lukte niet; open ASCEND opnieuw als je hem niet ziet staan.',
  // In a proposal: trainings that get another length.
  lengths: {
    movedOrLength: (n: number) => (n === 1 ? '1 training verschuift of krijgt een andere lengte' : `${n} trainingen verschuiven of krijgen een andere lengte`),
    otherLoad: (n: number) => (n === 1 ? '1 training krijgt andere hoogtemeters of een andere rugzak' : `${n} trainingen krijgen andere hoogtemeters of een andere rugzak`),
    otherLength: (n: number) => (n === 1 ? '1 training krijgt een andere lengte' : `${n} trainingen krijgen een andere lengte`),
    one: (name: string, day: string, was: number, now: number) => `${name} op ${day}: ${was} naar ${now} minuten`,
    many: (name: string, first: string, longer: number, shorter: number, most: number) => {
      const trainings = (count: number) => (count === 1 ? '1 training' : `${count} trainingen`);
      const what = longer && shorter ? `${trainings(longer)} langer en ${shorter} korter` : longer ? `${trainings(longer)} langer` : `${trainings(shorter)} korter`;
      return `${name} vanaf ${first}: ${what}, hooguit ${most} minuten verschil`;
    },
  },
  // In a proposal: what changes after the days it lists.
  later: {
    title: 'In de weken daarna',
    becomes: (name: string) => `wordt ${name}`,
    goes: 'vervalt',
    comes: 'komt erbij',
    length: (minutes: number) => `wordt ${minutes} minuten`,
    usualLength: 'krijgt de gewone lengte',
    wasLength: (minutes: number) => `${minutes} min, wordt `,
    fromTo: (from: string, to: string) => `${from} naar ${to}`,
    span: (count: number, first: string, last: string) => `${count} keer, van ${first} tot en met ${last}`,
    moved: (count: number) => (count === 1 ? '1 training krijgt een andere dag.' : `${count} trainingen krijgen een andere dag.`),
    marked: (count: number) => (count === 1 ? '1 training hoort nu wel of niet meer bij je vakantie of tocht.' : `${count} trainingen horen nu wel of niet meer bij je vakantie of tocht.`),
  },
  // The question about what the weekly prescription would change.
  planner: {
    title: 'Weekplanning voor de komende weken',
    addTitle: 'Trainingen erbij',
    training: 'Sessie',
    addedOnce: (name: string, day: string) => `1 keer ${name} erbij, op ${day}.`,
    added: (name: string, count: number, first: string, last: string) => `${count} keer ${name} erbij, van ${first} tot en met ${last}.`,
    brief: (count: number, first: string, last: string) => (count === 1 ? `1 training op ${first}, na jouw Akkoord.` : `${count} trainingen van ${first} tot en met ${last}, na jouw Akkoord.`),
    others: (count: number) => (count === 1 ? 'En 1 andere wijziging.' : `En ${count} andere wijzigingen.`),
    changes: (count: number) => (count === 1 ? '1 wijziging in de komende weken.' : `${count} wijzigingen in de komende weken.`),
    declineReach: 'Met Liever niet blijft dit eruit, tot je een doel verandert.',
    why: 'Op basis van je doelen, je trainingen en je herstel van nu bepaalt de weekplanning per week wat erin hoort.',
  },
  // A day you switched off, where you may still put a training yourself.
  closedDay: 'Geen trainingsdag',
  addedNotice: (count: number) => (count === 1 ? '1 training erbij' : `${count} trainingen erbij`),
  // The same training once more in a week, because you moved one to it from another week.
  longApart: {
    reason: 'genoeg dagen tussen je lange trainingen',
    headline: 'Twee lange trainingen staan dicht op elkaar.',
    fact: (first: string, from: string, last: string, to: string, days: number) => `${first === last ? `${first} staat op ${from} en op ${to}` : `${first} staat op ${from} en ${last} op ${to}`}, ${days === 1 ? 'de dag erna' : `${days} dagen later`}. Liefst is dat minstens vier dagen later.`,
    title: 'Meer dagen tussen je lange trainingen',
    why: 'Verspreid over je weken houd je na elke lange training tijd om te herstellen. Hoeveel dagen het beste zijn, is niet onderzocht, dus vier dagen is een keuze van ASCEND.',
    note: 'weinig rust ertussen',
  },
  twice: {
    ask: (name: string, day: string) => `${name} staat die week al op ${day}. Deze komt er dan bovenop.`,
    askDone: (name: string, day: string) => `${name} deed je die week al op ${day}. Deze komt er dan bovenop.`,
    suggestionDone: (day: string) => `Die week al gedaan op ${day}`,
    suggestion: (day: string) => `Die week al op ${day}`,
    headline: (name: string) => `Er staat een extra ${name} in deze week.`,
    fact: (days: string) => `Hij staat op ${days}.`,
    factOneDay: (day: string) => `Hij staat twee keer op ${day}.`,
    factDone: (done: string, days: string) => `Je deed hem al op ${done} en hij staat nog op ${days}.`,
    title: (name: string) => `De extra ${name} weghalen`,
    close: 'Daartussen zit weinig tijd om te herstellen.',
    effect: (name: string, day: string, kept?: string) => (kept === day ? `Je doet ${name} dan één keer op ${day}.` : `Laat ${name} op ${day} gaan. ${kept ? `Die van ${kept} blijft staan.` : 'Je deed hem deze week al.'}`),
    why: 'Je haalde deze training uit een eerdere week. Zonder de extra houd je meer tijd over om te herstellen.',
    note: (day: string) => `ook al op ${day}`,
    noteDone: (day: string) => `al gedaan op ${day}`,
  },
  // A missed training that goes to another day. `week` is the week it goes to, from `in`.
  moved: {
    group: { now: 'Deze week', next: 'Volgende week', of: (monday: string) => `Week van ${monday}` },
    in: { now: 'deze week', next: 'volgende week', of: (monday: string) => `in de week van ${monday}` },
    title: (name: string) => `${name} verplaatst`,
    // `name` only when the notice is about more than one training: the title names a single one.
    line: (from: string, to: string, week?: string, name?: string) => `${name ? `${name}: van` : 'Van'} ${from} naar ${to}${week ? `, ${week}` : ''}.`,
    otherWeek: (day: string, week: string) => `${day} valt ${week}.`,
    confirm: (day: string) => `Verplaats naar ${day}`,
    staysBehind: (exercises: string, one: boolean) => `${exercises} ${one ? 'gaat' : 'gaan'} niet mee naar een andere week.`,
    open: (name: string, from: string, to: string) => `${name} van ${from} staat nu op ${to}. Open die week.`,
  },
  // The question before you put a training on such a day yourself.
  empty: { rest: 'Rust', free: 'Vrije dag', ill: 'Ziek', recover: 'je herstelt van je training', nothing: 'niets gepland', illLine: 'eerst beter worden' },
  // The card of today without a training.
  emptyToday: {
    underway: 'De tocht is je training. Tot het eind staat er niets anders gepland.',
    goalPast: 'Je hoofddoel ligt achter je',
    holiday: { title: 'Vakantie', body: 'Vrij vandaag. Er staat niets op de planning.' },
    takenOff: { title: 'Vandaag geen training', ill: 'Je bent ziek gemeld. Rust uit. Wat je mist, hoef je niet in te halen.', body: 'Je training van vandaag is van de planning gehaald. Rust is ook training.' },
    nothing: 'Vandaag staat er niets gepland.',
  },
  trainAnyway: {
    notNow: 'Niet nu',
    today: 'Vandaag',
    title: 'Toch trainen',
    intro: 'Dit past vandaag. Zo ziet je week er daarna uit.',
    none: 'De trainingen van de komende dagen passen vandaag niet goed. Je kunt wel iets anders doen.',
    from: (minutes: number, day: string) => `${minutes} min, staat op ${day}`,
    best: 'Past het best.',
    empties: (day: string) => `${day} wordt dan leeg.`,
    stays: (day: string, names: string) => `Op ${day} houd je ${names}.`,
    and: ' en ',
    place: 'Zet op vandaag',
    other: 'Iets anders gedaan',
  },
  illRow: 'ziek',
  shorterThen: (then: number, now: number) => `Duurt dan ${then} min in plaats van ${now}`,
  keptAsk: { off: 'Je hebt dan vakantie.', trek: 'Je bent dan op tocht.', light: 'Rond je tocht houd je je benen liever fris.' },
  // A run gets another kind because the week around it changed.
  otherKind: {
    period: (training: string, day: string, now: string) => `${training} op ${day} wordt ${now}: je week ziet er anders uit door je periode.`,
    restDay: (training: string, now: string) => `${training} wordt ${now} in de week met je nieuwe rustdag.`,
  },
  // `room` only when nothing hard for the legs stands beside it.
  oneLegDay: (name: string, room: boolean) => `Eén zware beendag: ${name}.${room ? ' Je benen hebben ruimte.' : ''}`,
  // A flat version close to a heavy leg day.
  flatNearLegs: {
    headline: (first: string, second: string) => `${second} komt kort na ${first}.`,
    fact: (first: string, second: string) => `${first === second ? `Ze staan allebei op ${first}` : `Ze staan op ${first} en ${second}`}. Met meer ruimte ertussen begin je frisser aan de tweede.`,
    title: 'Meer ruimte ertussen',
    why: 'Met meer ruimte ertussen begin je frisser aan de tweede training.',
    before: (days: number, name: string) => `${days} ${days === 1 ? 'dag' : 'dagen'} voor ${name}`,
    after: (days: number, name: string) => `${days} ${days === 1 ? 'dag' : 'dagen'} na ${name}`,
  },
};

export type WeekText = typeof nl;
