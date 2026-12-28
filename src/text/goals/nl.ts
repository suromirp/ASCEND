// What a kind of goal cannot promise, shown where the goal is chosen and on its page.


// Keyed by the id of the goal kind.
const caution: Partial<Record<string, string>> = {
  trek_tent: 'Ga je alleen? Zonder bereik is een satellietcommunicator je vangnet. Reken je water per dag uit met je eigen zweetverlies.',
  mountaineering: 'ASCEND meet je benen en uithouding, niet je ervaring op hoogte of gletsjer. Volg een cursus van een bergsportvereniging of ga met een gediplomeerde berggids. Medische vraag? Overleg met een arts. Hoogteadvies geeft ASCEND niet.',
  trail: 'Voor trail is het bewijs dun. Zie meters en streefwaarden als startwaarden.',
  bike: 'Voor amateurs op de fiets is er bijna geen onderzoek. Zie meters en streefwaarden als startwaarden. Afdalen op de fiets telt niet als beenbelasting.',
  triathlon: 'Voor triathlon is er nauwelijks onderzoek, de meeste getallen komen uit coachplannen. Zwemmen telt nog niet mee in ASCEND.',
  stronger: 'Hoe snel je sterker wordt, is niet vastgesteld. Er wordt nooit omgerekend van de ene oefening naar de andere.',
};

const span = (weeks: number) => (weeks <= 1 ? 'Een week' : `${weeks} weken`);

