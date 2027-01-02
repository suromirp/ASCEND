// The short head of every training, for the training screen and the info screen (engine/today/sessionBrief.ts): the
// kind, why in one sentence, and the signals to stop or ease off. By SessionTemplate.id.

import { wholeBodyText } from '../text/wholeBody';

type FactKind = 'steady' | 'intervals' | 'long' | 'hike' | 'strength' | 'recovery' | 'walk' | 'tempo' | 'race' | 'test' | 'strides' | 'fartlek' | 'progression' | 'ruck' | 'vo2' | 'descent' | 'stairs' | 'calibration';

export interface SessionStyle {
  /** After the sport: "HARDLOPEN · BERGOP". */
  styleLabel: string;
  purpose: string;
  stopSignals: string[];
  /** The Briefing shows these only behind "Wanneer stoppen?": they repeat the talk test and what you decide before you go. Never for a list with pain in it. */
  stopBehindButton?: true;
  facts: FactKind;
  /**
   * Shows the `notes` of the template as "Zo doe je het" on the training screen, for a training without a structure
   * in data/workoutStructure.ts. Otherwise the explanation is nowhere to be read.
   */
  notesAsHowTo?: true;
  /**
   * The weather does not matter, because a staircase inside works too: no weather line, no clothing, no swap for the
   * weather.
   */
  weather?: false;
}

/** With every test, also the short one at the start of an easy run. */
export const TEST_PAIN = 'je scherpe pijn voelt: stoppen, de test kan een andere keer';

