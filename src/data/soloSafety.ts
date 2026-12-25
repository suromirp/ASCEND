// What to do after an accident when you are alone on the way, short and with a source. The full explanation is in the
// Kennisbank, "Als het misgaat".

import { trekDaysText } from '../text/trekDays';
import type { StageRoute } from '../models/routePlan';

const ALARM_STEPS: string[] = [
  'Bel 112. Dat werkt in heel Frankrijk, ook als jouw aanbieder geen bereik heeft: een noodoproep gaat over elk netwerk dat je telefoon ziet. In de bergen komt de oproep meestal bij de PGHM (de bergeenheid van de gendarmerie) of de CRS-bergredders uit.',
  'Is het bereik te zwak voor een gesprek, stuur dan een sms naar 114. Dat nummer is bedoeld voor doven en slechthorenden, maar iedereen mag het gebruiken.',
  'Zeg waar je bent (coördinaten en de naam van de dichtstbijzijnde col of refuge), wat er gebeurde en hoeveel gewonden er zijn.',
  'Blijf bereikbaar. Na de eerste oproep stuurt de meldkamer vaak een link om je locatie te bepalen (Gendloc). Open die.',
  'Heb je een satellietcommunicator, druk dan op SOS. In een dal zonder bereik is dat het enige vangnet.',
  'Stuur daarna thuis een bericht, zodra dat kan.',
];

const ALARM_COST_NOTE =
  'Reddingen door de staat zijn in Frankrijk in principe gratis, maar een gemeente mag kosten verhalen bij duidelijke nalatigheid. Controleer of je reisverzekering bergredding en helikopter dekt.';

const NO_COVERAGE_NOTE =
  'Op de GR5 is mobiel bereik wisselvallig. In dalen zoals de Clarée voorbij Névache is er vrijwel niets. Reken op dagen zonder bereik.';

const ALARM_SOURCES: { label: string; url: string }[] = [
  { label: 'FFRandonnée, wandelen in zones zonder bereik', url: 'https://www.ffrandonnee.fr/randonner-en-zone-blanche' },
  { label: 'OVO Network, noodnummers in de Franse Alpen', url: 'https://www.ovonetwork.com/blog/emergency-numbers-french-alps/' },
  { label: 'Banque des Territoires, facturering van bergredding', url: 'https://www.banquedesterritoires.fr/le-ministre-jean-didier-berger-entrouvre-la-porte-de-la-facturation-du-secours-en-montagne' },
];

const ALARM_REPORT = 'Onderzoek "Noodhulp via satelliet op de GR5", oktober 2026';

interface AlarmCard {
  reach: string;
  smsReach: string;
  steps: string[];
  noCoverage: string;
  cost: string;
  report?: string;
  sources: { label: string; url: string }[];
}

const own = trekDaysText.solo;

/** On the GR5 the French services and valleys by name; on another route only what holds in every country it may cross. */
export const ALARM: Record<StageRoute, AlarmCard> = {
  gr5: {
    reach: own.reachFrance,
    smsReach: own.smsReachFrance,
    steps: ALARM_STEPS,
    noCoverage: NO_COVERAGE_NOTE,
    cost: ALARM_COST_NOTE,
    report: ALARM_REPORT,
    sources: ALARM_SOURCES,
  },
  own: {
    reach: own.reach,
    smsReach: own.smsReach,
    steps: own.steps,
    noCoverage: own.noCoverage,
    cost: own.cost,
    sources: [
      { label: own.source112, url: 'https://www.government.nl/faq/emergency-number-112/can-i-also-call-112-from-abroad' },
      { label: own.source114, url: 'https://www.ovonetwork.com/blog/emergency-numbers-french-alps/' },
    ],
  },
};
