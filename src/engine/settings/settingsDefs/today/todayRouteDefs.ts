// Maps and route proposals.

import { settingsText } from '../../../../text/settings';
import { inDutch } from '../../../../text/language';
import { routeWayText } from '../../../../text/routeWay';
import { B, def } from '../parts';
import type { SettingDef } from '../types';

// This note is Dutch only, so the sentence about the photo is too.
const PHOTO_SOURCES_LINE = inDutch(() => routeWayText.photoSources);

export const TODAY_ROUTE_CHOICES = {
  routeSoort: def({
    group: settingsText.groups.app,
    title: 'Welke route eerst',
    line: 'Twee routes als voorstel. Deze staat bovenaan, behalve bij hoogtemeters: dan kiest de soort training.',
    advice: 'adventure' as 'simple' | 'adventure',
    help: 'routeVoorstel',
    options: [
      { value: 'adventure', label: 'Rondje', note: 'Eén lange route langs verschillende hellingen en paden', short: 'Rondje' },
      { value: 'simple', label: 'Heen en weer', note: 'Over hetzelfde pad terug, bij een heuveltraining dezelfde helling op en af', short: 'Heen en weer' },
    ],
  }),
  routeStart: def({
    group: settingsText.groups.app,
    title: 'Startpunt van je route',
    line: 'Waar een voorgestelde route begint en eindigt.',
    advice: 'here' as 'here' | 'exact' | 'approx',
    help: 'routeStartpunt',
    options: [
      { value: 'here', label: 'Waar je nu bent', note: 'Bij elke zoektocht één keer je plek van dat moment', short: 'Waar je nu bent' },
      { value: 'exact', label: 'Thuis', note: 'Je plek Thuis, zoals je deur', short: 'Thuis' },
      { value: 'approx', label: 'Ongeveer', note: 'Je plaats, binnen een kilometer', short: 'Ongeveer' },
    ],
  }),
  routeZoeken: def({
    group: settingsText.groups.app,
    title: 'Route zoeken',
    line: 'Wanneer de Briefing een route zoekt voor een loop buiten.',
    advice: 'open' as 'open' | 'tap',
    help: 'routeZoeken',
    options: [
      { value: 'open', label: 'Bij het openen van de briefing', note: 'Voor een training van vandaag of morgen; later na een tik', short: 'Bij het openen' },
      { value: 'tap', label: 'Na een tik', note: 'Pas als je op Zoek een route tikt', short: 'Na een tik' },
    ],
  }),
} as const;

