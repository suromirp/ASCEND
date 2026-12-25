// Explanations for forgeViewDefs.ts.

import type { SettingsHelp } from '../../../../../data/settingsHelp';

export const FORGE_VIEW_HELP: Record<string, SettingsHelp> = {
  'forge-1rm': {
    title: 'Geschatte 1RM',
    lead: 'Per oefening staat op Forge je geschatte 1RM, met een kleine trend door de tijd.',
    points: [
      { head: 'Een schatting', text: 'uit je laatste sets, geen test. Forge rekent met precies dit getal.' },
      { head: 'Uit', text: 'dan laat Forge alleen het werkgewicht zien, zonder schakelaar. Je voorstel voor de volgende keer blijft staan.' },
    ],
  },
  'forge-kent-je': {
    title: 'Hoe goed kent Forge je',
    lead: 'Een blok op de Forge-pagina: schat Forge je goed in, gemeten aan je eigen trainingen van de laatste vier weken. Het verandert je plan en je logs nooit.',
    points: [
      { head: 'Voorspelling', text: 'hoeveel sets binnen één herhaling lagen van wat Forge verwachtte. Alleen als je het voorgestelde gewicht pakte en zelf invulde hoeveel je over had.' },
      { head: 'Wat niet telt', text: 'een set waar het doel in het bolletje bleef staan. Forge kan niet zien of je keek, dus hij telt niet mee in de voorspelling. Met Hoeveel over op Als het anders ging zet één tik na een te korte set je antwoord vast.' },
      { head: 'Bijgestuurd', text: 'hoe vaak je het gewicht of de afgevinkte herhalingen zelf veranderde voor je afvinkte.' },
      { head: 'Sterker', text: 'stijgt, blijft of daalt je geschatte maximum op je hoofdoefeningen over zes tot acht weken.' },
      { head: 'Te weinig sets', text: 'dan staat er "nog te weinig" in plaats van een getal.' },
    ],
  },
  'forge-weergave': {
    title: 'Forge toont',
    lead: 'Elke oefening op Forge heeft twee kanten: je geschatte 1RM en het werkgewicht. De keuze geldt voor alle kaarten, ook als je op een kaart wisselt.',
    points: [
      { head: '1RM', text: 'het getal van nu, de verandering over vier weken en een lijn door de tijd.' },
      { head: 'Werkgewicht', text: 'wat je volgens de schatting aankunt bij de herhalingen van die oefening, met de lijn van eerder.' },
    ],
  },
  'forge-vergelijken': {
    title: 'Vergelijken met',
    lead: 'Tik je op een oefening, dan staat je geschatte 1RM van nu naast die van een paar weken terug.',
    points: [
      { head: 'Een voorbeeld', text: 'nu 80 kg, vier weken terug 77,5 en acht weken terug 75: dan staat er +2,5 en +5. Je beste ooit staat ernaast.' },
      { head: '4 en 8 weken', text: 'het advies. Kies 2 en 4 als je vaak traint, of 12 en 26 voor het lange werk.' },
      { head: 'Geen oordeel', text: 'gelijk of lager is geen mislukking. Een hogere 1RM is niet het enige doel.' },
    ],
  },
  'forge-extras': {
    title: 'Wat er verder veranderde',
    lead: 'Vooruitgang is niet altijd een hogere 1RM. Forge laat ook de rest zien.',
    points: [
      { head: 'Herhalingen', text: 'meer herhalingen bij hetzelfde gewicht als eerder.' },
      { head: 'Zwaarste gewicht', text: 'het zwaarste gewicht van je beste set.' },
      { head: 'Volume', text: 'gewicht maal herhalingen over de werksets van een training. Opwarmsets tellen niet mee.' },
    ],
  },
  'forge-lijntjes': {
    title: 'Lijntjes in de lijst',
    lead: 'Een klein lijntje naast elke oefening toont hoe de laatste trainingen gingen.',
    points: [
      { head: 'Het lijntje', text: 'de laatste tien trainingen, met hetzelfde getal als rechts in de rij. Het puntje is je laatste training.' },
      { head: 'Openklappen', text: 'klap je een oefening open, dan staat de hele grafiek erboven.' },
      { head: 'Uit', text: 'alleen de getallen. De grafiek staat nog in de geschiedenis.' },
    ],
  },
  'forge-plaatjes': {
    title: 'Plaatjes bij oefeningen',
    lead: 'Naast een oefening in Forge staat een kaartje met de spieren die werken. Een tik toont de beweging, de spieren en waar je op let.',
    points: [
      { head: 'Spierkaart en tekening', text: 'het advies. Tekeningen van Workout Guide, door Everkinetic en Bryl Lim (CC BY-SA 4.0). Die van de calisthenicsladders maakte ASCEND, onder dezelfde licentie. Ze laden als je een oefening opent. Zonder netwerk zie je alleen het spierkaartje.' },
      { head: 'Alleen spierkaart', text: 'zonder tekening, er wordt niets geladen.' },
      { head: 'Uit', text: 'geen kaartje. Het menu van een oefening houdt de uitleg.' },
    ],
  },
  'forge-uitleg-open': {
    title: 'Uitleg standaard uitgeklapt',
    lead: 'In het blad van een oefening staat eerst In het kort, drie regels. Hier kies je of Lees verder al open staat.',
    points: [
      { head: 'Uit', text: 'het advies. Tik op Lees verder als je meer wilt weten.' },
      { head: 'Aan', text: 'de beginstand, de beweging, het tempo en de veelgemaakte fouten staan open. Dichtklappen kan nog.' },
      { head: 'Niet elke oefening', text: 'heeft al een uitleg. Dan zie je de oude drie regels.' },
    ],
  },
};
