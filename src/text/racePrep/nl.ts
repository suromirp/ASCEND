// The proposal for the preparation of a race: the weeks before it, race week and the week after. Also its setting and the
// lines about it on the road to the race.

export const nl = {
  title: 'Voorbereiding op je wedstrijd',
  explanation: (line: string) => `Je loopjes krijgen een betere plek tot en met de week na je wedstrijd. ${line} Wat je al deed en wat je zelf vastzette blijft staan.`,
  firstTempo: (date: string, was?: string) => `Je eerste tempoloop is op ${date}${was ? ` in plaats van ${was}` : ''}.`,
  fresh: (count: number) => (count === 1 ? 'Eén stevige loop schuift weg van de dag na je lange loop.' : `${count} stevige loopjes schuiven weg van de dag na je lange loop.`),
  longest: (name: string, now: number, was: number) => `Je langste loop voor ${name} wordt ${now} minuten in plaats van ${was}.`,
  noLegs: (name: string) => `In de laatste zeven dagen voor ${name} staat geen zware beentraining meer.`,
  strides: (name: string) => `In de week van ${name} komt een korte loop met versnellingen.`,
  weekAfter: (name: string) => `De week na ${name} is rustig.`,
  keeps: 'Je doel en je doeltijd blijven staan.',
  why: 'Een stevige loop levert het meest op met frisse benen, dus niet de dag na je lange loop. Vlak voor een wedstrijd helpt minder trainen, zolang er iets snels in blijft.',
  short: 'Je stevige loopjes op frisse benen, en een rustige week na je wedstrijd.',
  // The preparation and the build-up around your races in one question.
  both: {
    title: (races: number): string => (races > 1 ? 'Voorbereiding op je wedstrijden' : 'Voorbereiding op je wedstrijd'),
    effect: (line: string, races: number) => `${line} In het voorstel zie je ook hoe je opbouw en je rust rond je ${races > 1 ? 'wedstrijden' : 'wedstrijd'} veranderen.`,
    why: 'Een stevige loop levert het meest op met frisse benen. Vlak voor een wedstrijd helpt het om minder te trainen, en daarna hebben je benen tijd nodig om te herstellen.',
  },
  longRuns: {
    title: 'Je lange loop per week',
    now: 'Nu',
    next: 'Straks',
    race: 'Wedstrijd',
    week: (date: string, next: number | undefined, was: number | undefined) => {
      if (next === undefined) return `Week van ${date}: geen lange loop${was === undefined ? '' : `, nu ${was} minuten`}.`;
      return `Week van ${date}: ${next} minuten${was === next ? '' : was === undefined ? ', nu geen lange loop' : `, nu ${was}`}.`;
    },
  },
  eyebrow: 'Wedstrijd',
  extraTitle: 'Andere trainingen',
  notesTitle: 'Wat er verandert',
  declined: 'Je plan blijft zoals het is. Vandaag vraagt er niet meer naar.',
  again: 'Voorstel bekijken',
  busy: 'Bezig…',
  // The build-up around several races and the taper of a Top (engine/running/raceBuildUp.ts), for a plan from before it.
  buildUp: {
    offer: {
      title: (races: number): string => (races > 1 ? 'Je wedstrijden passen beter bij elkaar' : 'Je opbouw past beter bij je wedstrijd'),
      brief: 'Een betere opbouw en afbouw. Je plan blijft zoals het is tot je kiest.',
      effect: 'In het voorstel staat wat er verandert. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
      why: 'Een wedstrijd loop je het best uitgerust, en erna hebben je benen tijd nodig. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    },
    apart: 'Testlopen staan niet meer vlak na elkaar of rond een andere wedstrijd.',
    grows: (name: string) => `Je lange loop groeit door naar ${name}, ook met een kortere wedstrijd ervoor.`,
    longer: 'Je lange loop wordt in een deel van de weken langer.',
    ease: (name: string, from: string | undefined, what: 'both' | 'run' | 'legs') => `${from ? `Vanaf ${from} bouw je` : 'Je bouwt'} af naar ${name}, met ${what === 'both' ? 'een kortere lange loop en korte beentraining' : what === 'run' ? 'een kortere lange loop' : 'korte beentraining'}.`,
    last: (name: string, now: number, was: number) => `Je laatste lange loop voor de wedstrijdweek van ${name} wordt ${now} minuten in plaats van ${was}.`,
    shorter: (name: string) => `In de laatste weken voor ${name} wordt je lange loop korter.`,
    back: (name: string) => `Na ${name} komt je lange loop in stappen terug naar zijn oude lengte.`,
    recovery: (name: string, days: number, was: number) => `Na ${name} herstel je ${days} dagen in plaats van ${was}: alleen rustig lopen, een korte lange loop en hooguit korte beentraining.`,
    week: (name: string) => `De week waarin je herstelt van ${name} blijft tot en met zondag rustig.`,
    strength: 'Korte krachttraining rond een wedstrijd telt niet meer mee voor hoelang je krachttraining duurt.',
  },
  // The calm days around a race or trek (engine/running/calmGoalDays.ts), for a plan from before them.
  goalDays: {
    offer: {
      title: 'Rustige dagen rond je doel',
      brief: 'Vlak voor of na je wedstrijd of tocht is je plan nog te zwaar.',
      effect: 'Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
      why: 'Zo begin je uitgerust en krijgen je benen erna de tijd om te herstellen. Er verandert pas iets na jouw Akkoord.',
    },
    before: 'In de week voor je wedstrijd of tocht train je korter en lichter, en de dag ervoor hooguit een half uur.',
    after: 'Na je wedstrijd of tocht train je eerst korter en lichter, en de eerste twee dagen hooguit een half uur.',
    longest: (minutes: number) => `Je lange loop duurt hooguit ${minutes} minuten, want meer heb je voor een wedstrijd tot 10 km niet nodig.`,
  },
  // Better days for the runs toward a race (engine/running/steadyRuns.ts).
  steady: {
    title: 'Je loopjes beter verdeeld tot je wedstrijd',
    why: (rested: boolean) => `${rested ? 'Je benen krijgen rust na je lange loop.' : 'Je loopt door tot vlak voor je wedstrijd.'} Dat je er sneller van wordt, is niet bewezen.`,
    reason: 'Je loopjes beter verdeeld tot je wedstrijd.',
    lastRun: (name: string, now: string, was: string) => `Je laatste loop voor ${name} is op ${now} in plaats van ${was}.`,
    keepHard: (now: number, was: number) => `Tussen twee stevige loopjes zitten hooguit ${now} dagen in plaats van ${was}, je testloop niet meegeteld.`,
    spread: (weeks: number) => (weeks === 1 ? 'In één week loop je niet meer op de dag na je lange loop.' : `In ${weeks} weken loop je niet meer op de dag na je lange loop.`),
    blocks: {
      one: (day: string, blocks: number) => `Je tempoloop op ${day} heeft ${blocks} blokken.`,
      same: (day: string, blocks: number) => `Vanaf ${day} hebben je tempolopen steeds ${blocks} blokken.`,
      more: (first: number, last: number) => `Je tempolopen beginnen met ${first} blokken en gaan naar ${last}, nooit minder dan de keer ervoor.`,
      other: 'Een paar tempolopen krijgen een ander aantal blokken.',
    },
  },
  // On race day, when the goal time is out of reach for now.
  startCalmer: 'Loop de eerste helft op je verwachte tempo en versnel daarna als het goed gaat.',
  setting: {
    title: 'Voorbereiding op een wedstrijd',
    line: 'Een voorstel voor je loopjes voor, in en na de wedstrijdweek.',
    on: 'Voorstellen',
    onNote: 'Eén voorstel per wedstrijd met een doeltijd, na jouw Akkoord',
    off: 'Zoals het plan',
    offNote: 'Geen voorstel',
    follows: 'Volgt je keuze voor de voorbereiding op een wedstrijd.',
  },
  // A third run in a week of four trainings (engine/running/thirdRun.ts), for a plan that runs.
  thirdRun: {
    offer: {
      title: 'Drie loopjes per week voor je wedstrijd',
      brief: 'Eén krachttraining wordt een loopje. Tot je kiest verandert er niets.',
      effect: 'Je loopt drie keer per week en doet één keer kracht, voor je hele lichaam. Het blijven vier trainingen. Met Liever niet blijft je plan zoals het is.',
      why: 'Met twee loopjes zit meer dan de helft van je lopen in één lange loop. Een derde loopje verdeelt dat beter. Met één keer kracht per week, benen eerst en daarna borst en rug, houd je je kracht een paar maanden op peil. Sterker worden gaat dan wel langzamer.',
    },
    day: (weekday: string, from: string) => `Vanaf de week van ${from} loop je ook op ${weekday}: een stevige loop met heuvels.`,
    varies: 'Welk loopje het is en op welke dag kan per week verschillen.',
    easy: (weekday: string) => `Je rustige loop gaat naar ${weekday}.`,
    strength: (goes: string, legs: string, whole: string) => `${goes} vervalt en ${legs} wordt ${whole}: benen, borst en rug in één training.`,
    short: (weeks: number) => `De eerste ${weeks} weken is je derde loopje kort.`,
    same: (weeks: number) => (weeks === 1 ? 'Tot je wedstrijd blijft één week zoals hij is.' : `Tot je wedstrijd blijven ${weeks} weken zoals ze zijn.`),
    after: 'Na je wedstrijd vraagt Vandaag of je weer twee keer kracht wilt doen.',
    reason: 'Drie loopjes per week voor je wedstrijd.',
  },
  // A training a race made lighter and that you then moved (engine/running/easeBack.ts).
  easeBack: {
    reason: 'De dag waarvoor deze training lichter was, is verplaatst of weg. Hij is weer zoals hij was.',
    tooClose: (name: string, day: string) => `${name} komt op ${day} niet terug: er staat een zware training of testloop vlakbij.`,
    noDay: (name: string, day: string) => `${name} komt op ${day} niet terug: die dag kun je dat niet doen.`,
  },
  road: {
    waiting: 'Op Vandaag staat een voorstel voor je voorbereiding.',
    twoRuns: 'Je loopt twee keer per week. Een derde rustige loop helpt je nu het meest.',
    off: 'Voorbereiding op een wedstrijd staat op Zoals het plan.',
    weekLoad: (run: number, strength: number) => `Deze week in je plan: ${run} minuten lopen en ${strength} minuten kracht.`,
  },
};

export type RacePrepText = typeof nl;
