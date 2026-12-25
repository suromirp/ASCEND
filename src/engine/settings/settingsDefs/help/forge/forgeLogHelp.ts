// Explanations for forgeLogDefs.ts.

import type { SettingsHelp } from '../../../../../data/settingsHelp';
import { LADDER_STEPS_NOTE, CLEAN_STEP_NOTE } from '../../forge/forgeLogDefs';

export const FORGE_LOG_HELP: Record<string, SettingsHelp> = {
  'bundel-invullen': {
    title: 'Bij het invullen',
    lead: 'Wat het workoutscherm voor je doet terwijl je sets invult.',
    points: [
      { head: 'Terugzetten', text: 'kan per keuze, of met Terug naar het advies bovenaan Instellingen.' },
    ],
  },
  'forge-oefeningen': {
    title: 'Oefeningen in een training',
    lead: 'Een oefening per scherm: je veegt opzij naar de volgende, Bovenaan staat een strook met een kaartje per oefening.',
    points: [
      { head: 'Een per scherm', text: 'het advies. Een tik op een kaartje springt naar die oefening. Een afgeronde heeft een vinkje.' },
      { head: 'Een set verwijderen', text: 'veeg op het nummer of het voorschrift van de set naar links. Elders op het scherm wisselt vegen van oefening.' },
      { head: 'Onder elkaar', text: 'alle oefeningen op een pagina. Dit kan ook in het menu van de training.' },
    ],
  },
  'forge-verloop': {
    title: 'Verloop toont',
    lead: 'Het blad Verloop van de training zet per set een regel: gewicht, herhalingen en RIR zoals de set uiteindelijk is, met de redenen in één zin.',
    points: [
      { head: 'Alleen wijzigingen', text: 'het advies. Alleen de sets die jij of Forge veranderde, of die onder het bereik bleven.' },
      { head: 'Alle sets', text: 'ook de sets volgens schema, met de zwaarste set per oefening. Een gedempt bolletje is een RIR die je niet zelf koos.' },
      { head: 'In het blad', text: 'wisselen kan ook in het blad zelf. Die keuze blijft staan.' },
    ],
  },
  'forge-onderbreking': {
    title: 'Lange onderbreking vragen na',
    lead: 'Kom je na een lange stilte terug in een open training, dan vraagt Forge één keer of die tijd meetelt.',
    points: [
      { head: 'Nee, als pauze', text: 'het advies. De tijd sinds je laatste handeling wordt een pauze, zodat de duur eerlijk blijft.' },
      { head: 'Ja, telt mee', text: 'de klok loopt door alsof je er was, zoals bij een lange rust tussen twee blokken.' },
      { head: 'Uit', text: 'Forge vraagt niets en telt alles mee. Pauzeren kan altijd zelf in het menu van de training.' },
    ],
  },
  'forge-concept': {
    title: 'Training bewaren als concept na',
    lead: 'Een training die je vergat af te ronden, loopt niet dagen door. Na middernacht of na deze grens zonder handeling staat hij als concept klaar. Er gaat niets weg en je planning verandert niet.',
    points: [
      { head: 'Afronden', text: 'met je sets en de tijd tot je laatste handeling. Minder dan de helft heet een korte training.' },
      { head: 'Verder of Verwijderen', text: 'Verder maakt van de stille tijd een pauze. Verwijderen pas na een bevestiging, en je logboek verandert niet.' },
      { head: 'Na 12 uur', text: 'het advies. Middernacht geldt altijd, met een uur stilte, zodat een late training gewoon doorloopt.' },
    ],
  },
  'forge-vegen': {
    title: 'Vegen om te verwijderen',
    lead: 'In een training haal je een set weg door de rij naar links te vegen. Uit, dan beweegt de rij niet meer mee met je vinger.',
    points: [
      { head: 'Uit', text: 'een set verwijderen kan nog altijd: houd de rij ingedrukt en kies Set verwijderen.' },
      { head: 'Aan', text: 'een korte veeg laat een rode knop zien, een lange veeg verwijdert meteen. Je kunt het direct terugdraaien.' },
    ],
  },
  'forge-rir-vooraf': {
    title: 'RIR vooraf invullen',
    lead: 'Herhalingen in reserve (RIR) zijn alleen iets waard als jij ze zelf zei.',
    points: [
      { head: 'Als hint', text: 'het veld is leeg en het doel staat gedimd. Vul je niets in, dan wordt het doel bewaard met een merkje dat je het niet zelf invulde.' },
      { head: 'Met het doel', text: 'het doel staat er al als waarde, zoals voorheen. Raak je de set niet aan, dan krijgt hij hetzelfde merkje.' },
      { head: 'Waarom', text: 'een aangenomen RIR telt als zwakke aanname, zodat zichtbaar blijft welke sets gemeten zijn. De rekenregels veranderen niet.' },
    ],
  },
  'forge-rir-snel': {
    title: 'Hoeveel over na een set',
    lead: 'Afvinken geeft het doel als RIR. Alleen als het anders ging, vraagt Forge in de rij hoeveel je over had: 0, 1, 2 of 3+.',
    points: [
      { head: 'Als het anders ging', text: 'het advies: na 0 of 1 over of tot falen, minder herhalingen dan gevraagd, ruim boven het bereik, de eerste set op een zwaarder gewicht en je eerste drie trainingen van een oefening. Met Afvinken telt als het doel uit ook bij de eerste set op de bovenkant.' },
      { head: 'Vaker vragen', text: 'ook na je eerste en je laatste werkset als alles volgens schema ging.' },
      { head: 'Uit', text: 'Forge vraagt nooit. Een doel dat je laat staan telt dan niet als jouw antwoord als een set anders ging.' },
      { head: 'Het bolletje', text: 'Tik je op het bolletje, dan is dat je antwoord. Laat je het doel staan bij een set die anders ging, dan telt dat met Gelaten doel telt als antwoord ook als je antwoord, en vraagt Forge na een te korte set niet meer.' },
      { head: 'Waarom', text: 'van een RIR die je zelf kiest leert Forge hoe snel je moe wordt, en die telt voor de stap zwaarder en klaar voor je doel. Kies je niets, dan telt het doel alleen mee in je geschatte kracht.' },
    ],
  },
  'forge-stappen': {
    title: 'Stappen bij calisthenics',
    lead: LADDER_STEPS_NOTE,
    points: [
      { head: 'De toets', text: 'drie sets op de bovenkant met nette vorm, zoals 3 keer 8. Haal je dat, dan kan de volgende stap.' },
      { head: 'Stap lichter of zwaarder', text: 'wisselt de oefening alleen in deze training, zoals Ruilen. Je planning en je training blijven zoals ze zijn.' },
      { head: 'Uit', text: 'geen regels en geen tik. Seconden voor een houding blijven werken.' },
    ],
  },
  'forge-netjes': {
    title: 'Ging het netjes?',
    lead: CLEAN_STEP_NOTE,
    points: [
      { head: 'Wanneer', text: 'alleen als de set de onderkant haalt: 5 herhalingen of 10 seconden. Eronder verandert het antwoord niets.' },
      { head: 'Niets kiezen', text: 'dan blijft het onbekend, en dat telt als netjes. Achteraf wijzigen kan door de set lang in te drukken.' },
    ],
  },
  'forge-band': {
    title: 'Band bij optrekken en dip',
    lead: 'Bij Pull-Up en Dip kies je de band die je gebruikt: geen, licht, middel of zwaar.',
    points: [
      { head: 'Telt niet voor de stap', text: 'met hulp haal je de stap nog niet. Je werkt door tot je de onderkant zonder band haalt.' },
      { head: 'Je vorige keer', text: 'Forge zet de band van je vorige keer klaar. Een keuze geldt voor de open sets.' },
    ],
  },
  'forge-stapvoorstel': {
    title: 'Stap voorstellen',
    lead: 'Haal je de toets van een ladderstap, dan stelt Forge de volgende stap voor. Haal je drie trainingen op rij de onderkant niet, dan de lichtere.',
    points: [
      { head: 'Akkoord', text: 'vanaf je volgende training staat de nieuwe stap erin. Sets en herhalingen blijven. Ongedaan maken kan op de kaart of in het blad van de oefening.' },
      { head: 'Liever niet', text: 'je plan blijft en dit voorstel komt niet terug. Een voorstel voor een andere stap wel.' },
      { head: 'Calisthenics algemeen', text: 'staat de squat op één been of de L-sit in geen training, dan stelt Ascend voor om je stap in een krachttraining te zetten.' },
    ],
  },
  'forge-ijkset': {
    title: 'IJkset',
    lead: 'Je schatting van wat je over hebt klopt alleen als je hem af en toe toetst. Eens per vier weken zet Forge daarom bij één hoofdoefening een set erbij, zo ver als netjes gaat.',
    points: [
      { head: 'Vragen', text: 'het advies: een kaart met Niet nu en Akkoord. Pas na Akkoord komt de set erbij. Na Niet nu vraagt Forge het de volgende keer.' },
      { head: 'Automatisch erbij', text: 'de set staat al in je training. Haal hem weg zoals elke set. De vier weken tellen pas als je afrondt met die set afgevinkt.' },
      { head: 'Wanneer niet', text: 'als je ziek bent of opbouwt, op een dag zonder sportschool, op vakantie of een tocht, in een week met een tocht, test of wedstrijd, in een rustige week, met krachttraining uit en als Forge de training lichter maakt.' },
    ],
  },
};
