// The ways to do a training: Friday asks for endurance uphill, not for a treadmill. The role says why one is
// preferred over another. Plain data and no union of keys, so a new way needs no change of the model
// (ActivityModality in models/sessionMeasures.ts).

import { flatVersionText } from '../text/flatVersion';
import type { SportId } from './sports';

interface ModalitySource {
  label: string;
  url?: string;
}

export type ModalityRole = 'PRIMARY' | 'EQUIVALENT' | 'CROSS_TRAINING' | 'FALLBACK' | 'LATER_PHASE';

export const ROLE_LABEL: Record<ModalityRole, string> = {
  PRIMARY: 'Beste keuze',
  EQUIVALENT: 'Ook goed',
  CROSS_TRAINING: 'Andere sport',
  FALLBACK: 'Als het niet anders kan',
  LATER_PHASE: 'Later in je plan',
};

// Which fields the log form shows for this way of training.
interface ModalityFields {
  distance?: boolean;
  /** The incline of the treadmill in percent, from which the app estimates the elevation. */
  inclinePercent?: boolean;
  /** Elevation by hand or GPS. */
  elevation?: boolean;
  elevationLoss?: boolean;
  /** Floors or steps of the StairMaster. */
  steps?: boolean;
  cadence?: boolean;
  power?: boolean;
  backpackWeight?: boolean;
  terrain?: boolean;
}

export interface ModalityDefinition {
  key: string;
  label: string;
  role: ModalityRole;
  environment: 'outdoor' | 'treadmill' | 'indoor' | 'rest';
  garminProfile?: string;
  how: string;
  // The minutes of the example in `how`, for a way that alternates.
  rhythm?: { runMin: number; walkMin: number };
  why: string;
  whenNotIdeal?: string[];
  garminNote?: string;
  fields: ModalityFields;
  /** Shown but not to be chosen: it belongs to a later phase (LATER_PHASE). */
  locked?: boolean;
  sources?: ModalitySource[];
}

const PUBMED_RUN_BIKE_CROSS: ModalitySource = { label: 'PubMed, hardlopen vs. fietsen cross-training review', url: 'https://pubmed.ncbi.nlm.nih.gov/42267259/' };
const PUBMED_INCLINE_WALKING: ModalitySource = { label: 'PubMed, inclined treadmill walking', url: 'https://pubmed.ncbi.nlm.nih.gov/21200344/' };
const PUBMED_STAIR_CLIMBING: ModalitySource = { label: 'PubMed, trapklimmen en cardiorespiratoire fitheid', url: 'https://pubmed.ncbi.nlm.nih.gov/28009784/' };
const PUBMED_DOWNHILL_1: ModalitySource = { label: 'PubMed, downhill-preconditionering', url: 'https://pubmed.ncbi.nlm.nih.gov/28288187/' };
const PUBMED_DOWNHILL_2: ModalitySource = { label: 'PubMed, spierschade door afdalen', url: 'https://pubmed.ncbi.nlm.nih.gov/25693898/' };
const PUBMED_LOAD_CARRYING: ModalitySource = { label: 'PubMed, load-carriage training', url: 'https://pubmed.ncbi.nlm.nih.gov/22130400/' };
const PUBMED_LOADED_WALKING: ModalitySource = { label: 'PubMed, energiekosten van rugzaklopen', url: 'https://pubmed.ncbi.nlm.nih.gov/10774872/' };
const NKBV_FIT_FOR_MOUNTAINS: ModalitySource = { label: 'NKBV, fit de bergen in, conditie', url: 'https://nkbv.nl/kenniscentrum/fit-de-bergen-in-conditie.html' };
const NKBV_SAFE_HIKING: ModalitySource = { label: 'NKBV, veilig bergwandelen', url: 'https://nkbv.nl/kenniscentrum/veilig-bergwandelen.html?sfnsn=mo' };
const NKBV_FITNESS_EXERCISES: ModalitySource = { label: 'NKBV, oefeningen om je conditie te verbeteren', url: 'https://nkbv.nl/kenniscentrum/oefeningen-om-je-conditie-te-verbeteren.html' };
const GARMIN_INDOOR_ACCELEROMETER: ModalitySource = { label: 'Garmin, indoor snelheid/afstand via accelerometer', url: 'https://www8.garmin.com/manuals/webhelp/GUID-676967A0-1B23-4384-9BC9-76F3D643F1C8/EN-US/GUID-3A4C7C6C-1FE3-4EB5-B38E-3F744A5C1F00.html' };
const GARMIN_CYCLING_PERFORMANCE: ModalitySource = { label: 'Garmin, cycling performance metrics', url: 'https://www8.garmin.com/manuals/webhelp/GUID-676967A0-1B23-4384-9BC9-76F3D643F1C8/EN-US/GUID-44C7BB4B-EFF7-4A42-AC03-8A6AABB94807.html' };
const GARMIN_SMART_TRAINER: ModalitySource = { label: 'Garmin, smart trainer', url: 'https://www8.garmin.com/manuals/webhelp/GUID-676967A0-1B23-4384-9BC9-76F3D643F1C8/EN-US/GUID-5956B2AD-038A-4998-860B-032081F18F61.html' };
const PELOTON_HILL_REPEATS: ModalitySource = { label: 'Peloton, hill repeats techniek en opbouw', url: 'https://www.onepeloton.com/blog/hill-repeats' };
const OUTSIDE_INCLINE_TREADMILL: ModalitySource = { label: 'Outside, incline-intervallen op de treadmill', url: 'https://run.outsideonline.com/training/treadmill-workout-incline/' };
const TRAILRUNNER_MOUNTAIN_TRAINING: ModalitySource = { label: 'Trail Runner Mag, specifiek trainen voor bergrennen', url: 'https://www.trailrunnermag.com/training/trail-tips-training/specific-training-for-mountain-running/' };
const RUNINFINITE_VERTICAL_GAIN: ModalitySource = { label: 'Run Infinite, hoeveel D+ is genoeg in training', url: 'https://runinfinite.com/training-for-vertical-gain/' };
const MARATHONHANDBOOK_TEN_PERCENT: ModalitySource = { label: 'Marathon Handbook, de 10%-regel voor mijlage-opbouw', url: 'https://marathonhandbook.com/the-10-percent-rule/' };

