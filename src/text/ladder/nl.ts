// The gentle start of a plan with a goal: the ladder of walking and jogging toward a race or a trek. Its setting, its lines on the road to the race and in the start.

const gentleStrength = (first: number, hold: number) => ` Kracht is in week 1 hoogstens ${first} minuten en daarna hoogstens ${hold} zolang die weken duren, want je loopjes worden al langer.`;

export const nl = {
  setting: {
    title: 'Rustige instap',
    line: 'De eerste weken van je plan, omdat je zei dat je nog geen halfuur liep, weinig sportte of terugkomt.',
    on: 'Aan',
    onNote: 'Geen tempo, intervallen of testloop, en kortere trainingen',
    off: 'Uit',
    offNote: 'Meteen het gewone plan van je doel',
    rowNote: 'De eerste weken van je plan rustig, omdat je zei dat je nog geen halfuur liep, weinig sportte of terugkomt. Daarna stopt hij vanzelf.',
    visible: 'Zichtbaar zolang de rustige instap van je plan loopt',
  },
  help: {
    lead: 'Zei je dat je nog geen halfuur loopt, een tijd weinig sportte of terugkomt, dan zijn de eerste weken van je plan rustig. Wie net (weer) begint met lopen raakt in de eerste weken het vaakst geblesseerd.',
    on: 'het advies. Geen intervallen, geen heuvelintervallen, geen tempoloop en geen testloop.',
    race: 'Naar een wedstrijd',
    raceText: 'twaalf weken van wandelen en joggen naar lopen zonder pauze. Rond een wedstrijd geen zware benen, en erna twee rustige weken.',
    trek: 'Naar een tocht',
    trekText: 'vier weken wandelen en joggen, daarna op zondag een bergtocht die stap voor stap langer, hoger en zwaarder wordt. Twaalf weken niets hards, en in de zes dagen voor vertrek kortere trainingen en geen krachttraining voor je benen.',
    offText: 'meteen het gewone plan van je doel. Je ziet eerst wat er verandert, pas na Akkoord verandert je planning.',
    after: 'Daarna',
    afterText: 'stopt de instap vanzelf en staat deze keuze er niet meer.',
  },
  startNote: 'Ook als je nog nooit trainde. Je begint met wandelen en joggen, zonder tempo of testloop',
  // Toward a race the question is what you run now. 'new' is the yes of the beginner question.
  running: {
    title: 'Wat loop je nu?',
    line: 'Denk aan je langste loopje van de laatste maand. Dat bepaalt je eerste weken.',
    choices: {
      new: { label: 'Ik begin (weer) met sporten', note: 'Ook als je nog nooit trainde. Je begint met wandelen en joggen' },
      none: { label: 'Ik sport wel, maar loop nog geen halfuur', note: 'Je begint met wandelen en joggen' },
      short: { label: 'Ongeveer een halfuur', note: 'Je lange loop begint kort en groeit stap voor stap' },
      hour: { label: 'Ongeveer een uur', note: 'Het gewone plan naar je wedstrijd' },
      long: { label: 'Anderhalf uur of langer', note: 'Je loopjes beginnen langer, dichter bij wat je gewend bent' },
    },
    // After "De rest overslaan, het advies gebruiken".
    last: 'Nog één vraag. Denk aan je langste loopje van de laatste maand.',
    // The lines of the first proposal.
    short: (first: number) => `Je lange loop begint met ${first} minuten en wordt stap voor stap langer.`,
    long: (first: number, third: number) => `Je lange loop begint met ${first} minuten en in week 3 is hij ${third} minuten.`,
    // A plan without a goal, for who logged no run lately.
    unknown: (first: number) => `Je lange loop begint met ${first} minuten, want ik zie de laatste maand geen loopjes van je. Hij wordt stap voor stap langer, tot je aan je weekminuten zit.`,
    // For another direction: the plan can be in the middle of a wave, so without a number.
    unknownRace: 'Je lange duurloop begint kort, omdat er de laatste maand geen loopje in je logboek staat. Daarna wordt hij stap voor stap langer.',
    unknownNow: 'Je lange loop begint kort, want ik zie de laatste maand geen loopjes van je. Hij wordt stap voor stap langer, tot je aan je weekminuten zit.',
    oneStrength: 'Je loopt al veel: drie loopdagen, en één keer kracht voor je hele lichaam.',
    thirdRun: 'Drie loopjes per week voor je wedstrijd, en één keer kracht voor je hele lichaam. Liever twee keer kracht? Kies dan vijf dagen.',
  },
  // After "De rest overslaan, het advies gebruiken".
  lastQuestion: 'Nog één vraag. Dit bepaalt hoe rustig je eerste weken zijn, dus dat vul ik niet voor je in.',
  // The beginner question when a goal comes in later.
  ask: {
    title: 'Sport je de laatste tijd regelmatig?',
    regular: 'Ja',
    fresh: 'Net begonnen',
    back: 'Na een pauze',
    notes: { regular: 'elke week', fresh: 'rustig opbouwen', back: 'weer opbouwen' },
    line: 'Zo begint je plan op jouw niveau.',
    calmLine: 'Je begint met wandelen en joggen, zonder tempo of testloop.',
    normalLine: 'Je krijgt meteen het gewone plan naar je doel.',
    // For a goal without a build-up of its own.
    noBuildUpLine: 'Je houdt je gewone trainingen.',
    missing: 'Kies eerst of je regelmatig sport.',
  },
  // The lines of the first proposal.
  firstWeek: (jog: number, walk: number) =>
    `Je begint met wandelen en joggen: steeds ${jog} minuut rustig joggen en ${walk} minuten wandelen. Stap voor stap wordt het meer.`,
  noTempo: (weeks: number, hold: number, strength?: number) => `De eerste ${weeks} weken geen tempo, intervallen of testloop.${strength !== undefined ? gentleStrength(strength, hold) : ''}`,
  noTempoUntilTrek: (hold: number, strength?: number) => `Tot je tocht geen tempo, intervallen of testloop.${strength !== undefined ? gentleStrength(strength, hold) : ''}`,
  raceInside: 'Je wedstrijd valt binnen die weken. Reken erop dat je ook dan stukken wandelt.',
  raceTooSoon: (longest: number) => `Je langste training voor je wedstrijd is ongeveer ${longest} minuten. Dat is weinig voor deze afstand: kies een latere datum, of reken op veel wandelen.`,
  hikes: (week: number) => `Vanaf week ${week} is je lange training een bergtocht met een lichte rugzak. De tocht wordt stap voor stap langer, de rugzak zwaarder.`,
  hikesJoin: 'Je lange training wordt een bergtocht met een lichte rugzak. De tocht wordt stap voor stap langer, de rugzak zwaarder.',
  steady: 'Je lange loop groeit steeds met een kleine stap, ook na de eerste twaalf weken. Een trailrun of triathlon krijgt een eigen dag, met rustige dagen eromheen.',
  // The offer on Vandaag for a plan from before those small steps.
  offer: {
    title: 'Je lange loop groeit rustiger',
    brief: 'Kleinere stappen na je eerste weken. Je plan blijft zoals het is tot je kiest.',
    effect: 'Je lange loop groeit steeds met een kleine stap, ook na de eerste twaalf weken. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
    why: 'Wie ineens veel langer loopt dan in de maand ervoor, raakt vaker geblesseerd. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
  },
  // The offer for a ladder from before strength stayed short.
  offerGentle: {
    title: 'Je krachttraining blijft korter',
    brief: 'Korter zolang je loopjes groeien. Je plan blijft zoals het is tot je kiest.',
    effect: (hold: number) => `Kracht duurt hoogstens ${hold} minuten tot je zonder pauzes loopt. Daarna komt de gewone lengte in vier weken terug. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.`,
    why: 'Je loopjes worden elke week langer. Groeit kracht tegelijk mee, dan komt er te veel bij in dezelfde weken. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
  },
  gentle: (hold: number) => `Kracht duurt hoogstens ${hold} minuten zolang je van wandelen naar lopen opbouwt. Daarna komt de gewone lengte in vier weken terug.`,
  // A week of the build-up in the season overview.
  buildUpWeek: 'Rustig',
  // The walk and jog weeks when only one of the two runs is in the week.
  walkJogShort: 'In die weken wandel en jog je om de beurt, op de plek van de rustige duurloop.',
  walkJogLong: 'In die weken wandel en jog je om de beurt, op de plek van de lange duurloop.',
  weekHolds: { both: 'Je week bestaat uit kracht en lopen.', strength: 'Je week bestaat uit kracht.', run: 'Je week bestaat uit lopen.' },
  // A new race while the build-up still runs.
  blockLater: (day: string) => `Je bouwt eerst rustig op. Het wedstrijdblok met stevige trainingen begint op ${day}.`,
  blockSince: (day: string) => `Je bouwde eerst rustig op. Het wedstrijdblok met stevige trainingen loopt sinds ${day}.`,
  blockNone: 'Tot je wedstrijd bouw je rustig op, zonder stevige trainingen.',
  noLateTempo: 'Een eerste tempoloop vlak voor een wedstrijd komt er niet meer: die maakt je alleen moe.',
  // The offer for a plan that only had two calm weeks.
  offerStart: {
    title: 'Begin met wandelen en joggen',
    brief: 'Rustiger dan twee kalme weken. Je plan blijft zoals het is tot je kiest.',
    effect: 'Je bouwt in twaalf weken op van wandelen en joggen naar lopen zonder pauze. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.',
    why: 'Je zei dat je weinig sportte of terugkomt. Na twee rustige weken vraagt je plan nu meteen om lange loopjes en tempo. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
  },
  // The proposal behind an offer for a plan that already runs.
  planUpdate: {
    eyebrow: 'Planning aanpassen',
    notesTitle: 'Wat er verandert',
    // When no training moves.
    sameDays: 'Je dagen blijven gelijk, alleen de lengte verandert.',
    keeps: 'Wat je al deed en wat je zelf vastzette blijft staan.',
    declined: 'Je plan blijft zoals het is. Geen vraag meer hierover.',
  },
  hikesChange: (count: number, now: number, was: number) =>
    `${count === 1 ? 'Eén bergtocht krijgt' : `${count} bergtochten krijgen`} een andere lengte.${now === was ? '' : ` Over je hele plan is de langste straks ${now} minuten, nu ${was}.`}`,
  trekTooSoon: (longest: number) => `Je langste training voor vertrek is ongeveer ${longest} minuten. Dat is weinig voor dagen met een rugzak: kies een latere datum, kortere dagen of een lichtere rugzak.`,
  dayTooSoon: (longest: number) => `Je langste training voor je tocht is ongeveer ${longest} minuten. Dat is weinig voor een lange dag in de bergen: kies een latere datum of een kortere tocht.`,
  hikeNotes: { same: 'Zelfde tocht als eerder', first: 'Wennen', heavier: 'Rugzak zwaarder', higher: 'Meer hoogtemeters', longer: 'Opbouw', light: 'Rustweek', taper: 'Minder volume, zelfde tempo' },
  // The road to the race.
  roadUntil: (day: string) => `Tot ${day}: rustig opbouwen.`,
  roadDetail: 'Van wandelen en joggen naar lopen. Nog geen tempo.',
  // The sheet of the race day, for somebody who still builds up.
  raceDay: {
    warmup: ['5 minuten stevig wandelen, dan 2 tot 3 minuten rustig joggen.', 'Geen versnellingen: spaar je benen voor de race.'],
    onTheWay: 'Onderweg',
    walk: 'Wandel gerust stukken, ook al vroeg in de race. Zo heb je het ook getraind.',
  },
  // The fact of a training: walking and jogging in turn, in the order of the steps.
  inTurn: (jog: number, walk: number) => `Wandel ${walk} min, jog ${jog} min`,
  inTurnLabel: 'om de beurt',
  // The steps of one turn, also on the watch.
  jogStep: 'Rustig joggen',
  jogHow: 'Hele zinnen kunnen praten',
  walkStep: 'Wandelen',
  handTarget: 'geen doel',
};

export type LadderText = typeof nl;
