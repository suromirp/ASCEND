// Explanations for forgeDurationDefs.ts.

import type { SettingsHelp } from '../../../../../data/settingsHelp';

export const FORGE_DURATION_HELP: Record<string, SettingsHelp> = {
  trainingsduur: {
    title: 'Trainingsduur',
    lead: 'Hoe lang een krachttraining duurt, volgt uit de echte duur van je trainingen.',
    points: [
      { head: 'Na drie trainingen', text: 'geldt wat je meestal nodig hebt.' },
      { head: 'Eerder', text: 'helpt een eigen schatting, onder Geavanceerd.' },
    ],
  },
  'forge-tijdsgrens': {
    title: 'Hoogstens per krachttraining',
    lead: 'Het advies is Tonen, niet inkorten: de hele training staat er, met bij elke oefening kern, bijwerk of extra.',
    points: [
      { head: 'Tonen', text: 'na 60 minuten (beendag 75) met de kern af, zegt een regel onder de klok dat de rest bijwerk of extra is. Stoppen kan, pauzes tellen niet. Afronden met open bijwerk telt als gedaan.' },
      { head: 'Een grens', text: 'bij 45 tot 90 minuten rekent Forge met je eigen tijd per set. Eerst gaan sets extra en bijwerk weg, tot twee per oefening, dan hele oefeningen. De kern blijft, en bij de oefening staat wat wegviel.' },
      { head: 'Alleen vandaag', text: 'je planning en je logboek blijven zoals ze zijn.' },
    ],
  },
  'forge-niet-past': {
    title: 'Als het niet past',
    lead: 'Soms passen je grens bij Hoogstens per krachttraining en het minimum per spier niet samen. Hier kies je wat voorgaat.',
    points: [
      { head: 'Tijd gaat voor', text: 'het advies: je grens blijft. Past het anders niet, dan mag een spier deze week onder zijn minimum en zie je welke.' },
      { head: 'Minimum gaat voor', text: 'elke spier houdt zijn minimum aan sets per week. De training mag dan langer duren dan je grens.' },
      { head: 'Alleen bij Slim', text: 'bij Vast kort Forge in op kern, bijwerk en extra, en speelt dit niet.' },
    ],
  },
};
