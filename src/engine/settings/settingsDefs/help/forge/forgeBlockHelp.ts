// Explanations for forgeBlockDefs.ts.

import { blockVarietyText } from '../../../../../text/blockVariety';
import { lightWeekText } from '../../../../../text/lightWeek';
import { strengthStartText } from '../../../../../text/strengthStart';
import type { SettingsHelp } from '../../../../../data/settingsHelp';
import { SPARE_LEGS_NOTE } from '../../forge/forgeBlockDefs';

export const FORGE_BLOCK_HELP: Record<string, SettingsHelp> = {
  'forge-leren': {
    title: 'Gewichten van toestellen',
    lead: 'Bij een toestel of kabel met een gewichtstapel kies je hoe streng de voorgestelde gewichten zijn.',
    points: [
      { head: 'Geleerd en geschat', text: 'Forge onthoudt wat je op het toestel pakte en vult aan met de stap die je er zag, of die van je sportschool. Er kan dus een gewicht tussen zitten dat het toestel niet heeft.' },
      { head: 'Alleen wat je gebruikte', text: 'nooit een gewicht dat je er nog niet pakte. Kan het zwaarder, dan gaan de herhalingen omhoog en kies je zelf het volgende gewicht. Zonder gebruikte gewichten gelden de stappen van je profiel.' },
      { head: 'Stappen van je profiel', text: 'de stap van Kabels en toestellen. Een eigen lijst per toestel gaat altijd voor.' },
    ],
  },
  'forge-plekken': {
    title: 'Plekken voor nadruk',
    lead: 'In je krachtblok zet je spiergroepen op Onderhouden, Normaal of Meer. Meer kost ruimte, dus het aantal plekken is beperkt.',
    points: [
      { head: 'Automatisch', text: 'het advies: uit je aantal trainingen en je tijd, hoogstens drie, en hoogstens een minder dan je aantal trainingen.' },
      { head: 'Een vast getal', text: 'zoveel groepen mogen op Meer, zonder bovengrens. Past het niet in je week, dan zakt eerst de rest. Minder nadruk bij veel lopen geldt dan niet.' },
      { head: 'Benen en bil', text: 'samen op Meer tellen als een plek.' },
    ],
  },
  'forge-sets-per-training': {
    title: 'Sets per training',
    lead: 'Zoveel sets zet een nieuw krachtblok hoogstens klaar in een training van een uur, geteld zoals je ze doet: een set is een set, ook als hij twee spieren raakt.',
    points: [
      { head: '16', text: 'het advies: wat met gewone pauzes in een uur past. Op 16 krijg je dus trainingen van 16 sets in een uur.' },
      { head: 'Andere duur', text: '45 en 75 minuten tellen naar verhouding.' },
      { head: 'Niet opvullen', text: 'blijft er ruimte over, dan vult Forge die niet op. Past het weekdoel niet, dan zegt het voorbeeld dat meer niet past.' },
      { head: 'Minuten en duur', text: 'de minuten die je kiest zijn een plafond. De duur van de training is wat het plan kost, een schatting. Alleen nieuwe blokken rekenen zo; een blok dat loopt blijft zoals het is.' },
    ],
  },
  'forge-benen-sparen': {
    title: 'Benen sparen bij veel lopen',
    lead: SPARE_LEGS_NOTE,
    points: [
      { head: 'Waarom', text: 'zware benen in de sportschool en zware loopdagen vechten om hetzelfde herstel.' },
      { head: 'Uit', text: 'benen en bil mogen ook dan op Meer. Bij drie of meer zware loopdagen blijven ze wel begrensd.' },
    ],
  },
  'forge-lichte-week': {
    title: 'Lichte week',
    lead: 'Een week met minder sets om te herstellen. Aan het eind van een blok van 6 of 8 weken stelt de app voor zo te beginnen.',
    points: [
      { head: 'Hoe', text: 'zelfde gewicht, minder sets, en bij elke set 2 herhalingen meer over.' },
      { head: 'Beginner', text: 'dan staat de keuze in het voorstel standaard uit.' },
      { head: 'Uit', text: 'de app stelt nooit een lichte week voor.' },
    ],
  },
  'forge-lichte-week-max': {
    title: 'Hoogstens zoveel weken ertussen',
    lead: 'Loopt je blok langer door en had je zo lang geen lichte week, dan stelt de app er een voor.',
    points: [
      { head: '8 weken', text: 'het advies, gelijk aan een blok.' },
      { head: 'Liever niet', text: 'dan vraagt de app het vier weken niet opnieuw.' },
    ],
  },
  'forge-lichte-week-plan': {
    title: lightWeekText.setting.title,
    lead: lightWeekText.setting.note,
    points: [
      { head: lightWeekText.setting.howHead, text: lightWeekText.setting.how },
      { head: lightWeekText.setting.skipHead, text: lightWeekText.setting.skip },
      { head: lightWeekText.setting.offHead, text: lightWeekText.setting.off },
    ],
  },
  'forge-lichte-week-sets': {
    title: 'Hoeveel lichter',
    lead: 'Welk deel van je sets je in een lichte week doet, per oefening naar boven afgerond en minstens 1.',
    points: [
      { head: 'De helft', text: 'het advies.' },
      { head: 'Gewicht', text: 'blijft gelijk; je houdt 2 herhalingen meer over.' },
    ],
  },
  'forge-rustig-terug': {
    title: 'Minder sets na een pauze',
    lead: 'Trainde je een tijd geen kracht, dan stelt de app voor rustig terug te beginnen: een week de helft van je sets, een week driekwart, daarna je gewone blok.',
    points: [
      { head: 'Gewicht', text: 'dat regelt Na een pauze lichter beginnen. Dit gaat alleen over het aantal sets.' },
      { head: 'Niveau', text: 'je niveau en je mijlpalen blijven zoals ze zijn.' },
      { head: 'Uit', text: 'de app stelt na een pauze geen minder sets voor.' },
    ],
  },
  'forge-afwisseling': {
    title: blockVarietyText.setting.title,
    lead: blockVarietyText.setting.lead,
    points: [
      { head: blockVarietyText.setting.staysHead, text: blockVarietyText.setting.stays },
      { head: blockVarietyText.setting.setsHead, text: blockVarietyText.setting.sets },
      { head: blockVarietyText.setting.offHead, text: blockVarietyText.setting.off },
    ],
  },
  'forge-opbouw': {
    title: 'Rustig opbouwen bij een nieuw blok',
    lead: 'Een nieuw blok begint bij wat je de laatste vier weken echt deed, per spier. Elke week komt er hooguit een stukje bij, tot het volle volume van je blok.',
    points: [
      { head: 'Akkoord', text: 'je kiest het in het overzicht van je blok: Rustig opbouwen of Meteen vol.' },
      { head: 'Echt gedaan', text: 'de stap rekent op wat je de week ervoor deed, nooit op wat er stond.' },
      { head: 'Minimum', text: 'tijdens de opbouw geldt het minimum van 4 sets per spier niet.' },
      { head: 'Deze week vol', text: 'boven de training tik je Deze week volle volume; dat geldt alleen die week.' },
      { head: 'Lopend blok', text: 'deed je drie weken met krachttrainingen minder dan 70 procent van je sets, dan stelt Forge Opbouw starten voor, of tijdens de opbouw Vastzetten. Altijd met Akkoord, hoogstens eens per vier weken. Wat het plan zelf weghaalde telt niet als minder.' },
      { head: 'Uit', text: 'elk blok begint meteen op het volle volume, en Forge stelt niets voor.' },
    ],
  },
  'forge-opbouw-stap': {
    title: 'Hoeveel erbij per week',
    lead: 'Tijdens de opbouw groeit een spier per week hooguit zoveel, of 1 set als dat meer is, en een training hooguit zoveel, of 2 sets als dat meer is. Het advies is 20 procent.',
    points: [
      { head: '20 procent', text: 'het advies: snel genoeg om binnen een blok vol te zitten, rustig genoeg voor je pezen.' },
      { head: '10 procent', text: 'voor wie vaak stijf of moe is; de opbouw duurt dan langer.' },
    ],
  },
  'forge-rustig-terug-dagen': {
    title: 'Na hoeveel dagen',
    lead: 'Na zoveel dagen zonder krachttraining stelt de app minder sets voor. Het advies is 4 weken.',
    points: [
      { head: '4 weken', text: 'het advies: tot dan verlies je weinig kracht.' },
      { head: 'Liever niet', text: 'dan vraagt de app het pas na een volgende pauze opnieuw.' },
    ],
  },
  'forge-minder-nadruk': {
    title: 'Minder nadruk bij veel lopen',
    lead: 'Aan: bij drie of meer zware loopdagen in de week een plek minder voor Meer.',
    points: [
      { head: 'Uit', text: 'het advies: lopen telt niet mee voor het aantal plekken.' },
      { head: 'Aan', text: 'voor wie veel loopt en de krachttraining wat lichter wil houden.' },
    ],
  },
  'forge-herhalingen-doel': {
    title: 'Herhalingen volgen je doel',
    lead: 'Vanaf je volgende Krachtblok passen de herhalingen bij je doel, bij trainingen die de app samenstelt.',
    points: [
      { head: 'Aan', text: 'het advies: maximale kracht krijgt minder herhalingen op de grote oefeningen, spiermassa 6 tot 15.' },
      { head: 'Uit', text: 'de vaste herhalingen van nu.' },
      { head: 'Je eigen trainingen', text: 'een training die je zelf maakte verandert niet.' },
    ],
  },
  'forge-niveau-stand': {
    title: 'Niveau bijhouden',
    lead: 'Je niveau wordt bijgehouden uit je trainingen en mijlpalen. Een nieuw blok rekent met je niveau van dat moment.',
    points: [
      { head: 'Eén niveau', text: 'het advies. Eén regel voor alles, zoals je het bij de start koos.' },
      { head: 'Per onderdeel', text: 'Bovenlichaam (rug, borst, schouders, armen) en Benen en bil, ook kuiten, houden elk hun eigen niveau bij, uit hun eigen trainingen en mijlpalen.' },
      { head: 'Romp', text: 'heeft geen eigen niveau. Daar verandert het niets.' },
      { head: 'Terug', text: 'zet je het terug op Eén niveau, dan geldt weer het niveau van daarvoor. Wat je per onderdeel koos blijft bewaard en doet dan niets.' },
      { head: 'Wanneer', text: 'een andere stand verandert je lopende blok en je planning niet.' },
    ],
  },
  'forge-rustig-begin': {
    title: strengthStartText.title,
    lead: strengthStartText.help.lead,
    points: [
      { head: strengthStartText.help.steps[0], text: strengthStartText.help.one },
      { head: strengthStartText.help.steps[1], text: strengthStartText.help.two },
      { head: strengthStartText.help.steps[2], text: strengthStartText.help.three },
      { head: strengthStartText.help.sourceHead, text: strengthStartText.help.source },
    ],
  },
  'forge-niveau': {
    title: 'Krachttraining ervaring',
    lead: 'Je niveau wordt bijgehouden uit je trainingen en mijlpalen. Een nieuw blok rekent met je niveau van dat moment.',
    points: [
      { head: 'Beginner, Gevorderd en Ervaren', text: 'je eigen inschatting, die je altijd kunt aanpassen.' },
      { head: 'Meegroeien', text: 'haal je een mijlpaal, dan stelt de app een hoger niveau voor. Zonder je Akkoord verandert er niets.' },
      { head: 'Beginner', text: 'rug, borst en benen krijgen in een nieuw blok een lager doel per week. Gevorderd en Ervaren rekenen hetzelfde.' },
      { head: 'Niet', text: 'je doel, je aantal trainingen en je gewichten blijven zoals ze zijn; een lopend blok houdt het niveau van zijn start.' },
    ],
  },
  'forge-inkorten': {
    title: 'Wat eerst weggaat',
    lead: 'Moet een training bij Slim korter, dan kiest Forge per set wat wegvalt. Elke set levert iets minder op dan de vorige.',
    points: [
      { head: 'Wat het minst oplevert', text: 'het advies: eerst wat boven het doel van een spier zit, daarna een set bij de spier die deze week al het meest krijgt. De eerste sets van een spier leveren het meest op.' },
      { head: 'Wie het volst zit', text: 'eerst een set bij de spier die naar verhouding van zijn doel het meest heeft.' },
      { head: 'Nooit stil', text: 'je doel blijft je doel. Dit kiest alleen welke set wegvalt als een training korter moet.' },
    ],
  },
};
