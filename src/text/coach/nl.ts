// What the app proposes when a week goes wrong: only what matters most, and a calmer run after two short weeks of sleep.

const trainings = (n: number) => `${n} ${n === 1 ? 'training' : 'trainingen'}`;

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
      restGoes: 'je bent ziek, rust zoveel je wilt',
      again: (name: string, day: string) => `${name} staat ${day} weer op je plan, dus je hoeft niets in te halen.`,
      lapses: 'Wat je nu mist, hoef je niet in te halen.',
      letGo: 'Liever laten vervallen',
      source: 'Advies van IOC-experts',
    },
    doctor: 'Bel je huisarts bij hoge koorts, pijn op je borst, hartkloppingen, duizeligheid, benauwdheid of als je je echt slecht voelt.',
  },
  planWaiting: 'Voorstel wacht op je akkoord',
  floor: {
    title: 'Alleen het belangrijkste',
    rowTitle: 'Alleen het belangrijkste deze week',
    eyebrow: 'Deze week',
    failed: 'Niets veranderd.',
    whyTitle: 'Waarom zo?',
    rowSub: (stays: number, lapses: number) => (stays === 0
      ? `Druk of moe? ${trainings(lapses)} ${lapses === 1 ? 'vervalt' : 'vervallen'}.`
      : `Druk of moe? ${stays} ${stays === 1 ? 'blijft' : 'blijven'}, ${lapses} ${lapses === 1 ? 'vervalt' : 'vervallen'}.`),
    reason: 'Je hield deze week alleen het belangrijkste. Inhalen hoeft niet.',
    item: (name: string, day: string) => `${name} van ${day}`,
    staysNone: 'Er blijft deze week geen training meer staan.',
    and: ' en ',
    stays: (items: string) => `Dit blijft staan: ${items}.`,
    goes: 'De rest vervalt en telt niet als gemist.',
    past: 'Wat je eerder deze week miste, blijft gemist.',
    often: (weeks: number) => `Dit is je ${weeks}e week op rij met alleen het belangrijkste. Past je plan nog? Bij Instellingen, Planning, Hoeveel per soort kies je minder trainingen.`,
    why: (strength: 'kept' | 'chosen' | 'gone', long: 'kept' | 'chosen' | 'gone', twoByPlan: boolean, key = false) => [
      key ? 'Je sleuteltraining blijft staan, want die telt deze week het zwaarst.' : '',
      strength === 'kept' ? `Met één krachttraining per week op hetzelfde gewicht houd je kracht lang vast.${twoByPlan ? ' Je houdt er twee, omdat er in je plan drie of meer per week staan.' : ''}`
        : strength === 'chosen' ? 'Kracht vervalt, want jij koos voor geen kracht in zo\'n week.' : 'Er staat deze week geen krachttraining meer.',
      long === 'kept' ? 'Dat je lange training blijft, is een keuze en geen uitkomst van onderzoek.'
        : long === 'chosen' ? 'Je lange training hoeft niet, want zo stelde je het in.' : '',
      'Er schuift niets door naar volgende week. Hoeveel kracht blijft en of je lange training blijft, kies je bij Instellingen, Planning, Meldingen in Week.',
    ].filter(Boolean).join(' '),
    titleOthers: 'Je andere trainingen laten vervallen',
    titleNone: 'De rest van je week laten vervallen',
    backSub: 'Maakt er weer een gewone week van',
    back: 'Hiermee wordt het weer een gewone week. Wat verviel en nog kan, komt terug.',
    notFit: 'Druk of moe',
    notFitHint: 'Laat deze week alleen het belangrijkste staan. Je ziet eerst wat blijft.',
    noExtraRun: 'Je hield een van de laatste weken alleen het belangrijkste. Eerst weer een paar gewone weken.',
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
    strength: {
      title: 'Alleen het belangrijkste: kracht',
      note: 'Hoeveel krachttrainingen blijven staan als je in Week kiest voor Alleen het belangrijkste.',
      line: 'Hoeveel krachttrainingen blijven staan als je een week terugbrengt tot het belangrijkste.',
      keywords: ['belangrijkste', 'bodem', 'minimaal', 'druk', 'moe', 'drukke week', 'minder', 'vervallen', 'kracht', 'week'],
      plan: 'Volgt je plan',
      planNote: 'Het advies. 2 als er in je plan 3 of meer krachttrainingen per week staan, anders 1',
      one: '1 training',
      oneNote: 'Met één keer per week op hetzelfde gewicht houd je kracht lang vast',
      two: '2 trainingen',
      twoNote: 'Voor wie kracht net zo belangrijk vindt als lopen',
      three: '3 trainingen',
      threeNote: 'Er vervalt dan bijna geen kracht',
      none: 'Geen',
      noneNote: 'In zo\'n week vervalt alle kracht',
      lead: 'In een drukke of zware week breng je in Week je week terug tot het belangrijkste. Hier kies je hoeveel krachttrainingen dan blijven staan.',
      points: [
        { head: 'Volgt je plan', text: 'staan er in je week 3 of meer krachttrainingen, dan blijven er 2. Anders blijft er 1. Die 2 is een keuze: ook met één keer per week op hetzelfde gewicht houd je kracht lang vast.' },
        { head: 'Wat je al deed', text: 'telt mee. Deed je deze week al genoeg kracht, dan vervalt de rest.' },
        { head: 'Alleen als jij het vraagt', text: 'ASCEND begint er nooit zelf over. Je ziet eerst wat blijft en wat vervalt, en pas na Akkoord verandert er iets.' },
      ],
    },
    long: {
      title: 'Alleen het belangrijkste: lange training',
      note: 'Of je lange duurloop of lange wandeling blijft staan als je in Week kiest voor Alleen het belangrijkste.',
      keywords: ['belangrijkste', 'bodem', 'minimaal', 'druk', 'moe', 'drukke week', 'minder', 'lange duurloop', 'lange wandeling', 'week'],
      lead: 'Of je lange duurloop of lange wandeling blijft staan als je je week terugbrengt tot het belangrijkste.',
      points: [
        { head: 'Aan', text: 'je lange training blijft. Dat is een keuze, geen uitkomst van onderzoek.' },
        { head: 'Uit', text: 'alleen je kracht blijft, en wat hieronder staat.' },
        { head: 'Blijft altijd', text: 'je sleuteltraining als dat een andere is dan je lange training, een test, een wedstrijd, een vaste afspraak en wat je zelf neerzette of verplaatste.' },
        { head: 'Wat vervalt', text: 'telt niet als gemist en schuift niet door naar volgende week.' },
      ],
    },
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
