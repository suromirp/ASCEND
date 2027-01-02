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
    lead: 'Het advies is Tonen, niet inkorten: de hele training staat er. Heb je een keer minder tijd, kies dan Verkorte versie onder de drie puntjes van je training.',
    points: [
      { head: 'Tonen', text: 'na 60 minuten (beendag 75) zegt een regel onder de klok dat je kunt stoppen, zodra je zwaarste oefeningen af zijn. Pauzes tellen niet. Afronden met open sets telt als gedaan.' },
      { head: 'Een grens', text: 'bij 45 tot 90 minuten rekent Forge met je eigen tijd per set. De zwaarste oefeningen houden al hun sets. De andere gaan terug naar twee sets, en daarna vallen er hele oefeningen af. Bij de oefening staat wat wegviel.' },
      { head: 'Alleen vandaag', text: 'je planning en je logboek blijven zoals ze zijn.' },
    ],
  },
  'forge-niet-past': {
    title: 'Als het niet past',
    lead: 'Soms passen je grens bij Hoogstens per krachttraining en het minimum per spier niet samen. Hier kies je wat voorgaat.',
    points: [
      { head: 'Tijd gaat voor', text: 'het advies: je grens blijft. Past het anders niet, dan mag een spier deze week onder zijn minimum en zie je welke.' },
      { head: 'Minimum gaat voor', text: 'elke spier houdt zijn minimum aan sets per week. De training mag dan langer duren dan je grens.' },
      { head: 'Alleen bij Slim', text: 'bij Vast houden de zwaarste oefeningen altijd al hun sets, en speelt dit niet.' },
    ],
  },
};
