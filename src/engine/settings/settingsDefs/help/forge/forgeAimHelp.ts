// Explanations for forgeAimDefs.ts.

import type { SettingsHelp } from '../../../../../data/settingsHelp';

export const FORGE_AIM_HELP: Record<string, SettingsHelp> = {
  'forge-slim': {
    title: 'Slim of vast',
    lead: 'Heb je een grens bij Hoogstens per krachttraining, dan maakt Forge een te lange training korter. Hier kies je hoe.',
    points: [
      { head: 'Vast', text: 'het advies: eerst gaan sets van bijwerk en extra weg, de kern blijft.' },
      { head: 'Slim', text: 'eerst gaan sets weg van spieren die deze week al genoeg kregen. Elke oefening houdt minstens twee sets, een spier zakt niet onder zijn minimum als het past, en geen spier krijgt meer dan tien sets in één training. De korte versie houdt evenveel sets als zonder extra, en kiest ook op vulgraad welke.' },
      { head: 'Alleen vandaag', text: 'Forge kort alleen in binnen je eigen grens. Je planning en je logboek blijven zoals ze zijn.' },
    ],
  },
  'forge-doel': {
    title: 'Waar train je kracht voor',
    lead: 'Forge rekent met een aantal sets per spier per week, bij Slim en bij Vast. Je doel bepaalt hoeveel.',
    points: [
      { head: 'Hypertrofie (spieropbouw)', text: 'het advies: meer sets per spier, 6 tot 15 herhalingen.' },
      { head: 'Maximale kracht', text: 'zwaarder en minder herhalingen op de grote oefeningen, elke spier twee keer per week. Voor kracht tellen 2 tot 4 zware sets per oefening per week; wat daarboven komt is vooral groei.' },
      { head: 'Sterk voor de berg', text: 'benen, kuiten en romp voorop, de rest op peil, zodat er tijd en fris been overblijft voor lopen.' },
      { head: 'Algemene fitheid', text: 'alles een beetje, korte trainingen voor het hele lichaam.' },
    ],
  },
  'forge-soort': {
    title: 'Calisthenics per training',
    lead: 'Per krachttraining kies je kracht met gewicht, calisthenics met je eigen gewicht, of samen.',
    points: [
      { head: 'Calisthenics', text: 'duwen, optrekken en schouderdrukken gaan op hun ladder, elke ladder één keer. De rest en je benen blijven met gewicht.' },
      { head: 'Samen', text: 'van de plekken die een ladder kunnen worden blijft de eerste helft met gewicht, de rest gaat op een ladder.' },
      { head: 'Akkoord', text: 'eerst een voorstel, pas na Akkoord verandert er iets. Je ziet het als je de training weer opent. Je planning en je dagen blijven.' },
    ],
  },
  'forge-doorvoeren': {
    title: 'Wijzigingen doorvoeren',
    lead: 'Pas je het gewicht of de herhalingen van een set aan, dan kunnen de latere sets meegaan.',
    points: [
      { head: 'Gelijke sets', text: 'sets met hetzelfde gewicht en dezelfde herhalingen als deze set voor je wijziging nemen de nieuwe waarde over. Gewicht en herhalingen apart.' },
      { head: 'Zelfde verschil', text: 'ga je 2,5 kg omhoog, dan gaan de sets erna ook 2,5 kg omhoog. De herhalingen blijven.' },
      { head: 'Wat blijft staan', text: 'gedane sets, opwarmsets en sets die je zelf aanpaste. De RIR volgt nooit, die voel je per set.' },
    ],
  },
  'forge-schijven': {
    title: 'Schijven bij de set',
    lead: 'Onder een werkset met een stang staat welke schijven je per kant nodig hebt. Standaard uit: het cijferblok toont ze als je het gewicht intikt.',
    points: [
      { head: 'Altijd', text: 'past een gewicht niet precies met je schijven, dan staat dat onder de set, ook met deze instelling uit.' },
      { head: 'Tik erop', text: 'dan opent het invoerpaneel met de stang erbij getekend.' },
      { head: 'Je sportschool', text: 'de schijven en stangen komen uit je sportschoolprofiel.' },
    ],
  },
  'forge-opwarmset-later': {
    title: 'Opwarmset later dempen',
    lead: 'Een opwarmset op een beweging die al warm is, zoals de leg press na de squat, is vaak niet nodig.',
    points: [
      { head: 'Aan', text: 'de set blijft staan, gedempt, met één zin waarom. Afvinken telt als opwarmset, laten liggen telt niet als gemist.' },
      { head: 'Gewoon', text: 'bij een nieuwe spiergroep of een nieuwe beweging, en bij de stappen naar een zware topset.' },
      { head: 'Uit', text: 'elke opwarmset staat er zoals altijd.' },
    ],
  },
  'forge-bergspieren-aan': {
    title: 'Spieren voor de berg',
    lead: 'Bergop en bergaf met een rugzak vragen veel van je kuiten, scheenspier en bilspieren, en een gewoon krachtschema slaat die vaak over.',
    points: [
      { head: 'De melding', text: 'minder dan 4 harde sets per week over de laatste vier weken staat één keer in de weekterugblik, en rustig bovenaan de training tot je een set afvinkt. Rustweken en weken met vakantie, een tocht of zonder sportschool tellen niet.' },
      { head: 'Pas na Akkoord', text: 'komt één oefening als laatste in je training met het meeste beenwerk, vanaf de volgende keer. Weghalen kan in het blad van de oefening. Liever niet laat die spier acht weken met rust.' },
      { head: 'Wat telt', text: 'werksets met hoogstens 4 over, ook zonder RIR. Bij Ruilen staat zo’n oefening bij gelijke keuze voorop. Forge ruilt nooit zelf.' },
      { head: 'Uit', text: 'geen melding en de gewone volgorde bij Ruilen.' },
    ],
  },
  'forge-enkel': {
    title: 'Enkel en evenwicht',
    lead: 'Bij bergwandelaars die vallen is de enkel de vaakst getroffen plek. Evenwichtstraining verlaagde in zeven studies het aantal verzwikkingen met ongeveer een derde, het duidelijkst bij wie al eens verzwikte.',
    points: [
      { head: 'De melding', text: 'minder dan 2 sets evenwicht per week over de laatste vier weken (lunges en split squats tellen niet) staat in de weekterugblik, na de spieren, met als voorstel op één been staan in je training met het meeste beenwerk. Rustweken en weken met vakantie, een tocht of zonder sportschool tellen niet.' },
      { head: 'Zwaarder', text: 'staat in de uitleg van de oefening: ogen dicht, op een kussen of reiken op één been.' },
      { head: 'Pijn aan je enkel of voet', text: 'staat er in Lichaam een open klacht, dan geen voorstel. Een enkel na een verzwikking oefen je met een fysiotherapeut.' },
      { head: 'Uit', text: 'alleen de drie spieren. Liever niet laat het acht weken met rust.' },
    ],
  },
};
