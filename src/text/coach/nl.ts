// What the app proposes when a week goes wrong: a later day or skipping a training when you are busy or tired, and a calmer run after two short weeks of sleep.

export const nl = {
  illness: {
    choose: 'Kies wat het meest past. Gaat er een training van je planning, dan zie je dat eerst.',
    recover: 'Zo bouw je rustig weer op.',
    report: 'Dit gaat van je planning als je je ziek meldt.',
    nothingGoes: 'Al je trainingen blijven staan.',
    // Building back. The check comes before heavy training returns, and the signs say when it is for a doctor.
    ramp: (heavyFrom: string) => `Je traint nu korter en rustiger. Zwaar mag weer vanaf ${heavyFrom}, als je dan geen klachten meer hebt.`,
    rampHeavy: (until?: string) => `Zonder klachten mag je weer zwaar trainen, ${until ? `tot en met ${until}` : 'vandaag'} nog korter en lichter dan normaal.`,
    rampStop: 'Stop en bel je huisarts bij pijn op je borst, hartkloppingen, duizeligheid of als je ongewoon benauwd bent.',
    whyCold: 'Na een verkoudheid doe je nog even rustig aan. Wat je miste, hoef je niet in te halen.',
    whyFever: 'Na koorts of buikgriep bouw je minstens drie dagen rustig op, en langer als je langer ziek was. Wat je miste, hoef je niet in te halen.',
    stillIll: 'Ik heb nog klachten',
    // Said with a fever or stomach flu. The heart comes first because it is why this door is closed; it is rare, so say so.
    fever: {
      eyebrow: 'Ziek',
      title: 'Eerst beter worden',
      ask: 'Waarom nu niet trainen?',
      heart: { title: 'Veiliger voor je hart', body: 'Een virus kan soms je hartspier ontsteken. Dat is zeldzaam, maar trainen is dan gevaarlijk.' },
      worse: { title: 'Je presteert nu minder', body: 'Als je ziek bent, haal je vaak niet je normale niveau.' },
      moves: (day: string) => `Ben je ${day} nog niet beter, dan kies je een nieuwe dag.`,
      again: (name: string, day: string) => `${name} staat ${day} weer op je plan, dus je hoeft niets in te halen.`,
      lapses: 'Wat je nu mist, hoef je niet in te halen.',
      letGo: 'Liever laten vervallen',
      source: 'Advies van IOC-experts',
    },
    doctor: 'Bel je huisarts bij hoge koorts, pijn op je borst, hartkloppingen, duizeligheid, benauwdheid of als je je echt slecht voelt.',
  },
  planWaiting: 'Voorstel wacht op je akkoord',
  floor: {
    sheetTitle: 'Voorstel voor je week',
    rowTitle: 'Druk of moe',
    rowSub: 'Je ziet eerst wat later in je week past.',
    eyebrow: 'Deze week',
    failed: 'Niets veranderd.',
    own: 'Zelf aanpassen',
    agree: 'Akkoord',
    ratherNot: 'Liever niet',
    training: 'Training',
    // For the console only.
    logPlan: 'Voorstel voor je week: berekening mislukt:',
    logSave: 'Voorstel voor je week: opslaan mislukt:',
    // Why the proposal shows: your own words of this morning, or your night against your own average.
    because: { tired: 'Je voelt je moe.', slept: 'Je sliep slecht.', watch: 'Je nacht was zwaarder dan je gewend bent.' },
    moveLead: (name: string, day: string) => `${name} past ook ${day}.`,
    leaveLead: (name: string) => `${name} past later deze week niet meer, dus je kunt hem overslaan.`,
    left: (name: string) => `${name} overgeslagen`,
    notMissed: 'Sla je hem over, dan telt hij niet als gemist.',
    kinds: { legs: 'krachttraining voor je benen', upper: 'krachttraining voor je bovenlichaam', endurance: 'duurtraining' },
    leaveWhy: {
      twice: (_kind: string) => 'Deze training staat deze week nog een keer.',
      covered: (kind: string) => `Je deed deze week al een ${kind}.`,
      again: (kind: string) => `Er staat deze week nog een ${kind}.`,
      only: (kind: string) => `Het is deze week je enige ${kind}.`,
    },
    choice: 'Overslaan is jouw keuze. Inhalen hoeft niet, en de training telt niet als gemist.',
    reason: 'Je sloeg deze training over omdat een later moment deze week niet paste. Inhalen hoeft niet.',
    backSub: 'Maakt er weer een gewone week van',
    back: 'Hiermee wordt het weer een gewone week. Wat verviel en nog kan, komt terug.',
    notFit: 'Druk of moe',
    notFitHint: 'Je ziet eerst wat later in je week past.',
    noExtraRun: 'Je sloeg een van de laatste weken een training over. Eerst weer een paar gewone weken.',
  },
  sleep: {
    info: 'Dit verandert je planning nooit vanzelf. Blijft het kort, dan krijg je hoogstens een voorstel voor een rustigere loop.',
    title: 'Je slaapt al een tijd kort',
    average: (time: string) => `Je sliep de laatste twee weken gemiddeld ${time}.`,
    shortNights: (nights: number) => `Je sliep de laatste week ${nights} nachten korter dan 6 uur.`,
    change: (name: string, day: string, easy: string, minutes: number) => `Met Akkoord wordt je ${name} van ${day} een ${easy} van ${minutes} minuten.`,
    rest: 'De rest van je week blijft staan.',
    brief: (day: string) => `${day}: rustig in plaats van hard`,
    reason: 'Rustiger, omdat je al een tijd kort slaapt.',
    why: 'Weken van minder dan 7 uur slaap gaan samen met meer blessures en verkoudheid, en een harde training heeft er het meest last van. Dat is een verband, geen bewijs dat het bij jou zo gaat. Hoeveel rustiger je dan het best traint, is niet onderzocht; dit is een voorzichtige schatting. Met Liever niet blijft je week zoals hij is en komt deze vraag vier weken niet terug.',
  },
  settings: {
    group: 'Mijn week',
    sleep: {
      title: 'Voorstel bij kort slapen',
      note: 'Slaap je twee weken kort, dan stelt ASCEND voor je zwaarste loop van de week rustig te lopen.',
      keywords: ['slaap', 'kort', 'slapen', 'twee weken', 'voorstel', 'rustiger', 'harde loop', 'moe', 'herstel'],
      needsPattern: 'Zet eerst Slaap als patroon aan',
      lead: 'Slaap je twee weken kort, dan stelt ASCEND voor om de zwaarste loop van de komende week rustig te lopen, even lang.',
      points: [
        { head: 'Alleen de intensiteit', text: 'kort slapen raakt vooral harde trainingen. Daarom blijft de duur staan, en de rest van je week ook.' },
        { head: 'Nooit', text: 'een test, een wedstrijd of de laatste twee weken voor een wedstrijd. Ook niet als er al een ander voorstel voor deze dagen staat.' },
        { head: 'Alleen met Akkoord', text: 'na Akkoord blijft het twee weken stil, na Liever niet vier weken. Dat zijn eigen keuzes.' },
        { head: 'Nodig', text: 'Slaap als patroon moet aanstaan. Anders kijkt ASCEND niet naar je weken.' },
      ],
    },
  },
  // A strength training with less time: `less` when even the core does not fit.
  shorterCore: (core: string, rest: string | undefined, less: boolean) => `Je doet vandaag ${core}${less ? ', met een set minder per oefening' : ''}.${rest ? ` ${rest} laat je vandaag liggen.` : ''}`,
  // After a training with a set under its range: which exercise and which set.
  lastSets: (before: string, last: string) => `${before} en ${last}`,
  setOf: (exercise: string, numbers: string) => `${exercise}, set ${numbers}`,
  underRange: (list: string, more: number) => `Je training is opgeslagen. Deze sets waren te zwaar: ${list}${more > 0 ? `; en nog ${more} ${more === 1 ? 'oefening' : 'oefeningen'}` : ''}.`,
};

export type CoachText = typeof nl;
