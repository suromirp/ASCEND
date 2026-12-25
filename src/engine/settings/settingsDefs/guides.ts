import { DATA_CHOICES } from './data';
import type { SettingDef } from './types';

export const GUIDES: SettingDef[] = [
  {
    id: 'taal',
    page: 'gidsen',
    place: { row: true },
    title: 'Taal',
    note: 'De app in het Nederlands of in het Engels. Nog niet alles is vertaald.',
    keywords: ['taal', 'engels', 'nederlands', 'english', 'dutch', 'language', 'vertaling'],
    choice: { key: 'taal', def: DATA_CHOICES.taal },
  },
  {
    id: 'weer-gids',
    page: 'gidsen',
    place: { row: true },
    title: 'Weer en kleding',
    note: 'Het weer en wat je aantrekt bij je training, je plaats, en hoe het weer meetelt.',
    keywords: ['weer', 'weerbericht', 'kleding', 'aantrekken', 'jas', 'voorspelling', 'open-meteo', 'regen', 'wind', 'regels'],
    route: '/weer',
  },
  {
    id: 'kennisbank',
    page: 'gidsen',
    place: { row: true },
    title: 'Kennisbank',
    note: 'Navigeren, weer, sneeuw, slapen en meer: alles voor onderweg.',
    keywords: ['kennis', 'leren', 'tips', 'navigatie', 'sneeuw', 'slapen', 'veiligheid', 'trainingsgids', 'gids'],
    route: '/kennis',
  },
  {
    id: 'plekken',
    page: 'gidsen',
    place: { row: true },
    title: 'Trainingsplekken',
    note: 'Waar je in Nederland bergop en bergaf kunt trainen.',
    keywords: ['heuvels', 'trap', 'helling', 'bergop', 'locatie', 'dichtbij', 'woonplaats'],
    route: '/plekken',
  },
  {
    id: 'datavelden-bekijken',
    page: 'gidsen',
    place: { row: true },
    title: 'Datavelden bekijken',
    note: 'Open de pagina met de datavelden voor je horloge, ook als de schakelaar uit staat.',
    keywords: ['datavelden', 'dataschermen', 'bekijken', 'horloge', 'pagina', 'velden', 'garmin', 'je horloge', 'workout'],
    route: '/horloge/datavelden',
  },
  {
    id: 'bronnen',
    page: 'gidsen',
    place: { row: true },
    title: 'Bronnen',
    note: 'Alle onderzoeken en bronnen achter de adviezen.',
    keywords: ['onderzoek', 'wetenschap', 'studie', 'literatuur', 'waarom', 'bewijs'],
    route: '/bronnen',
  },
];