const TUESDAY_MODALITIES: ModalityDefinition[] = [
  {
    key: 'run_outdoor',
    label: 'Hardlopen, buiten',
    role: 'PRIMARY',
    environment: 'outdoor',
    garminProfile: 'Run',
    how: 'Continu rustig lopen. RPE 3-4/10, gesprekstempo, volledige zinnen blijven mogelijk. Geen PR najagen, ook de laatste minuten moeten nog gecontroleerd voelen.',
    why: 'Traint direct de hardloop-specifieke mechaniek en running economy, en bouwt tegelijk de aerobe basis op. Blijft daarom de standaard zolang hardloopverbetering een apart doel is naast fietsen.',
    whenNotIdeal: ['duidelijke beenpijn', 'ongewoon hoge impactgevoeligheid', 'de vorige krachtsessie maakte normaal lopen lastig'],
    fields: { distance: true, elevation: true },
    sources: [],
  },
  {
    key: 'run_treadmill',
    label: 'Hardlopen, loopband',
    role: 'EQUIVALENT',
    environment: 'treadmill',
    garminProfile: 'Treadmill',
    how: 'Zelfde geplande duur, RPE 3-4/10. Houd de helling laag als het doel specifiek een rustige duurloop is (niet bergconditie), gebruik snelheid om een natuurlijke, ontspannen loopcadans te houden.',
    why: 'Geeft precieze controle over tempo en omgeving terwijl je toch blijft hardlopen.',
    garminNote: 'Indoor snelheid/afstand zijn gebaseerd op de accelerometer en kunnen verbeteren na kalibratie.',
    fields: { distance: true, inclinePercent: true, elevation: true },
    sources: [GARMIN_INDOOR_ACCELEROMETER],
  },
  {
    key: 'bike_outdoor',
    label: 'Fietsen, buiten',
    role: 'CROSS_TRAINING',
    environment: 'outdoor',
    garminProfile: 'Bike',
    how: 'Grotendeels continu trappen, RPE 3-4/10, gesprek blijft makkelijk. Maak van elke heuvel geen sprint, rustige, soepele cadans in een makkelijke/gemiddelde versnelling.',
    why: 'Goede aerobe training met minder impact, nuttig voor afwisseling, extra duurvermogen, of wanneer je de belasting op de benen even wilt verlagen.',
    garminNote: 'Gebruik niet blindelings je hardloop-LTHR-zones voor fietsen, veel Garmins ondersteunen aparte sportprofielen/zones. Cycling Daily Suggested Workouts vereisen een fiets-VO2max-schatting, waarvoor mogelijk een vermogensmeter nodig is.',
    fields: { distance: true, elevation: true, cadence: true, power: true },
    sources: [PUBMED_RUN_BIKE_CROSS, GARMIN_CYCLING_PERFORMANCE],
  },
  {
    key: 'bike_indoor',
    label: 'Fietsen, binnen',
    role: 'CROSS_TRAINING',
    environment: 'indoor',
    garminProfile: 'Bike Indoor',
    how: 'RPE 3-4, continu rustig fietsen. Geen noodzaak om afstand na te jagen.',
    why: 'Zeer goed te controleren, laag-impact aerobe training.',
    garminNote: 'Met een compatibele smart trainer kan Garmin afhankelijk van de ondersteuning interacteren met weerstand/targets.',
    fields: { cadence: true, power: true },
    sources: [GARMIN_SMART_TRAINER],
  },
  {
    key: 'run_walk',
    label: 'Hardlopen en wandelen afgewisseld',
    role: 'FALLBACK',
    environment: 'outdoor',
    garminProfile: 'Run',
    how: 'Bijvoorbeeld: 4 min rustig lopen, 1 min wandelen, herhalen tot de geplande duur, de exacte verhouding mag variëren.',
    rhythm: { runMin: 4, walkMin: 1 },
    why: 'Behoudt een hardloop-specifieke prikkel maar verlaagt de continue impact en vermoeidheid.',
    whenNotIdeal: ['geen, dit is zelf al de lichtere optie'],
    fields: { distance: true },
    sources: [],
  },
];

