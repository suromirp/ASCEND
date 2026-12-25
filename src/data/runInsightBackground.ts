// The background behind the sheet "Waarom" of the running insight. The full sources are in data/researchSources.ts.
// "Eigen aanname" is a limit the app proposes without a source.

import type { InsightTopic } from '../engine/running/runComparison';

export interface BackgroundPart {
  heading: string;
  text: string;
  /** How strong it is: "sterk", "matig", "zwak", "expertopinie", "afgeleid" or "eigen aanname". */
  evidence: string;
  sources: string[];
}

const HEART: BackgroundPart = {
  heading: 'Waarom hartslag bij vast tempo',
  text: 'Hartslag bij een vast rustig tempo is de betrouwbaarste hartslagmaat, met ongeveer 3 procent schommeling per dag. Daarom gaat de vergelijking alleen met je eigen eerdere loopjes van dezelfde soort en hartslagzone en bij vergelijkbaar weer. Een echte verbetering is ongeveer 1 tot 2 procent per maand, dus na één loop staat er alleen iets bij een groot verschil.',
  evidence: 'Bewijs: matig',
  sources: ['Buchheit 2014', 'Nuuttila e.a. 2022', 'Vesterinen e.a. 2014', 'Muñoz e.a. 2014'],
};

const LEGS: BackgroundPart = {
  heading: 'Waarom je benen in de weg zitten',
  text: 'Na bergaf hardlopen kost hetzelfde tempo tot drie dagen later 4 tot 7 procent meer zuurstof. Moe-van-dalen benen maken je efficiëntiecijfer dus slechter zonder dat je minder fit bent. Daarom tellen alleen loopjes mee waarvoor je benen uitgerust waren, met een melding als ze dat niet waren.',
  evidence: 'Bewijs: matig',
  sources: ['Bontemps e.a. 2020', 'Vernillo e.a. 2017'],
};

const DRIFT: BackgroundPart = {
  heading: 'Wat drift is en wat die 5 procent wel en niet is',
  text: 'Drift is hoeveel je snelheid per hartslag zakt van de eerste naar de tweede helft. Een coach noemt onder 5 procent goed en boven 10 te zwaar, maar dat is een richtlijn, geen gemeten grens. Drift reageert traag op training en verschilt sterk per persoon, dus de vergelijking is met je eigen lange dagen. Een GR5-dag is zo\'n lange inspanning.',
  evidence: 'Bewijs: expertopinie voor de percentages, matig voor het begrip durability',
  sources: ['TrainingPeaks, aerobe uithouding en decoupling', 'Matomäki e.a. 2023', 'Maunder e.a. 2021'],
};

const CLIMB: BackgroundPart = {
  heading: 'Waarom alleen dezelfde helling en dezelfde rugzak',
  text: 'Energie per hoogtemeter hangt af van de helling en wat je draagt, en is het laagst rond 20 tot 30 procent helling. Daarom gaat de vergelijking van klimmen alleen binnen een hellingklasse en met een rugzak binnen 2 kg. Sneller klimmen telt als je hartslag niet duidelijk hoger lag, even snel als hij duidelijk lager lag. De grenzen van 8 procent en 4 of 5 slagen zijn eigen aannames.',
  evidence: 'Bewijs: sterk voor het principe (Minetti), eigen aanname voor de drempels',
  sources: ['Minetti e.a. 2002'],
};

const DESCENT: BackgroundPart = {
  heading: 'Waarom bergaf alleen feiten zijn',
  text: 'Dalen kost je benen op een bergdag het meest, en je hartslag ziet dat niet: het zit in je bovenbenen. Er is geen gevalideerde maat voor beheerst dalen, dus staan er bij bergaf alleen feiten. Zakt je snelheid in het laatste derde van een daling met 15 procent of meer terwijl je hartslag niet stijgt, dan past dat bij vermoeide benen.',
  evidence: 'Bewijs: matig voor de oorzaak, eigen aanname voor de 15 procent',
  sources: ['Vernillo e.a. 2017', 'Bontemps e.a. 2020'],
};

const FORM: BackgroundPart = {
  heading: 'Waarom pas en vorm binnen één loop',
  text: 'Als je moe wordt, wordt bij hetzelfde tempo je grondcontact langer en je pas korter. Dat verschilt sterk per persoon, dus de vergelijking is tussen het eerste en laatste derde van dezelfde loop. De grenzen (5 procent langer contact, 4 procent kortere pas, 3 stappen per minuut minder, twee tegelijk of één dubbel zo sterk) zijn eigen aannames.',
  evidence: 'Bewijs: matig tot zwak, eigen aanname voor de drempels',
  sources: ['Zandbergen e.a. 2023', 'Miqueleiz e.a. 2025', 'Cabrera-Linares e.a. 2025', 'Zhang e.a. 2025'],
};

export const RUN_INSIGHT_BACKGROUND: Record<InsightTopic, BackgroundPart[]> = {
  efficiency: [HEART, LEGS],
  drift: [DRIFT, LEGS],
  climb: [CLIMB, LEGS],
  descent: [DESCENT],
  form: [FORM],
};