export const TODAY_ROUTE: SettingDef[] = [
  {
    id: 'kaart-bewaren',
    page: 'app',
    place: { in: 'bundel-weer' },
    title: 'Kaart van de omgeving langer bewaren',
    note: 'De heuvels, trappen en paden rond een plek blijven 90 dagen op dit toestel, voor hoogstens 30 plekken, zodat een route ook zonder antwoord van de kaart heuvels heeft. Uit: 30 dagen en zes plekken. Standaard aan.',
    keywords: ['kaart', 'omgeving', 'bewaren', 'cache', 'heuvel', 'openstreetmap', 'overpass', 'oude kaart', 'route', 'route'],
  },
  {
    id: 'kaart-vooraf',
    page: 'app',
    place: { in: 'bundel-weer' },
    title: 'Kaart vooraf ophalen bij je plekken',
    note: 'Bewaar je een plek, of open je de app bij een plek zonder verse kaart, dan haalt hij die kaart alvast op, ook bij je thuisplek, als afgeronde plek, na je ja op de kaartvraag en hoogstens eens per dag bij een fout. Uit: pas bij het zoeken van een route. Standaard aan.',
    keywords: ['kaart', 'omgeving', 'vooraf', 'ophalen', 'plek', 'plekken', 'je plekken', 'openstreetmap', 'overpass', 'route', 'route'],
  },
  {
    id: 'route-voorstel',
    page: 'app',
    place: { in: 'bundel-weer' },
    title: 'Route voorstellen',
    note: `Bij een looptraining een knop die twee routes voorstelt die weer bij je start uitkomen, met een GPX-bestand, ook voor je horloge; daarvoor gaat standaard je plek van nu naar de routeplanner (BRouter, anders Valhalla) en naar OpenStreetMap, en de hoogte komt in Nederland van PDOK en elders uit hoogtetegels van Mapterhorn, en na een loop met spoor komen ook de tegels van dat gebied, zonder je spoor; bij Startpunt van je route kies je ook Thuis of Ongeveer (een afgeronde plek). De kaart haalt kaarttegels op bij OpenFreeMap, anders bij OpenStreetMap. ${PHOTO_SOURCES_LINE}`,
    keywords: ['route', 'lus', 'gpx', 'koers', 'horloge', 'garmin', 'helling', 'heuvels', 'hoogtemeters', 'routeplanner', 'brouter', 'kaart', 'navigatie', 'rondje', 'mapterhorn', 'pdok', 'hoogte'],
    help: true,
    helpKey: 'routeVoorstel',
  },
  {
    id: 'route-soort',
    page: 'app',
    place: { in: 'bundel-weer' },
    title: 'Welke route eerst',
    note: 'Rondje (één lange route langs verschillende hellingen) of Heen en weer (over hetzelfde pad terug). Vraagt de training hoogtemeters, dan staat Heen en weer bovenaan bij een heuveltraining en het Rondje bij elke andere.',
    keywords: ['route', 'lus', 'rondje', 'heen en weer', 'simpel', 'avontuurlijk', 'helling', 'herhalingen', 'paden', 'onverhard'],
    choice: { key: 'routeSoort', def: TODAY_ROUTE_CHOICES.routeSoort },
    showWhen: [B.route],
  },
  {
    id: 'route-start',
    page: 'app',
    place: { in: 'bundel-weer' },
    title: 'Startpunt van je route',
    note: 'Waar een voorgestelde route begint: waar je nu bent (het advies, bij elke zoektocht één keer je plek), bij Thuis zoals je deur, of bij je plaats, binnen een kilometer (Ongeveer). Lukt je plek niet, dan krijg je de vraag waar de route begint (Opnieuw, Thuis of Andere plek). De route begint nooit stil bij Thuis. Thuis wordt op dit toestel bewaard, gaat mee in je back-up en kan hier gewist worden.',
    keywords: ['route', 'lus', 'startpunt', 'deur', 'thuis', 'vast punt', 'precies', 'ongeveer', 'waar je nu bent', 'hier', 'locatie', 'wissen', 'privacy', 'huis'],
    help: true,
    helpKey: 'routeStartpunt',
    rowInfo: false,
    choice: { key: 'routeStart', def: TODAY_ROUTE_CHOICES.routeStart },
  },
  {
    id: 'je-plekken',
    page: 'app',
    place: { in: 'bundel-weer' },
    title: 'Je plekken',
    note: 'Waar je routes beginnen: Thuis en de plekken die je bewaarde. Naam wijzigen of wissen.',
    keywords: ['plekken', 'plek', 'thuis', 'startpunt', 'route', 'wissen', 'hernoemen', 'naam', 'andere plek', 'bewaarde plek'],
  },
  {
    id: 'route-zoeken',
    page: 'app',
    place: { in: 'bundel-weer' },
    title: 'Route zoeken',
    note: 'Wanneer de Briefing een route zoekt: Bij het openen van de briefing (advies, vandaag en morgen) of Na een tik.',
    keywords: ['route', 'lus', 'zoeken', 'briefing', 'openen', 'tik', 'netwerk', 'kaart'],
    help: true,
    helpKey: 'routeZoeken',
    choice: { key: 'routeZoeken', def: TODAY_ROUTE_CHOICES.routeZoeken },
    showWhen: [B.route],
  },
];