const FRIDAY_MODALITIES: ModalityDefinition[] = [
  {
    key: 'incline_treadmill',
    label: 'Wandelen, loopband op helling',
    role: 'PRIMARY',
    environment: 'treadmill',
    garminProfile: 'Treadmill',
    how: 'Werkgebied: helling ±8-15%, snelheid ±4-5,5 km/u, RPE 4-5/10. Dit zijn bereiken, geen verplichte combinatie, 15% + 5,5 km/u kan veel te zwaar zijn. Kies een combinatie die je de hele geplande tijd gecontroleerd volhoudt. Niet aan de handgrepen hangen.',
    why: 'Bergop lopen verhoogt de metabole vraag sterk, ook bij een rustig wandeltempo, een goede cardiovasculaire prikkel met behoud van een wandelbeweging.',
    whenNotIdeal: ['traint geen excentrische afdaalbelasting, technisch terrein of balans op oneffen ondergrond'],
    garminNote: 'Garmin weet niet dat de band bijvoorbeeld op 12% staat, Total Ascent is hier geen betrouwbare D+-bron. De D+ is daarom een schatting uit afstand × helling%, zo gelabeld.',
    fields: { distance: true, inclinePercent: true, elevation: true },
    sources: [PUBMED_INCLINE_WALKING],
  },
  {
    key: 'hill_hike',
    label: 'Wandelen met hoogteverschil, buiten',
    role: 'PRIMARY',
    environment: 'outdoor',
    garminProfile: 'Hike / outdoor wandelen',
    how: 'Wandel/hike een route met beschikbare klimmen en dalingen. Houd de inspanning rustig en gecontroleerd.',
    why: 'Specifieker dan een treadmill: echte stijging, échte daling, oneffen ondergrond, wisselende staplengte, balans, de daadwerkelijke hikingbeweging.',
    fields: { distance: true, elevation: true, elevationLoss: true, terrain: true, backpackWeight: true },
    sources: [NKBV_FIT_FOR_MOUNTAINS, NKBV_SAFE_HIKING],
  },
  {
    key: 'stairmaster',
    label: 'Traplopen, StairMaster',
    role: 'EQUIVALENT',
    environment: 'indoor',
    garminProfile: 'Stair Stepper',
    how: 'Continu gecontroleerd stappen, RPE 4-5. Maak er geen full-out intervalsessie van en leun niet zwaar op de handvatten. Forceer niet exact de treadmill-duur als StairMaster duidelijk meer lokale beenvermoeidheid geeft, de bedoelde prikkel en hoe zaterdag (Benen B) daarna gaat, wegen zwaarder dan minuten exact matchen.',
    why: 'Elke stap lijkt op een herhaalde step-up en geeft een sterke verticale beenuithoudingsprikkel. NKBV noemt step-ups specifiek als bergvoorbereiding.',
    whenNotIdeal: ['lijkt minder op normale hikinggang dan incline treadmill', 'geen technisch terrein of echte afdaling'],
    garminNote: '"Verdiepingen" verschillen per machine, behandel dit niet automatisch als gestandaardiseerde D+, en meng machine-vertical niet met echte buiten-D+.',
    fields: { steps: true },
    sources: [NKBV_FITNESS_EXERCISES, PUBMED_STAIR_CLIMBING],
  },
  {
    key: 'outdoor_stairs',
    label: 'Traplopen, buiten',
    role: 'EQUIVALENT',
    environment: 'outdoor',
    garminProfile: 'Hike / Stair Stepper',
    how: 'Klim in een gecontroleerd wandeltempo, daal gecontroleerd af, herhaal. Houd het grotendeels rustig.',
    why: 'Voegt zowel herhaald klimmen als écht afdalen toe. De afdaalcomponent is relevant omdat trekken excentrisch remmen bevat, langdurig afdalen kan krachtverlies en spierpijn geven, terwijl geleidelijke eerdere blootstelling daar juist weerstand tegen opbouwt.',
    whenNotIdeal: ['repetitief', 'traptreden-afdaling is niet identiek aan een alpien pad', 'wordt snel te intensief als het sprints worden'],
    fields: { elevation: true, elevationLoss: true },
    sources: [PUBMED_DOWNHILL_1, PUBMED_DOWNHILL_2],
  },
  {
    key: 'trail_hike',
    label: 'Wandelen op oneffen paden',
    role: 'EQUIVALENT',
    environment: 'outdoor',
    garminProfile: 'Hike / Trail Run',
    how: 'Kies bos, zand, duinen, wortels, rotsen of ander onverhard terrein.',
    why: 'Ook met bescheiden D+ waardevol: traint voetplaatsing, enkel-/voettolerantie, balans, terreingevoel en tijd op de benen. NKBV benadrukt dat bergterrein zwaarder is dan vlakke paden en adviseert onverhard wandelen als voorbereiding.',
    whenNotIdeal: ['beoordeel deze sessie niet alleen op D+, duur, terreinmoeilijkheid en RPE tellen net zo mee'],
    fields: { distance: true, elevation: true, elevationLoss: true, terrain: true },
    sources: [NKBV_FIT_FOR_MOUNTAINS],
  },
  {
    key: 'walking_hill_repeats',
    label: 'Wandelen, heuvel op en af herhalen',
    role: 'EQUIVALENT',
    environment: 'outdoor',
    garminProfile: 'Hike',
    how: 'Bijv.: 10 min rustige warming-up, dan herhaald 5 min doelgericht omhoog + rustig gecontroleerd omlaag, afsluiten met 10 min rustig, binnen de geplande totale duur.',
    why: 'Haalt betekenisvolle D+ en D− uit één klein lokaal heuveltje. Geen zware hardloop-heuvelherhalingen: het doel is bergconditie zonder Benen B te slopen, geen VO2max-training.',
    fields: { elevation: true, elevationLoss: true },
    sources: [],
  },
  {
    key: 'loaded_hike',
    label: 'Wandelen met rugzak',
    role: 'LATER_PHASE',
    environment: 'outdoor',
    garminProfile: 'Hike',
    how: 'Hoort bij de bergtocht vanaf Bergcapaciteit: daar staat per week hoeveel kilo. Op deze dag nog zonder rugzak, zodat de opbouw klopt.',
    why: 'Onderzoek naar load-carriage-training vond het grootste effect wanneer progressieve rugzakbelasting werd toegevoegd naast aerobe en krachttraining. Rugzaklopen verhoogt bovendien de metabole kosten en verandert de bewegingsvraag.',
    fields: { distance: true, elevation: true, elevationLoss: true, backpackWeight: true, terrain: true },
    locked: true,
    sources: [PUBMED_LOAD_CARRYING, PUBMED_LOADED_WALKING],
  },
  {
    key: 'bike_easy_friday',
    label: 'Fietsen',
    role: 'FALLBACK',
    environment: 'outdoor',
    garminProfile: 'Bike',
    how: 'Rustig, continu fietsen, alleen wanneer heuvels/treadmill/trap niet beschikbaar zijn, of om de belasting op de onderbenen tijdelijk te verlagen.',
    why: 'Behoudt aerobe training wanneer geen andere optie beschikbaar is.',
    whenNotIdeal: ['reproduceert geen hikinggang, D+-beenuithouding, voet-/enkelbelasting, excentrisch afdalen of rugzakdragen, telt niet mee als bergspecifieke D+-gereedheid'],
    fields: { distance: true, cadence: true, power: true },
    sources: [],
  },
];

