// Other exercises for a new strength block, offered when the last one is done.

export const nl = {
  line: 'Meteen in je nieuwe blok. Zelfde spieren, evenveel sets, en je grote oefeningen blijven.',
  insteadOfIn: (name: string, training: string) => `${training}, in plaats van ${name}`,
  backTitle: (name: string) => `Terug naar ${name} in je plan`,
  backDoneTitle: (name: string) => `Je plan staat weer op ${name}`,
  backFailed: 'Opslaan lukte niet op tijd. Probeer het nog eens.',
  stepSub: 'Je zette je plan op deze stap na een voorstel. Deze sessie blijft zoals hij is.',
  stepDone: 'Je ziet het de volgende keer dat je deze training opent. Deze sessie blijft zoals hij is.',
  backSub: 'Je koos deze oefening bij je nieuwe blok. Deze sessie blijft zoals hij is.',
  backDone: 'Vanaf morgen. Deze sessie blijft zoals hij is.',
  forExercise: (name: string) => `voor ${name}`,
  setting: {
    title: 'Afwisseling per blok',
    note: 'Aan het eind van een krachtblok stelt de app andere oefeningen voor. Je beslist zelf.',
    keywords: ['forge', 'afwisseling', 'variatie', 'andere oefeningen', 'wisselen', 'saai', 'krachtblok', 'rekenmodel'],
    lead: 'Lijken twee trainingen in je krachtblok op elkaar, dan stelt de app aan het eind van het blok voor een paar oefeningen in de latere training te wisselen. Hoogstens drie per blok.',
    staysHead: 'Blijft',
    stays: 'je grote oefeningen, squats en deadlifts, zodat je vooruitgang daar te volgen blijft.',
    setsHead: 'Aantal sets',
    sets: 'evenveel, voor dezelfde spieren.',
    offHead: 'Uit',
    off: 'geen voorstel meer. Wat je al wisselde blijft; terug kan in Forge, in het menu van de oefening.',
  },
};

export type BlockVarietyText = typeof nl;