export const SESSION_STYLE: Record<string, SessionStyle> = {
  tpl_upper_a: {
    styleLabel: 'bovenlichaam',
    purpose: 'Kracht voor borst, rug, schouders en armen.',
    stopSignals: ['een oefening scherp pijn doet in een gewricht', 'je techniek wegzakt bij de laatste herhalingen'],
    facts: 'strength',
  },
  tpl_upper_b: {
    styleLabel: 'bovenlichaam',
    purpose: 'De tweede krachttraining voor je bovenlichaam deze week.',
    stopSignals: ['een oefening scherp pijn doet in een gewricht', 'je techniek wegzakt bij de laatste herhalingen'],
    facts: 'strength',
  },
  tpl_lower_a: {
    styleLabel: 'benen',
    purpose: 'De zware beentraining van de week: sterke benen om omhoog te klimmen en beheerst te dalen.',
    stopSignals: ['je knie of rug scherp pijn doet', 'je techniek wegzakt bij de laatste herhalingen'],
    facts: 'strength',
  },
  tpl_lower_b: {
    styleLabel: 'benen',
    purpose: 'De tweede beentraining van de week.',
    stopSignals: ['je knie of rug scherp pijn doet', 'je techniek wegzakt bij de laatste herhalingen'],
    facts: 'strength',
  },
  tpl_full_body: {
    styleLabel: wholeBodyText.style,
    purpose: wholeBodyText.purpose,
    stopSignals: [wholeBodyText.stop.pain, wholeBodyText.stop.form],
    facts: 'strength',
  },
  tpl_easy_run: {
    styleLabel: 'rustig',
    purpose: 'Rustige kilometers voor je basisconditie, zonder je benen te vermoeien.',
    stopSignals: ['je geen hele zinnen meer kunt praten: ga langzamer of wandel even', 'je benen nog zwaar zijn van de beentraining: loop de korte versie'],
    stopBehindButton: true,
    facts: 'steady',
  },
  tpl_intervals: {
    styleLabel: 'intervallen',
    purpose: 'Lange blokken rond je 5 km-tempo. Ze maken je conditie sterker, richting je wedstrijd.',
    stopSignals: ['je het laatste blok duidelijk niet meer op tempo haalt: stop daar, de rest is uitlopen', 'je scherpe pijn voelt'],
    facts: 'vo2',
  },
  tpl_hills_descent: {
    styleLabel: 'op en af',
    purpose: 'Bergop snelheid, en daarna rustig afdalen zodat je bovenbenen de dalingen van je tocht leren verdragen.',
    stopSignals: ['je knie scherp pijn doet bij het dalen: stoppen en de rest wandelen op vlak terrein', 'je benen gaan trillen bij het afdalen: genoeg voor vandaag'],
    facts: 'descent',
  },
  // No zone and no heart rate target: it is about controlled descent, not effort.
  tpl_stairs_down: {
    styleLabel: 'afdalen',
    purpose: 'Een korte afdaalprikkel: tien minuten beheerst dalen houdt je bovenbenen beschermd tegen de spierpijn van de volgende afdaling.',
    stopSignals: ['je knie scherp pijn doet bij het dalen: stop en wandel vlak terug', 'je benen gaan trillen bij het afdalen: genoeg voor vandaag'],
    facts: 'stairs',
    notesAsHowTo: true,
    weather: false,
  },
  // A measurement and no performance: easy, so the comparison is fair.
  tpl_ijktocht: {
    styleLabel: 'ijktocht',
    purpose: 'Een vaste meting voor de berg: dezelfde route en rugzak op rustig tempo laten zien of je sterker klimt en of je hartslag aan het eind minder oploopt.',
    stopSignals: ['je knie of enkel scherp pijn doet: stop, de meting kan een andere keer', 'je geen hele zinnen meer kunt praten: ga langzamer, het tempo is niet de toets'],
    facts: 'calibration',
    notesAsHowTo: true,
  },
  tpl_fartlek: {
    styleLabel: 'fartlek',
    purpose: 'Speelse snelheid: korte harde stukken in een rustige loop.',
    stopSignals: ['je na de rustige anderhalve minuut nog niet op adem bent: maak de harde stukken iets rustiger', 'je benen zwaar blijven in de rustige stukken: loop de rest rustig uit'],
    facts: 'fartlek',
  },
  tpl_progression_run: {
    styleLabel: 'progressief',
    purpose: 'Rustig beginnen en het laatste stuk iets steviger: tempo houden als je al even onderweg bent.',
    stopSignals: ['het laatste stuk zwaarder wordt dan korte zinnen: terug naar rustig', 'je scherpe pijn voelt'],
    facts: 'progression',
  },
  tpl_recovery_run: {
    styleLabel: 'herstel',
    purpose: 'Heel rustig losdraaien, zodat je benen herstellen.',
    stopSignals: ['je benen zwaar of pijnlijk zijn: wandel of stop, dat is ook herstel'],
    facts: 'steady',
  },
  tpl_walk_jog: {
    styleLabel: 'wandelen en joggen',
    purpose: 'Rustig wennen aan lopen: om de beurt wandelen en joggen.',
    stopSignals: ['je niet meer hele zinnen kunt praten: wandel langer', 'je scherpe pijn voelt in een knie, scheen of voet'],
    facts: 'steady',
  },
  tpl_walk_jog_long: {
    styleLabel: 'wandelen en joggen',
    purpose: 'Je langste training van de week, rustig: om de beurt wandelen en joggen.',
    stopSignals: ['je niet meer hele zinnen kunt praten: wandel langer', 'je scherpe pijn voelt in een knie, scheen of voet'],
    facts: 'steady',
  },
  tpl_ruck_walk: {
    styleLabel: 'rugzak',
    purpose: 'Uren onderweg en een rugzak dragen, met veel minder klap voor je benen dan een loop.',
    stopSignals: ['je schouders of onderrug gaan zeuren: rugzak strakker op de heupen of lichter', 'je knieën pijn doen bij het dalen: korter stappen of de trap nemen'],
    facts: 'ruck',
  },
  tpl_strides_run: {
    styleLabel: 'versnellingen',
    purpose: 'Een extra rustige loop, met aan het eind een paar korte versnellingen voor een soepele, snellere pas.',
    stopSignals: ['je geen hele zinnen meer kunt praten in het rustige deel: ga langzamer', 'een versnelling ergens scherp pijn doet: sla de rest over'],
    facts: 'strides',
  },
  tpl_tempo_run: {
    styleLabel: 'tempo',
    purpose: 'Blokken rond je drempel: het tempo dat je lang kunt volhouden schuift op, richting je wedstrijd.',
    stopSignals: ['je in de blokken niet eens korte zinnen meer kunt zeggen: je loopt te hard', 'je benen nog zwaar zijn van de beentraining: loop de korte versie'],
    facts: 'tempo',
  },
  tpl_test_run: {
    styleLabel: 'test',
    purpose: 'Een meetpunt: 5 km zo snel als je gelijkmatig volhoudt. Daarna is je echte tempo bekend.',
    stopSignals: [TEST_PAIN],
    facts: 'test',
  },
  tpl_race: {
    styleLabel: 'wedstrijd',
    purpose: 'Je tussendoel. Rustig starten, genieten, en daarna is je echte tempo bekend.',
    stopSignals: ['je scherpe pijn voelt: stoppen is dan de slimste keuze'],
    facts: 'race',
  },
  tpl_bergconditie: {
    styleLabel: 'bergop',
    purpose: 'Lang en rustig bergop stappen voor je klimconditie.',
    stopSignals: ['je niet meer kunt praten', 'je kuiten of achillespees gaan zeuren'],
    facts: 'steady',
  },
  tpl_hill_intervals: {
    styleLabel: 'bergop',
    purpose: 'Snelheid en hoogtemeters in één training.',
    stopSignals: ['je techniek rommelig wordt bij het bergop lopen', 'je na 2 minuten terug naar beneden nog niet hersteld bent'],
    facts: 'intervals',
  },
  tpl_long_run: {
    styleLabel: 'lang',
    purpose: 'De langste loop van de week, rustig, voor uithouding en hoogtemeters.',
    stopSignals: ['het laatste kwartier voelt als een wedstrijd in plaats van rustig', 'je geen hele zinnen meer kunt praten: wandel een stuk'],
    stopBehindButton: true,
    facts: 'long',
  },
  tpl_mountain_hike: {
    styleLabel: 'met rugzak',
    purpose: 'Uren op de benen met hoogtemeters en rugzak, zo dicht mogelijk bij een tochtdag.',
    stopSignals: ['je knieën gaan zeuren bij het dalen: kleinere passen, stokken gebruiken', 'je bergop niet meer kunt praten: langzamer', 'je honger of dorst krijgt: eten en drinken, elk uur'],
    facts: 'hike',
  },
  tpl_hike_day_one: {
    styleLabel: 'dag 1 van 2',
    purpose: 'De eerste van twee wandeldagen. Rustiger dan morgen: je bewaart iets voor dag 2.',
    stopSignals: ['je merkt dat morgen zo niet gaat lukken: maak het korter of vlakker', 'je knieën of voeten gaan zeuren'],
    facts: 'hike',
  },
  tpl_bike: {
    styleLabel: 'rustig',
    purpose: 'Een rustige rit voor je conditie, zonder de schokken van hardlopen.',
    stopSignals: ['je niet meer kunt praten: lichter schakelen'],
    facts: 'steady',
  },
  tpl_walk: {
    styleLabel: 'wandelen',
    purpose: 'Een gewone wandeling, zonder doel of tempo.',
    stopSignals: [],
    facts: 'walk',
  },
  tpl_herstel: {
    styleLabel: 'rust of wandelen',
    purpose: 'De vermoeidheid van het weekend laten zakken voor de nieuwe week begint.',
    stopSignals: [],
    facts: 'recovery',
  },
};