const HILL_INTERVAL_MODALITIES: ModalityDefinition[] = [
  {
    key: 'hill_repeats_outdoor',
    label: 'Hardlopen, buiten op een heuvel',
    role: 'PRIMARY',
    environment: 'outdoor',
    garminProfile: 'Run',
    how: 'Zoek een helling waar je 1 minuut hard omhoog kunt lopen. Wandel of jog daarna rustig terug naar beneden. Het aantal herhalingen staat in je plan.',
    why: 'Combineert een sterke loop-specifieke snelheidsprikkel met opbouwende D+, de helling verlaagt bovendien de impact per stap t.o.v. vlakke sprints.',
    whenNotIdeal: ['geen toegang tot een bruikbare helling', 'acute beenpijn of ongewone impactgevoeligheid'],
    fields: { distance: true, elevation: true, cadence: true },
    sources: [PELOTON_HILL_REPEATS],
  },
  {
    key: 'incline_treadmill_intervals',
    label: 'Hardlopen, loopband op helling',
    role: 'EQUIVALENT',
    environment: 'treadmill',
    garminProfile: 'Treadmill',
    how: 'Zet de loopband op 4-5% helling. Loop 1 minuut hard, zet daarna helling en snelheid flink omlaag voor de 2 minuten rust. Niet aan de handgrepen hangen.',
    why: 'Even effectief als buiten heuvelrennen voor de snelheids- en D+-prikkel, en volledig los van weer of beschikbaar terrein te plannen.',
    garminNote: 'Total Ascent is op een treadmill niet betrouwbaar. D+ is een schatting uit afstand × helling%.',
    fields: { distance: true, inclinePercent: true, elevation: true, cadence: true },
    sources: [OUTSIDE_INCLINE_TREADMILL, GARMIN_INDOOR_ACCELEROMETER],
  },
  {
    key: 'stairmaster_intervals',
    label: 'Traplopen, StairMaster',
    role: 'FALLBACK',
    environment: 'indoor',
    garminProfile: 'Stair Stepper',
    how: 'Alleen als er geen heuvel of loopband is: 1 minuut stevig traplopen, dan 2 minuten rustig doorstappen. Telt als wandelen, niet als hardlopen.',
    why: 'Behoudt de verticale beenprikkel wanneer de primaire opties niet beschikbaar zijn.',
    whenNotIdeal: ['mist de loop-specifieke snelheidscomponent van buiten/treadmill'],
    fields: { steps: true },
    sources: [],
  },
  {
    key: 'hill_blocks_flat',
    label: flatVersionText.way,
    role: 'FALLBACK',
    environment: 'outdoor',
    garminProfile: 'Run',
    how: flatVersionText.blocksHow,
    why: flatVersionText.blocksWhy,
    whenNotIdeal: [flatVersionText.notIdeal],
    fields: { distance: true, elevation: true, cadence: true },
    sources: [],
  },
];

