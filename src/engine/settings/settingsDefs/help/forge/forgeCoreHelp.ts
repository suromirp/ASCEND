// Explanations for forgeCoreDefs.ts.

import type { SettingsHelp } from '../../../../../data/settingsHelp';

export const FORGE_CORE_HELP: Record<string, SettingsHelp> = {
  forge: {
    title: 'Kracht meerekenen',
    lead: 'Forge rekent met je krachttrainingen en stelt per oefening voor wat je de volgende keer doet. Uit: je ziet alleen wat je deed.',
    points: [
      { head: 'Je krijgt', text: 'per oefening een voorstel voor de volgende keer.' },
      { head: 'Je planning', text: 'verandert er niet door.' },
    ],
  },
  'forge-volgorde': {
    title: 'Wat eerst omhoog',
    lead: 'Gaat een oefening goed, dan verhoogt Forge eerst dit. Het andere volgt als het bovenaan je bereik zit.',
    points: [
      { head: 'Alleen voorstellen', text: 'Forge stelt voor, jij beslist.' },
    ],
  },
  'forge-opwarmen': {
    title: 'Opwarmen',
    lead: 'Opwarmsets komen voor je eerste zware oefening van een lichaamsdeel. Nooit bij lichte gewichten, curls, schouderheffingen, beencurls, kuiten, romp en vooral eigen gewicht.',
    points: [
      { head: 'Eerste oefening', text: 'ongeveer 50% voor 8 en 80% voor 3 tot 4 van je werkgewicht. Slim rekent uit je geschatte kracht, Schema met vaste percentages.' },
      { head: 'Daarna', text: 'op warme spieren één aanloopset van 65 tot 70% voor 4 of 5, zoals een leg press na squats. Een oefening met één gewricht krijgt dan niets.' },
      { head: 'Per oefening', text: 'dan krijgt elke samengestelde oefening de volle opbouw. De rust erna staat op 90 of 60 seconden.' },
    ],
  },
};
