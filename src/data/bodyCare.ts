// What to do about a sore spot and how to prevent it, per kind of spot on the figure. The texts promise nothing: "kan
// helpen" or "verkleint de kans", never "voorkomt". Where no evidence was found the text says so. General advice, not
// a diagnosis.

interface CareExercise {
  name: string;
  /** "3 × 8 per been": how often or how long. */
  dose: string;
  note?: string;
}

export interface BodyCare {
  whenSore: string[];
  /** Reasons for a physiotherapist, as the part of a sentence after "Naar een fysio of je huisarts bij:". */
  physio: string[];
  /** What cannot wait: a full sentence, for a doctor or 112. */
  direct?: string;
  prevention: {
    intro: string;
    exercises: CareExercise[];
    /** What it rests on, with the strength of the evidence. */
    basis: string;
  };
}

/** For every spot. */
export const GENERAL_RED_FLAGS = [
  'een flinke zwelling',
  'de plek niet kunnen belasten',
  'pijn die je ’s nachts wakker houdt of ook in rust blijft',
  'klachten die na een tot twee weken niet minder worden',
  'een plek die rood en warm is met koorts erbij (dan naar je huisarts)',
];

/** The same three levels as a stored complaint (models/injury.ts). */
export const SEVERITY_CHOICES = [
  { value: 'licht', label: 'Licht', line: 'Je merkt het, maar het hindert niet.' },
  { value: 'matig', label: 'Matig', line: 'Het hindert bij sporten of lopen.' },
  { value: 'ernstig', label: 'Ernstig', line: 'Het hindert ook in het gewone leven.' },
] as const;

const KNAPIK = 'Roeien en optrekken kunnen helpen bij rugzakdragen (Knapik e.a. 2012, bewijs: matig, in het onderzoek “Aanvullend onderzoek GR5 voorbereiding”).';
const TRUNK = 'Rompoefeningen horen bij de krachtoefeningen voor de GR5 in het onderzoek “Aanvullend onderzoek GR5 voorbereiding” (bewijs: expert).';
const NOTHING_SPECIFIC = 'Voor deze plek staat in het onderzoek achter ASCEND niets apart. Dit is een rustige, algemene aanpak. Krachttraining verlaagde over sporten heen het aantal blessures (Lauersen e.a. 2014, bewijs: matig tot sterk).';