const LONG_RUN_MODALITIES: ModalityDefinition[] = [
  {
    key: 'long_run_outdoor',
    label: 'Hardlopen, buiten',
    role: 'PRIMARY',
    environment: 'outdoor',
    garminProfile: 'Run',
    how: 'Rustig, gelijkmatig tempo (RPE 3-4/10), gesprekstempo blijft mogelijk. Stukjes wandelen ertussen mag (run/walk), vooral bergop. Volg de geplande minuten.',
    why: 'De klassieke marathon-lange-duurloop: bouwt aerobe uithouding en de mentale/fysieke gewenning aan lang op de been zijn.',
    whenNotIdeal: ['geen route met hoogteverschil beschikbaar en D+ is het hoofddoel deze week'],
    fields: { distance: true, elevation: true },
    sources: [MARATHONHANDBOOK_TEN_PERCENT],
  },
  {
    key: 'long_hike_outdoor',
    label: 'Wandelen met hoogtemeters, buiten',
    role: 'EQUIVALENT',
    environment: 'outdoor',
    garminProfile: 'Hike',
    how: 'Rustig tempo (RPE 3-4/10), route met zoveel mogelijk hoogteverschil. Volg de geplande minuten.',
    why: 'De vorm die het dichtst bij je tocht ligt: echte D+/D−, tijd op de benen, wisselend terrein, bouwt tegelijk marathon-uithouding en bergcapaciteit op.',
    fields: { distance: true, elevation: true, elevationLoss: true, terrain: true, backpackWeight: true },
    sources: [TRAILRUNNER_MOUNTAIN_TRAINING, RUNINFINITE_VERTICAL_GAIN],
  },
  {
    key: 'long_run_treadmill',
    label: 'Hardlopen, loopband',
    role: 'FALLBACK',
    environment: 'treadmill',
    garminProfile: 'Treadmill',
    how: 'Zelfde geplande duur en RPE 3-4/10, alleen bij slecht weer of wanneer buiten niet haalbaar is.',
    why: 'Behoudt de duurprikkel wanneer buiten geen optie is, al mist het de D+/terrein-specificiteit die deze sessie juist waardevol maakt.',
    whenNotIdeal: ['mist échte D+/D− en terreinwisseling, telt niet mee als bergspecifieke voorbereiding'],
    fields: { distance: true, inclinePercent: true, elevation: true },
    sources: [],
  },
  {
    key: 'long_run_flat',
    label: flatVersionText.way,
    role: 'FALLBACK',
    environment: 'outdoor',
    garminProfile: 'Run',
    how: flatVersionText.longHow,
    why: flatVersionText.longWhy,
    whenNotIdeal: [flatVersionText.notIdeal],
    fields: { distance: true, elevation: true },
    sources: [],
  },
];

