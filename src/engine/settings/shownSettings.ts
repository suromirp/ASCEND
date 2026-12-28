// The switches of the page "Laat zien en vraagt" (decision 2026-12-23-fewer-settings.md): every card, question, line and
// proposal the app shows by itself, by the place where you meet it, in the order of the page. Only on or off; a choice
// with more options stays on its group page. The definition of each stays in the file of its group, with
// `page: SHOWN_PAGE`.

export const SHOWN_PAGE = 'laat-zien';

export const SHOWN_IDS = {
  today: [
    'advies-blad', 'avond-ervoor', 'ochtendcheck', 'ochtendkaart', 'korte-nacht', 'benen-na-test', 'ochtendregel',
    'ochtend-voorstel', 'vroeg-ziek', 'weekterugblik', 'volgende-tocht', 'dagweer', 'horloge-stil',
  ],
  week: [
    'weekvoorstel', 'week-vol', 'weekdag-patroon', 'rustdag-schuift', 'rustdag-terug', 'rustdag-ritme', 'log-koppelen',
    'instap-rustdag', 'samenvoegen', 'bijvullen', 'weerruil', 'wat-test',
  ],
  training: [
    'weerregel', 'beste-moment', 'hitte-tempo', 'uv-hoogte', 'kledingadvies', 'maanstand', 'eten-onderweg', 'route-donker',
    'hoogte-voorstel', 'langer-voor-rit', 'bergschoenen-herinnering', 'test-klaar-melden', 'horloge-status', 'datavelden',
  ],
  after: [
    'scherm-na-training', 'loopinzicht', 'run-detail', 'run-detail-patronen', 'run-detail-advies', 'loop-waar', 'zweet-vragen', 'citaten', 'wat-teken',
    'twijfeltest', 'nieuwe-test', 'test-oud', 'sport-vragen', 'sport-zwaarte', 'strava-tekst',
  ],
  forge: [
    'forge-1rm', 'forge-extras', 'forge-lijntjes', 'forge-kent-je', 'forge-schijven', 'forge-stappen', 'forge-netjes',
    'forge-band', 'forge-stapvoorstel', 'forge-lichte-week', 'forge-lichte-week-plan', 'forge-rustig-terug',
    'forge-opbouw', 'forge-afwisseling', 'forge-bergspieren-aan', 'forge-enkel',
  ],
  ascend: [
    'seizoensstrook', 'vaardigheidsdoelen', 'racedag', 'golf-terugblik', 'doeltijd-voorstel', 'gewicht-kaart',
    'vetpercentage', 'wat-overzicht', 'slaap-patroon', 'slaap-voorstel', 'klimtempo', 'etappetijd-eigen', 'water-per-etappe',
    'wennen-warmte', 'tempocurve', 'beenindex-leert',
  ],
} as const;

export type ShownPlace = keyof typeof SHOWN_IDS;
export type ShownId = (typeof SHOWN_IDS)[ShownPlace][number];

export const SHOWN_PLACES = Object.keys(SHOWN_IDS) as ShownPlace[];
export const ALL_SHOWN: readonly ShownId[] = SHOWN_PLACES.flatMap((place) => SHOWN_IDS[place]);

// These four also decide whether the weather is fetched at all (overviewSettings.ts#needsWeather), so putting the page
// back to the advice leaves them as they are: it never starts a request unasked. "Alles terug" on the overview does include them, after naming each one.
export const DECIDES_WEATHER: readonly ShownId[] = ['weerregel', 'dagweer', 'weerruil', 'kledingadvies'];