export const BODY_CARE: Record<string, BodyCare> = {
  nek: {
    whenSore: [
      'Een stijve nek komt vaak van een zware rugzak, een slechte slaaphouding of lang naar beneden kijken. Beweeg rustig, draai en buig binnen wat zonder pijn gaat.',
      'Vermijd grote, snelle nekrollen. Warmte en lichte beweging kunnen vaak meer helpen dan stilhouden.',
    ],
    physio: ['pijn met tintelen of minder kracht in de arm'],
    direct: 'Duizeligheid of dubbelzien bij nekpijn: ga dezelfde dag naar je huisarts, en bel 112 als er uitval bij komt, zoals een scheve mond of een arm die niet meer meewerkt.',
    prevention: {
      intro: 'Een sterke bovenrug en sterke schouderbladen kunnen werk van de nek overnemen. Twee keer per week is genoeg.',
      exercises: [
        { name: 'Kin intrekken met vasthouden', dose: '2 × 8, 5 seconden vast', note: 'Lang in je nek, kin recht naar achter' },
        { name: 'Roeien met een elastiek', dose: '3 × 10', note: 'Schouderbladen rustig naar elkaar' },
        { name: 'Schouderbladen naar achter en omlaag', dose: '2 × 12', note: 'Zonder je schouders op te trekken' },
      ],
      basis: `${KNAPIK} ${NOTHING_SPECIFIC}`,
    },
  },
  schouder: {
    whenSore: [
      'Een zeurende schouder komt vaak door drukken, trekken of een gespannen nek en bovenrug. Doe een paar dagen minder drukwerk en kies bij oefeningen een lichtere variant of een andere oefening.',
      'Blijf rustig bewegen binnen wat zonder pijn gaat. Forceer niets boven schouderhoogte.',
      'Draag je een rugzak: stel de heupband en de schouderbanden opnieuw af.',
    ],
    physio: ['een val of klap op de schouder', 'een arm die slap of tintelend aanvoelt'],
    prevention: {
      intro: 'Sterke schouderbladen en een sterke rug kunnen een rugzak makkelijker dragen. Twee keer per week.',
      exercises: [
        { name: 'Roeien met een elastiek of gewicht', dose: '3 × 10', note: 'Rustig terug, niet zwaaien' },
        { name: 'Buitenwaartse rotatie met een elastiek', dose: '2 × 12 per kant', note: 'Elleboog tegen je zij' },
        { name: 'Scapular wall slides', dose: '2 × 10', note: 'Rug en onderarmen tegen de muur' },
      ],
      basis: `${KNAPIK} De buitenwaartse rotatie is afgeleid van gangbare praktijk en niet apart onderzocht.`,
    },
  },
  borst: {
    whenSore: [
      'Een strakke of pijnlijke borstspier komt vaak van veel drukken of van een rugzak die je naar voren trekt. Rek rustig en doe een paar dagen minder drukwerk.',
    ],
    physio: [],
    direct: 'Pijn op de borst die niet bij een beweging hoort, of met benauwdheid of uitstraling naar arm of kaak: bel direct je huisarts of 112.',
    prevention: {
      intro: 'Houd trekken en duwen in balans. Twee keer per week.',
      exercises: [
        { name: 'Roeien met een elastiek', dose: '3 × 10' },
        { name: 'Opdrukken schuin tegen een tafel', dose: '3 × 8', note: 'Lijf in een rechte lijn' },
        { name: 'Face pull met een elastiek', dose: '2 × 12', note: 'Naar je gezicht, ellebogen hoog' },
      ],
      basis: `${KNAPIK} ${NOTHING_SPECIFIC}`,
    },
  },
  buik: {
    whenSore: [
      'Een strakke of pijnlijke buik- of zijspier na draaien of dragen is meestal overbelasting. Beweeg rustig en vermijd een paar dagen zwaar draaien.',
    ],
    physio: [],
    direct: 'Buikpijn met koorts of misselijkheid hoort niet bij een spier: laat het dezelfde dag door je huisarts bekijken, geen fysio.',
    prevention: {
      intro: 'Een stevige romp kan je rug en heupen helpen bij een zware rugzak. Twee tot drie keer per week.',
      exercises: [
        { name: 'Onderarmsteun (plank)', dose: '3 × 30 seconden', note: 'Billen niet omhoog, niet inzakken' },
        { name: 'Suitcase carry', dose: '3 × 20 meter per kant', note: 'Een gewicht in één hand, rechtop blijven' },
        { name: 'Pallof press', dose: '2 × 10 per kant', note: 'Met een elastiek, niet laten draaien' },
      ],
      basis: TRUNK,
    },
  },
  onderarm: {
    whenSore: [
      'Pijn in pols of onderarm door veel pakken, typen of wandelstokken komt vaak door overbelaste pezen. Geef het een paar dagen rust van zwaar grijpen.',
      'Beweeg de pols rustig door de dag heen. Stilhouden maakt het meestal niet beter.',
    ],
    physio: ['tintelen of een doof gevoel in de vingers dat blijft'],
    prevention: {
      intro: 'Opbouwen met weinig gewicht en veel rust ertussen. Twee keer per week.',
      exercises: [
        { name: 'Polscurl met een licht gewicht', dose: '2 × 15', note: 'Onderarm op een tafel, rustig' },
        { name: 'Omgekeerde polscurl', dose: '2 × 15', note: 'Met een nog lichter gewicht' },
        { name: 'Een handdoek of flesje knijpen', dose: '2 × 20 seconden' },
      ],
      basis: NOTHING_SPECIFIC,
    },
  },
  heup: {
    whenSore: [
      'Een strakke heup of lies na lange dagen met een rugzak komt vaak van gespannen heupbuigers. Beweeg rustig en vermijd een paar dagen forse stappen en snel bergaf.',
      'Pijn in de lies die erger wordt terwijl je loopt is een uitzondering: stop dan met lopen.',
    ],
    physio: ['pijn in de lies of heup die erger wordt als je doorloopt (dat kan het bot zijn)'],
    prevention: {
      intro: 'Sterke heupspieren kunnen je knie en bekken rustig houden. Twee keer per week.',
      exercises: [
        { name: 'Heup zijwaarts heffen', dose: '2 × 12 per kant', note: 'Op je zij, tenen naar voren' },
        { name: 'Step-up op een tree', dose: '3 × 8 per been', note: 'Later met een rugzak' },
        { name: 'Bilbrug', dose: '3 × 12', note: 'Boven even aanspannen' },
      ],
      basis: 'Heupabductie en step-ups horen bij de krachtoefeningen voor de GR5 in het onderzoek “Aanvullend onderzoek GR5 voorbereiding” (bewijs: expert). Heupkracht bij kniepijn voorin: bewijs matig, als behandeling. De bilbrug is afgeleid.',
    },
  },
  dij: {
    whenSore: [
      'Een pijnlijke voorkant van de dij na bergaf of zware benen is meestal spierpijn. Rustig lopen of fietsen mag, doe 1 tot 2 dagen geen harde training.',
      'Spierpijn zit breed in de spier en zakt als je warm bent. Pijn op één punt, of pijn die erger wordt als je doorgaat, is iets anders.',
    ],
    physio: ['plotselinge scherpe pijn met een knap of een blauwe plek'],
    prevention: {
      intro: 'Sterkere bovenbenen kunnen het dalen beter opvangen. Eén tot twee keer per week, langzaam zakkend.',
      exercises: [
        { name: 'Step-down van een lage trede', dose: '3 × 8 per been', note: 'Zak in 3 tot 4 seconden' },
        { name: 'Langzaam zakkende squat', dose: '3 × 8', note: 'Omhoog in 1, omlaag in 3 seconden' },
        { name: 'Split squat', dose: '3 × 6 per been', note: 'Rechtop, knie boven je voet' },
      ],
      basis: 'Step-downs en langzaam zakken zijn de beste vervanger voor afdalen (het onderzoek “Aanvullend onderzoek GR5 voorbereiding”, bewijs: expert). Echte afdalingen blijven de best onderbouwde prikkel.',
    },
  },
  knie: {
    whenSore: [
      'Pijn rond de knieschijf na veel dalen is meestal overbelasting. Doe een paar dagen minder trap en afdalen. Fietsen en vlak wandelen gaan vaak wel.',
      'Houd de pijn tijdens het bewegen op 2 van 10 of lager en kijk de ochtend erna. Is het dan erger dan gisteren, dan was het te veel.',
    ],
    physio: ['een knie die op slot slaat, doorzakt of snel dik wordt'],
    prevention: {
      intro: 'Sterkere bovenbenen en heupen kunnen het dalen beter opvangen. Twee keer per week, rustig opbouwen.',
      exercises: [
        { name: 'Step-down van een lage trede', dose: '3 × 8 per been', note: 'Zak in 3 tot 4 seconden, knie boven je tweede teen' },
        { name: 'Langzaam zakkende squat', dose: '3 × 8' },
        { name: 'Heup zijwaarts heffen', dose: '2 × 12 per kant' },
      ],
      basis: 'Langzaam zakken en step-downs: het onderzoek “Aanvullend onderzoek GR5 voorbereiding” (bewijs: expert voor afdalen). Heupkracht naast kniewerk kan helpen bij pijn voorin de knie (JOSPT 2018, bewijs: matig, als behandeling en niet als voorkomen).',
    },
  },
  scheen: {
    whenSore: [
      'Pijn verdeeld over 5 cm of meer langs de binnenkant van het scheenbeen past bij overbelasting. Loop een paar dagen rustiger op zacht terrein en bouw daarna langzaam weer op.',
      'Pijn op één puntje op het bot is iets anders: stop dan met lopen op die plek.',
    ],
    physio: ['pijn op één plekje op het bot die erger wordt (dat kan een stressreactie zijn)'],
    prevention: {
      intro: 'Sterke kuiten, voeten en scheenspieren kunnen de landing helpen dragen. Twee keer per week.',
      exercises: [
        { name: 'Tenen omhoog (tibialis raise)', dose: '2 × 15', note: 'Hakken tegen de muur' },
        { name: 'Eenbenige kuitheffing', dose: '3 × 12 per been', note: 'Langzaam omlaag' },
        { name: 'Korte-voetoefening', dose: '10 minuten, 2 tot 3 keer per week', note: 'Trek je voorvoet naar je hiel zonder je tenen te buigen' },
      ],
      basis: 'Voetspiertraining maakte recreatieve lopers 2,4 keer minder vatbaar voor een loopblessure, in één onderzoek (Taddei e.a. 2020, bewijs: matig). De rest is afgeleid uit de krachtoefeningen voor de GR5 in het onderzoek “Aanvullend onderzoek GR5 voorbereiding”.',
    },
  },
  enkel: {
    whenSore: [
      'Een enkel die dik of gevoelig is na omslaan: beweeg de eerste dagen rustig en belast zolang het zonder scherpe pijn gaat.',
      'Pijn onderin de voet, vooral bij de eerste stappen, komt vaak van overbelasting. Rek de kuit en rol de voet rustig uit.',
    ],
    physio: ['een enkel die instabiel voelt of steeds omslaat'],
    prevention: {
      intro: 'Balans en sterke voeten kunnen je enkels stabieler maken. Twee tot drie keer per week.',
      exercises: [
        { name: 'Op één been staan', dose: '3 × 30 seconden per been', note: 'Daarna met je ogen dicht' },
        { name: 'Eenbenige kuitheffing', dose: '3 × 12 per been' },
        { name: 'Korte-voetoefening', dose: '10 minuten, 2 tot 3 keer per week' },
      ],
      basis: 'Evenwichtstraining verlaagde het aantal blessures over sporten heen (Lauersen e.a. 2014, bewijs: matig tot sterk). Voetspiertraining: Taddei e.a. 2020 (bewijs: matig, één onderzoek).',
    },
  },
  bovenrug: {
    whenSore: [
      'Een stijve bovenrug en schouders na een zware rugzak komt vaak door de druk op de schouderbanden. Stel de rugzak hoger af en verdeel het gewicht over je heupen.',
      'Beweeg vaak: rustig rollen en draaien kan meestal meer helpen dan stilzitten.',
    ],
    physio: ['pijn tussen de schouderbladen die uitstraalt naar de arm met tintelen'],
    direct: 'Pijn tussen de schouderbladen met benauwdheid: bel direct je huisarts of 112.',
    prevention: {
      intro: 'Een sterke bovenrug kan een rugzak makkelijker dragen. Twee keer per week.',
      exercises: [
        { name: 'Roeien met een elastiek of gewicht', dose: '3 × 10' },
        { name: 'Scapular wall slides', dose: '2 × 10' },
        { name: 'Rugstrekken liggend', dose: '2 × 10', note: 'Rustig omhoog, niet in je nek hangen' },
      ],
      basis: KNAPIK,
    },
  },
  onderrug: {
    whenSore: [
      'Een stijve of zeurende onderrug door een zware rugzak of lang zitten is meestal niet gevaarlijk. Blijf rustig bewegen en vermijd een dag of twee zwaar tillen.',
      'Rust houden helpt zelden. Rustig lopen en bewegen kan meestal meer helpen.',
    ],
    physio: [],
    direct: 'Een doof gevoel rond je zitvlak of liezen, moeite met plassen of een been dat zwakker wordt: ga dezelfde dag naar een huisarts of de spoedpost.',
    prevention: {
      intro: 'Een stevige romp en sterke billen en hamstrings kunnen je rug ontlasten. Twee keer per week.',
      exercises: [
        { name: 'Vogelhond (bird dog)', dose: '3 × 8 per kant', note: 'Rug vlak, rustig wisselen' },
        { name: 'Onderarmsteun (plank)', dose: '3 × 30 seconden' },
        { name: 'Romeense deadlift met licht gewicht', dose: '3 × 8', note: 'Heupen naar achter, rug lang' },
      ],
      basis: `${TRUNK} Bij militairen zit de rug op de tweede plaats van de blessures met een zware rugzak (Orr e.a. 2021).`,
    },
  },
  bil: {
    whenSore: [
      'Pijn diep in de bil, soms met uitstraling naar de achterkant van het been, komt vaak van een gespannen piriformis of bilspier. Doe een paar dagen rustiger aan en rek zacht.',
    ],
    physio: ['uitstraling met een doof gevoel of minder kracht in het been'],
    prevention: {
      intro: 'Sterke billen kunnen werk van je rug en knieën overnemen. Twee keer per week.',
      exercises: [
        { name: 'Bilbrug', dose: '3 × 12', note: 'Boven even aanspannen' },
        { name: 'Romeense deadlift met licht gewicht', dose: '3 × 8' },
        { name: 'Heup zijwaarts heffen', dose: '2 × 12 per kant' },
      ],
      basis: 'Romeense deadlift en heupabductie horen bij de krachtoefeningen voor de GR5 in het onderzoek “Aanvullend onderzoek GR5 voorbereiding” (bewijs: matig en expert). De bilbrug is afgeleid.',
    },
  },
  hamstring: {
    whenSore: [
      'Een hamstring die tijdens het lopen steeds strakker wordt is geen spierpijn: stop dan met die training.',
      'Spierpijn achter in het bovenbeen na een zware dag mag je rustig weglopen. Houd het tempo laag en doe geen sprints.',
    ],
    physio: ['plotselinge scherpe pijn met een knap of een blauwe plek achter in het bovenbeen'],
    prevention: {
      intro: 'Sterke hamstrings kunnen de kans op een scheur verkleinen. Twee keer per week, met een klein volume.',
      exercises: [
        { name: 'Nordic curl', dose: '2 × 4, 2 keer per week', note: 'Zo langzaam mogelijk voorover, met hulp van je handen' },
        { name: 'Romeense deadlift', dose: '3 × 8' },
        { name: 'Bilbrug', dose: '3 × 12' },
      ],
      basis: 'De Nordic curl halveerde hamstringblessures bijna. Dat bewijs komt uit teamsporten met sprints (van Dyk e.a. 2019, bewijs: sterk daar). Voor wandelaars en lopers is het niet apart onderzocht.',
    },
  },
  kuit: {
    whenSore: [
      'Een zeurende kuit na veel klimmen of lopen is meestal vermoeidheid. Rustig lopen mag, rek na afloop en loop een paar dagen minder bergop.',
      'Een plotselinge scherpe pijn, alsof je getrapt wordt, of een knap is geen spierpijn.',
    ],
    physio: ['een plotselinge scherpe pijn of een knap in de kuit'],
    direct: 'Een dikke, warme en pijnlijke kuit, vooral aan één kant en zonder duidelijke oorzaak, laat je dezelfde dag door je huisarts bekijken.',
    prevention: {
      intro: 'Sterke kuiten kunnen veel van de stappen opvangen. Twee keer per week.',
      exercises: [
        { name: 'Eenbenige kuitheffing, knie gestrekt', dose: '3 × 12 per been', note: 'Langzaam omlaag' },
        { name: 'Kuitheffing met gebogen knie', dose: '3 × 10 per been', note: 'Voor de diepe kuitspier' },
        { name: 'Tenen omhoog (tibialis raise)', dose: '2 × 15' },
      ],
      basis: 'Eenbenige kuitheffingen horen bij de krachtoefeningen voor de GR5 in het onderzoek “Aanvullend onderzoek GR5 voorbereiding” (bewijs: expert). Normen voor aantallen komen van coaches en zijn niet bewezen (bewijs: zwak).',
    },
  },
  achilles: {
    whenSore: [
      'Stijfheid of pijn in de pees, vooral bij de eerste stappen ’s ochtends, wijst op een overbelaste pees. Het kan wegwarmen en toch te veel zijn geweest.',
      'Houd de pijn tijdens het bewegen op 2 van 10 of lager en kijk de ochtend erna. Is het dan erger dan normaal, dan was het te veel.',
    ],
    physio: [],
    direct: 'Een klap of knap achter in de enkel, of niet meer op je tenen kunnen staan: laat het dezelfde dag door je huisarts bekijken.',
    prevention: {
      intro: 'Een pees kan wennen aan belasting als je langzaam opbouwt. Twee tot drie keer per week.',
      exercises: [
        { name: 'Kuitheffing, langzaam omlaag', dose: '3 × 12 per been', note: 'In 3 seconden zakken' },
        { name: 'Kuitheffing met gebogen knie', dose: '3 × 10 per been' },
        { name: 'Korte-voetoefening', dose: '10 minuten, 2 tot 3 keer per week' },
      ],
      basis: 'Het pijnmodel van Silbernagel en Thomeé: bewijs matig voor de achillespees. Voetspiertraining: Taddei e.a. 2020 (bewijs: matig, één onderzoek).',
    },
  },
};