// Outside with elevation first; a treadmill or stairs when there are no hills.
const MOUNTAIN_HIKE_MODALITIES: ModalityDefinition[] = [
  {
    key: 'mountain_hike_outdoor',
    label: 'Wandelen met hoogtemeters, buiten',
    role: 'PRIMARY',
    environment: 'outdoor',
    garminProfile: 'Hike',
    how: 'Rustig tempo (RPE 3-4/10), met de rugzak van deze week. Zoek zoveel mogelijk hoogteverschil, omhoog en omlaag. Geen heuvels? Herhaal een helling, trap of duin.',
    why: 'De training die het dichtst bij je tocht ligt: echte hoogtemeters, dalen, terrein en het gewicht op je rug.',
    fields: { distance: true, elevation: true, elevationLoss: true, terrain: true, backpackWeight: true },
    sources: [PUBMED_LOAD_CARRYING, PUBMED_DOWNHILL_1, NKBV_FIT_FOR_MOUNTAINS],
  },
  {
    key: 'mountain_hike_treadmill_stairs',
    label: 'Loopband op helling en trappen',
    role: 'FALLBACK',
    environment: 'treadmill',
    garminProfile: 'Treadmill',
    how: 'Wandelen op 10-15% helling met de rugzak, afgewisseld met trappen omlaag lopen voor het dalen.',
    why: 'Houdt de klimprikkel en de rugzak vast als buiten niet lukt.',
    whenNotIdeal: ['mist terrein en een lange, echte afdaling'],
    fields: { distance: true, inclinePercent: true, elevation: true, backpackWeight: true },
    sources: [PUBMED_INCLINE_WALKING, PUBMED_STAIR_CLIMBING],
  },
];