export const nl = {
  zero: 'Een 0 kan hier niet. Vul een hoger getal in.',
  // Under the ring of a goal: what the percentage is made of. The pack only counts for a trek.
  readyAverage: (n: number, trek: boolean) =>
    n === 1
      ? 'Hier telt alleen het onderdeel hieronder. Het stopt bij 100%.'
      : `Dit is het gemiddelde van de ${n} onderdelen hieronder. Elk onderdeel stopt bij 100%${trek ? ', dus een zware rugzak redt een korte dag niet' : ''}.`,
  cautionTitle: 'Let op',
  caution,
  // The day of a goal comes sooner than somebody can prepare for it. It informs; the choice stays.
  tooSoon: {
    races: { '5k': '5 km', '10k': '10 km', half: 'halve marathon', marathon: 'hele marathon', other: 'wedstrijd' } as Record<string, string>,
    race: (weeks: number, needed: number, day: string, name: string, shorter?: string) =>
      `${span(weeks)} is te kort om rustig op te bouwen naar een ${name}: reken op ongeveer ${needed} weken. Beter is een dag vanaf ${day}${shorter ? `, of nu eerst een ${shorter}` : ''}. Houd je deze dag, loop dan rustig en wandel stukken.`,
    // In the start, before it asks what you run now.
    raceOpen: (weeks: number, name: string) =>
      `${span(weeks)} is te kort om rustig op te bouwen naar een ${name}. Verderop vul je in wat je nu loopt, en dan zie je in je plan wat er wel past.`,
    trek: (weeks: number, needed: number, day: string) =>
      `${span(weeks)} is te kort om te wennen aan lange dagen met een rugzak: reken op ongeveer ${needed} weken. Beter is een vertrek vanaf ${day}. Houd je deze datum, kies dan kortere dagen en een lichtere rugzak.`,
    // The start does not ask the number of days.
    trekShort: 'Voor een tocht van hoogstens drie dagen heb je minder weken nodig.',
    day: (weeks: number, needed: number, day: string) =>
      `${span(weeks)} is te kort om te wennen aan een lange dag in de bergen: reken op ongeveer ${needed} weken. Beter is een dag vanaf ${day}. Houd je deze datum, kies dan een kortere tocht met minder klimmen.`,
  },
  // A kind of goal without a build-up of its own in the plan.
  noBuildUpNames: { trail: 'een trailrun', bike: 'een fietsdoel', triathlon: 'een triathlon' } as Record<string, string>,
  noBuildUp: (name: string, ownDay: boolean) =>
    `ASCEND maakt nog geen opbouw naar ${name}.${ownDay ? '' : ' Je gewone trainingen lopen door, ook in de dagen ervoor en op de dag zelf.'}`,
  // A trek besides the main goal, such as one next to a race.
  trek: {
    phases: (name: string) => `Je weken tellen terug vanaf ${name}. Vlak voor vertrek worden ze lichter.`,
    days: (name: string) => `Tijdens ${name} staat er geen training in je planning.`,
    bigStep: (was: string, now: string) => `Je langste training gaat van ${was} naar ${now}, een bergtocht in rustig tempo. Is dat te veel ineens, loop die dag dan korter.`,
    weekend: (day: string, first: number, second: number) => `Het weekend van ${day}: eerst ${first} en dan ${second} minuten wandelen.`,
    weekendWas: (first: number, second: number) => `In dat weekend staat nu ${first} en ${second} minuten.`,
    longHike: (day: string, minutes: number) => `Je lange tocht van ${day}: ${minutes} minuten.`,
    longHikeWas: (minutes: number) => `Voor die tocht staat nu ${minutes} minuten.`,
    hikesGrow: 'Daarna worden je lange tochten stap voor stap langer.',
    // What a day of the trek asks of the hikes in the plan.
    route: {
      day: (name: string, time: string, up: string, down: string, oneDay: boolean) => `${oneDay ? name : `Een dag van ${name}`} is ongeveer ${time} lopen${up ? `, met ${up} omhoog en ${down} omlaag` : ''}.`,
      measures: (time: string, climb: string, pack: string) => `${time}, ${climb} omhoog en ${pack} in je rugzak`,
      peak: (measures: string) => `Je bergtochten worden hoogstens ${measures}.`,
      now: (measures: string) => `In je plan van nu is dat ${measures}.`,
      over: (more: string, pack: string) => `In de zwaarste weken draag je ${more} meer dan de ${pack} van je tocht.`,
      part: 'Dat is minder dan de dag zelf. Je bergtochten groeien in kleine stappen, zodat je benen het bijhouden.',
      oneDay: 'Er staan geen weekenden met twee wandeldagen meer in je plan, want je tocht duurt één dag.',
      metres: (count: number) => `${count === 1 ? 'Eén bergtocht krijgt' : `${count} bergtochten krijgen`} andere hoogtemeters.`,
      pack: (count: number) => `${count === 1 ? 'Eén bergtocht krijgt' : `${count} bergtochten krijgen`} een ander gewicht in je rugzak.`,
      sameDays: 'Je dagen blijven gelijk, alleen je bergtochten veranderen.',
      offer: {
        title: 'Je bergtochten volgen je route',
        brief: 'Je bergtochten kijken nog niet naar de dagen, afstand en hoogtemeters van je tocht. Jij kiest.',
        effect: 'Je bergtochten gaan passen bij wat een dag van je tocht vraagt: korter of langer, in kleine stappen. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
        why: 'Een korte, vlakke tocht vraagt iets anders dan een lange met veel klimmen. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
      },
    },
    weekendOffer: {
      title: 'Je lange tochten groeien rustiger',
      brief: 'Een kleinere stap naar je lange dagen. Jij kiest.',
      effect: 'Elk weekend groeit vanaf je langste tocht ervoor. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
      why: 'Nu worden je wandeldagen vlak voor je tocht in grote stappen langer. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    },
    // The offer on Vandaag for a plan from before this.
    offer: {
      title: 'Je plan telt je tocht mee',
      brief: 'Je tocht staat nog los van je planning. Je plan blijft zoals het is tot je kiest.',
      effect: 'Je weken bouwen op naar je tocht en worden vlak voor vertrek lichter. Op de dagen zelf staat er geen training. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
      why: 'Met verse benen vertrek je beter dan na een zware week. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    },
    goesOn: (past: string, next: string) => `Je plan stopt niet meer bij ${past}, maar gaat verder naar ${next}. ${past} blijft open tot je het afsluit.`,
    // The offer when the main goal is over but not closed, and another goal is ahead.
    offerPast: {
      title: 'Ga verder naar je volgende doel',
      brief: 'Je plan stopt nog bij een hoofddoel dat voorbij is.',
      effect: 'Je weken lopen dan door naar je volgende doel. Je hoofddoel blijft open, afsluiten kan later op Ascend. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
      why: 'Je hebt je hoofddoel nog niet afgesloten, dus daarna staat er niets gepland. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    },
    // The day before the main trek.
    eve: (name: string) => `De dag voor ${name} wandel je kort, in plaats van een lange training.`,
    // Lines of the notice "Planning bijgewerkt".
    walkBefore: (training: string, minutes: number) => `${training} wordt ${minutes} minuten wandelen (dag voor je tocht)`,
    nothingAhead: 'Na je hoofddoel staat er niets meer gepland. Kies een nieuw doel bij Ascend.',
    // On Vandaag, when the plan stops at a main goal that is over while this goal is ahead.
    waits: (next: string) => `Je plan stopt nog bij je hoofddoel. Sluit het af bij Ascend, dan gaat je plan verder naar ${next}.`,
    // The rest of what a run changed: never without a line.
    otherKind: (training: string, now: string) => `${training} wordt ${now} (past bij die week)`,
    otherDay: (training: string, day: string) => `${training} gaat naar ${day} (past bij die week)`,
    raceLength: (training: string, minutes: number) => `${training} duurt ${minutes} minuten (past bij je doel)`,
    goesOnKept: (past: string, next: string) => `Je plan rekent niet meer met ${past}, maar gaat verder naar ${next}. ${past} blijft open tot je het afsluit.`,
    offerPastKept: {
      title: 'Ga verder naar je volgende doel',
      brief: 'Je plan rekent nog met een hoofddoel dat voorbij is.',
      effect: 'Je weken lopen dan door naar je volgende doel. Je hoofddoel blijft open, afsluiten kan later op Ascend. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
      why: 'Je hebt je hoofddoel nog niet afgesloten, dus je trainingen houden je nu alleen fit. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    },
    // The offer when the trek the weeks count back from is over and another one is ahead.
    offerNext: {
      title: 'Tel je volgende tocht mee',
      brief: 'Je weken tellen nog terug vanaf een tocht die voorbij is.',
      effect: 'Je weken bouwen op naar je volgende tocht en worden vlak voor vertrek lichter. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
      why: 'Je hebt je vorige tocht nog niet afgesloten, dus je plan rekent er nog mee. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    },
  },
  // A race day you fixed yourself, whose goal goes or gets another day.
  fixedRace: {
    title: (day: string) => `Blijft de wedstrijd op ${day} staan?`,
    titleMany: (days: string) => `Blijven de wedstrijden op ${days} staan?`,
    whyGoes: 'Deze dag staat vast, maar het doel erbij gaat weg. Hierna zie je het voorstel; er verandert nog niets.',
    whyMoves: 'Deze dag staat vast, maar je doel krijgt een andere dag. Hierna zie je het voorstel; er verandert nog niets.',
    keep: 'Laten staan',
    drop: 'Weghalen',
    goes: (days: string) => `De wedstrijd op ${days} gaat weg, zoals je koos.`,
    goesMany: (days: string) => `De wedstrijden op ${days} gaan weg, zoals je koos.`,
    restStays: 'Wat je al deed en wat je verder vastzette blijft staan.',
    stays: (day: string) => `Je wedstrijd op ${day} blijft staan, zonder doel erbij.`,
  },
  // The zone 2 card of the standing page while it has no dot.
  zone2Empty: {
    noRuns: 'Nog geen loopjes. Elke loop wordt hier een teken.',
    old: 'Je laatste loop is te lang geleden voor deze grafiek.',
    noHeartRate: (runs: number) => `${runs === 1 ? 'Je loop heeft' : 'Je lopen hebben'} geen hartslag, daarom staat hier nog geen tempo.`,
    warm: (runs: number) => (runs === 1 ? '1 warme loop telt niet mee.' : `${runs} warme lopen tellen niet mee.`),
    other: 'Geen loop van de laatste weken telt mee. Wat meetelt staat achter de i.',
  },
  // Planned strength in Belasting, counted as you usually do it.
  load: {
    usual: (times: number, same: boolean, planLength: boolean) =>
      `${planLength ? 'Zwaarte zoals' : 'Zoals'} je laatste ${times} ${same ? 'keer' : 'krachttrainingen'}`,
    ridgeNote: 'Geplande kracht telt zoals je krachttrainingen de laatste weken waren.',
    info: 'Geplande kracht telt zoals je krachttrainingen de laatste acht weken waren, nooit langer dan je plan. Heb je er in die weken geen drie met een zwaarte, dan telt je plan.',
  },
  // What a new or a changed goal asks of the planning.
  change: {
    title: (name: string) => `${name || 'Je doel'}: zo verandert je planning`,
    whyNew: 'Volgt je nieuwe doel.',
    whyEdit: 'Volgt wat je aanpaste.',
    edit: (proposal: string) => `Een andere datum, soort of tent in plaats van hutten verandert je planning nooit ongemerkt. ${proposal} Wat je al deed en zelf vastzette, blijft staan.`,
    keep: 'Alles blijft zoals het was.',
    notAdded: 'Niets toegevoegd. Je planning blijft zoals ze was.',
  },
  // Why a setting of "Klaar voor je doel" is not there.
  needs: {
    timedRace: 'Zichtbaar zodra je een wedstrijd met een doeltijd hebt',
    weighed: 'Zichtbaar zodra je een doeltijd of een krachtdoel hebt',
    growth: 'Zichtbaar zodra je een doeltijd, krachtdoel of tijdslimiet hebt',
    limit: 'Zichtbaar zodra je een tijdslimiet of cutoff hebt',
  },
};

export type GoalsText = typeof nl;