// Rest and recovery, whatever day the rest day falls on.
const SUNDAY_MODALITIES: ModalityDefinition[] = [
  {
    key: 'rest',
    label: 'Volledige rust',
    role: 'PRIMARY',
    environment: 'rest',
    how: 'Geen training.',
    why: 'Laat vermoeidheid dalen voordat maandag de volgende cyclus begint.',
    fields: {},
    sources: [],
  },
  {
    key: 'recovery_walk',
    label: 'Herstelwandeling',
    role: 'EQUIVALENT',
    environment: 'outdoor',
    garminProfile: 'Walk',
    how: 'Ontspannen tempo, geen tempo- of hartslagdoel.',
    why: 'Actief herstel zonder trainingsbelasting.',
    fields: { distance: true },
    sources: [],
  },
  {
    key: 'very_easy_bike',
    label: 'Zeer rustig fietsen',
    role: 'FALLBACK',
    environment: 'outdoor',
    garminProfile: 'Bike',
    how: 'RPE 1-2, zeer lichte versnelling. Voelt het als een training? Dan is het geen herstel meer.',
    why: 'Alternatieve lichte actieve-herstelvorm.',
    fields: { distance: true },
    sources: [],
  },
  {
    key: 'gentle_mobility',
    label: 'Zachte mobiliteit',
    role: 'FALLBACK',
    environment: 'indoor',
    how: 'Geen agressief stretchen, geen vermoeidheidsdoel.',
    why: 'Lichte beweging zonder trainingsbelasting.',
    fields: {},
    sources: [],
  },
];

// The same two bike entries as in the list above, by key, so there is one definition.
const CYCLING_MODALITIES: ModalityDefinition[] = ['bike_outdoor', 'bike_indoor']
  .map((key) => TUESDAY_MODALITIES.find((m) => m.key === key))
  .filter((m): m is ModalityDefinition => m !== undefined)
  .map((m) => (m.key === 'bike_outdoor'
    ? { ...m, label: 'Buiten', role: 'PRIMARY' as const, }
    : { ...m, label: 'Binnen', role: 'EQUIVALENT' as const, fields: { ...m.fields, distance: true } }));

export const MODALITIES_BY_TEMPLATE: Record<string, ModalityDefinition[]> = {
  tpl_bike: CYCLING_MODALITIES,
  tpl_easy_run: TUESDAY_MODALITIES,
  // Running only: a ride is no threshold run.
  tpl_intervals: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_hills_descent: HILL_INTERVAL_MODALITIES,
  tpl_fartlek: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_progression_run: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_recovery_run: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_walk_jog: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_walk_jog_long: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_ruck_walk: FRIDAY_MODALITIES.filter((m) => m.key === 'loaded_hike' || m.key === 'outdoor_stairs' || m.key === 'incline_treadmill')
    .map((m) => (m.key === 'loaded_hike' ? { ...m, label: 'Buiten met rugzak', role: 'PRIMARY' as const, locked: undefined, how: 'Stevig doorwandelen met de rugzak van deze week (deze winter rond 5 tot 6 kilo), heuvels of trappen als dat kan.' } : { ...m, role: 'EQUIVALENT' as const })),
  tpl_strides_run: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_tempo_run: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_race: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor'),
  tpl_test_run: TUESDAY_MODALITIES.filter((m) => m.key === 'run_outdoor' || m.key === 'run_treadmill'),
  tpl_bergconditie: FRIDAY_MODALITIES,
  tpl_herstel: SUNDAY_MODALITIES,
  // Under the key by which walkKind recognises a walk.
  tpl_walk: SUNDAY_MODALITIES.filter((m) => m.key === 'recovery_walk')
    .map((m) => ({ ...m, label: 'Wandelen', role: 'PRIMARY' as const, how: 'In je eigen tempo.', why: 'Bewegen zonder trainingsbelasting.' })),
  tpl_hill_intervals: HILL_INTERVAL_MODALITIES,
  tpl_long_run: LONG_RUN_MODALITIES,
  tpl_mountain_hike: MOUNTAIN_HIKE_MODALITIES,
  tpl_hike_day_one: MOUNTAIN_HIKE_MODALITIES,
};

export function getModalities(templateId: string): ModalityDefinition[] | undefined {
  return MODALITIES_BY_TEMPLATE[templateId];
}

export function getModality(templateId: string, key: string): ModalityDefinition | undefined {
  return getModalities(templateId)?.find((m) => m.key === key);
}

// The ways that do a training with climb on the flat, on purpose: the training then asks no climb. A new training with a
// flat version gets its way here, so that every screen follows one rule (engine/running/flatVersion.ts).
const FLAT_WAYS: ReadonlySet<string> = new Set(['hill_blocks_flat', 'long_run_flat']);

export const isFlatWay = (key: unknown): boolean => typeof key === 'string' && FLAT_WAYS.has(key);

export const flatWayOf = (templateId: string): string | undefined => getModalities(templateId)?.find((m) => isFlatWay(m.key))?.key;

/** The stored way when it is the flat version of this very training. A choice outlives a change of kind, so check it here. */
export const flatChoice = (templateId: string, stored: unknown): string | undefined => {
  const way = flatWayOf(templateId);
  return way !== undefined && stored === way ? way : undefined;
};

export function defaultModality(templateId: string): string | undefined {
  const modalities = getModalities(templateId);
  return modalities?.find((m) => m.role === 'PRIMARY' && !m.locked)?.key ?? modalities?.[0]?.key;
}

/** Whichever template lists it, for reading back what a log was (engine/history/sports.ts#logSport). */
export function findModalityByKey(key: string | undefined): ModalityDefinition | undefined {
  if (!key) return undefined;
  for (const list of Object.values(MODALITIES_BY_TEMPLATE)) {
    const found = list.find((m) => m.key === key);
    if (found) return found;
  }
  return undefined;
}

// The sport each way counts as, fixed per key and not guessed from the name: StairMaster intervals on a running day
// are hiking. Rest and mobility count as no sport.
const MODALITY_SPORT: Record<string, SportId | undefined> = {
  run_outdoor: 'running', run_treadmill: 'running', run_walk: 'running',
  bike_outdoor: 'cycling', bike_indoor: 'cycling', bike_easy_friday: 'cycling', very_easy_bike: 'cycling',
  incline_treadmill: 'hiking', hill_hike: 'hiking', stairmaster: 'hiking', outdoor_stairs: 'hiking', trail_hike: 'hiking',
  walking_hill_repeats: 'hiking', loaded_hike: 'hiking',
  hill_repeats_outdoor: 'running', incline_treadmill_intervals: 'running', stairmaster_intervals: 'hiking', hill_blocks_flat: 'running',
  long_run_outdoor: 'running', long_hike_outdoor: 'hiking', long_run_treadmill: 'running', long_run_flat: 'running',
  mountain_hike_outdoor: 'hiking', mountain_hike_treadmill_stairs: 'hiking',
  rest: undefined, recovery_walk: undefined, gentle_mobility: undefined,
};

export function modalitySport(key: string | undefined): SportId | undefined {
  if (!key) return undefined;
  if (key in MODALITY_SPORT) return MODALITY_SPORT[key];
  // Keys of older versions that are not in the list: read them from the name.
  if (isCyclingModality(key)) return 'cycling';
  if (/(^|_)run(_|$)/.test(key)) return 'running';
  if (/hike|walk/.test(key)) return 'hiking';
  return undefined;
}

/** For the test that every key has its sport. */
export function allModalityKeys(): string[] {
  return Object.values(MODALITIES_BY_TEMPLATE).flat().map((m) => m.key);
}
export function hasFixedSport(key: string): boolean {
  return key in MODALITY_SPORT;
}

export function isCyclingModality(key: string | undefined): boolean {
  return findModalityByKey(key)?.garminProfile?.startsWith('Bike') ?? false;
}
