import type { Program } from '../models/program';
import { START_PLANNED_MINUTES } from './beginnerLadder';
import type { SessionTemplate, PlannedSession } from '../models/training';
import type { Objective } from '../models/objectives';
import { makeId } from '../utils/id';
import { addDays, mondayOfWeek, resolveProgramWeek, todayISO } from '../utils/dates';
import { activeSwaps, layoutPhases, patternForWeek } from '../engine/planning/programLayout';
import { DYNAMIC_WARMUP, COOLDOWN_UPPER, COOLDOWN_LOWER, COOLDOWN_RUN, COOLDOWN_RECOVERY } from './stretches';
import { HIKE_DAY_ONE_LADDER, MOUNTAIN_HIKE_LADDER } from './hikeLadder';
import { TENT_PACK_KG, packMilestone } from '../engine/goals/gr5Profile';
import { defaultRolesOf } from './templateRoles';
import { wholeBodyText } from '../text/wholeBody';
import { WHOLE_BODY_EXERCISES } from './wholeBody';

// The templates of the fixed week. How long and hard a session is in a certain week follows from weeklyProgression
// and the phase (engine/planning/programProgression.ts).
// Saturday and Sunday are heavy back to back on purpose: training on tired legs is the point, so the 48-hour rule
// makes an exception there, and Monday is the rest day. tpl_lower_b and tpl_bergconditie are no longer planned but
// stay defined, because older logs point at them.

// The roles come from one table (data/templateRoles.ts).
function withRoles(templates: SessionTemplate[]): SessionTemplate[] {
  return templates.map((t) => {
    const roles = defaultRolesOf(t.id);
    return roles.length > 0 ? { ...t, roles } : t;
  });
}

// The same explanation and load for the short and the long one.
const WALK_JOG_NOTES =
  'Begin met een paar minuten wandelen. Dan om de beurt joggen en wandelen. Joggen is hier heel rustig hardlopen: je kunt er hele zinnen bij praten. Een extra wandelstuk mag altijd, dat hoort bij het plan.';
const WALK_JOG_STRESS: SessionTemplate['baseStressProfile'] = { lowerBodyLoad: 'light', impact: 'light', eccentricLoad: 'none', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'light' };

/**
 * A backup leaves out a template that equals the one here and names only its id. An id therefore never leaves this list
 * (storage/core/migrationsLean.test.ts), or older backups could no longer put it back.
 */
export function buildTemplates(): SessionTemplate[] {
  return withRoles([
    {
      id: 'tpl_upper_a',
      name: 'Bovenlichaam A',
      type: 'strength',
      focus: 'Borst • Rug • Schouders',
      durationVariants: { full: 75, short: 45, minimum: 20 },
      // Tuesday and not Thursday: Bovenlichaam A and B train the same muscles and need about 48 hours between them.
      defaultDayOfWeek: 2,
      notes: 'Strength + Hypertrophy. Sets & gewicht bijgehouden in MacroFactor, MacroFactor bepaalt de gymprogressie.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_UPPER,
      baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
      exercises: [
        { id: 'ex1', exerciseName: 'Barbell Bench Press', sets: 4, reps: '6-8', priority: 'core' },
        { id: 'ex2', exerciseName: 'Bent-Over Underhand Grip Barbell Row', sets: 4, reps: '8-10', priority: 'core' },
        { id: 'ex3', exerciseName: 'Barbell Overhead Press', sets: 3, reps: '8-10', priority: 'core' },
        { id: 'ex4', exerciseName: 'Underhand Grip Cable Lat Pulldown', sets: 3, reps: '10-12', priority: 'accessory' },
        { id: 'ex5', exerciseName: 'Standing Dumbbell Lateral Raise', sets: 3, reps: '12-15', priority: 'accessory' },
        { id: 'ex6', exerciseName: 'Cable V-Bar Triceps Pushdown', sets: 3, reps: '12-15', priority: 'optional' },
        { id: 'ex7', exerciseName: 'Dumbbell Preacher Curl', sets: 3, reps: '12-15', priority: 'optional' },
      ],
    },
    {
      id: 'tpl_lower_a',
      name: 'Benen A (zwaar)',
      type: 'strength',
      focus: 'Squat • RDL • Hamstrings • Single-leg',
      durationVariants: { full: 75, short: 45, minimum: 20 },
      defaultDayOfWeek: 3,
      // Endurance of the legs for the mountains comes from walking, hiking and the pack, not from more repetitions
      // here. This session adds strength and control while lowering.
      notes:
        'Belangrijkste lower strength-training van de week. Sets & gewicht bijgehouden in MacroFactor. Lange-duur beenuithouding voor de berg bouw je primair op via wandelen/hiken/rugzaktraining, deze sessie is een aanvulling daarop (kracht, excentrische controle), geen vervanging.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_LOWER,
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'none' },
      exercises: [
        { id: 'ex8', exerciseName: 'Barbell Back Squat', sets: 4, reps: '5-8', priority: 'core', notes: 'Of Leg Press, als het rek bezet is.' },
        { id: 'ex9', exerciseName: 'Barbell Romanian Deadlift', sets: 3, reps: '8-10', priority: 'core' },
        { id: 'ex10', exerciseName: 'Seated Hamstring Curl', sets: 3, reps: '10-12', priority: 'accessory' },
        { id: 'ex11', exerciseName: 'Bulgarian Split Squat', sets: 3, reps: '8-10', priority: 'accessory' },
        { id: 'ex13b', exerciseName: 'Step-Down', sets: 3, reps: '8-10 per been', priority: 'accessory', notes: 'Gecontroleerd excentrisch: langzaam neer.' },
        { id: 'ex12', exerciseName: 'Pin-Loaded Leg Press Calf Raise', sets: 3, reps: '12-15', priority: 'optional' },
        { id: 'ex13', exerciseName: 'Plank', sets: 3, reps: '45s', priority: 'optional' },
      ],
    },
    {
      id: 'tpl_upper_b',
      name: 'Bovenlichaam B',
      type: 'strength',
      focus: 'Borst • Rug • Armen',
      durationVariants: { full: 75, short: 45, minimum: 20 },
      defaultDayOfWeek: 5,
      notes: 'Strength + Hypertrophy. Sets & gewicht bijgehouden in MacroFactor.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_UPPER,
      baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
      exercises: [
        { id: 'ex14', exerciseName: 'Pin-Loaded Machine Chest Press', sets: 4, reps: '6-8', priority: 'core' },
        { id: 'ex15', exerciseName: '45° Incline Dumbbell Press', sets: 3, reps: '8-10', priority: 'core' },
        { id: 'ex16', exerciseName: 'Chest-Supported Dumbbell Row', sets: 4, reps: '8-10', priority: 'core' },
        { id: 'ex17', exerciseName: 'Neutral Grip Machine-Assisted Pull-Up', sets: 3, reps: '8-10', priority: 'core', notes: 'Of Underhand Grip Cable Lat Pulldown.' },
        { id: 'ex18', exerciseName: 'Standing Dumbbell Lateral Raise', sets: 3, reps: '12-15', priority: 'accessory' },
        { id: 'ex19', exerciseName: 'Incline Hammer Curl', sets: 3, reps: '12-15', priority: 'optional' },
        { id: 'ex20', exerciseName: 'Overhead Triceps Extension', sets: 3, reps: '12-15', priority: 'optional' },
      ],
    },
    {
      id: 'tpl_lower_b',
      name: 'Benen B',
      type: 'strength',
      focus: 'Onderlichaam',
      durationVariants: { full: 70, short: 40, minimum: 20 },
      // No fixed day: the weekend of hills and the long run took its place. It stays defined for older logs.
      notes:
        'MacroFactor bepaalt de daadwerkelijke belasting, niet per definitie lichter dan Benen A. Hiking-specifiek: step-ups, step-downs, single-leg, kuiten/soleus. Lange-duur beenuithouding voor de berg bouw je primair op via wandelen/hiken/rugzaktraining, deze sessie is een aanvulling daarop, geen vervanging.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_LOWER,
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'none' },
      exercises: [
        { id: 'ex21', exerciseName: 'Goblet Squat', sets: 3, reps: '8-10', priority: 'core', notes: 'Lichter dan op Benen A.' },
        { id: 'ex22', exerciseName: 'Step-Up', sets: 3, reps: '10 per been', priority: 'core' },
        { id: 'ex22b', exerciseName: 'Step-Down', sets: 3, reps: '8-10 per been', priority: 'accessory', notes: 'Gecontroleerd excentrisch: langzaam neer.' },
        { id: 'ex23', exerciseName: 'Seated Single Leg Hamstring Curl', sets: 3, reps: '10-12', priority: 'accessory' },
        { id: 'ex24', exerciseName: 'Seated Pin-Loaded Machine Calf Raise', sets: 3, reps: '12-15', priority: 'accessory' },
        { id: 'ex25', exerciseName: 'Side Plank', sets: 3, reps: '45s', priority: 'optional', notes: 'Per kant.' },
      ],
    },
    // No fixed day: only a week with one strength training beside three runs has it (engine/running/thirdRun.ts). The load of
    // tpl_lower_a, so it keeps the same distance from the hard runs.
    {
      id: 'tpl_full_body',
      name: wholeBodyText.name,
      type: 'strength',
      focus: wholeBodyText.focus,
      durationVariants: { full: 75, short: 45, minimum: 20 },
      notes: wholeBodyText.notes,
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_LOWER,
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'moderate', cardioLoad: 'none' },
      exercises: WHOLE_BODY_EXERCISES.map((e) => ({ ...e })),
    },
    {
      id: 'tpl_easy_run',
      name: 'Rustige duurloop',
      type: 'cardio',
      focus: 'Aerobe basis',
      durationVariants: { full: 35, short: 20 },
      // The day after Benen A, so light for the legs, and well before the hill intervals on Saturday.
      defaultDayOfWeek: 4,
      cardioTarget: { zone: 'RPE 3-4', targetDurationMin: 35 },
      notes:
        "RPE 3-4/10, rustig / conversational pace, volledige zinnen kunnen praten. Geen PR's. Horloge + borstband gebruiken. Doel: aerobe basis, efficiënter leren hardlopen, conditie verbeteren zonder woensdag te slopen.",
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'light', impact: 'moderate', eccentricLoad: 'none', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'moderate' },
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 30, note: 'Wennen' },
        { weekInPhase: 2, targetMinutes: 35, note: 'Opbouw' },
        { weekInPhase: 3, targetMinutes: 40, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 27, note: 'Rustweek (25-30 min)' },
      ],
    },
    {
      id: 'tpl_bergconditie',
      name: 'Bergop wandelen',
      type: 'hiking',
      focus: 'Incline of hike, D+ opbouw',
      durationVariants: { full: 50, short: 30 },
      // No fixed day: tpl_hill_intervals took its place. It stays defined for older logs.
      outdoorTarget: { targetElevationM: 400 },
      notes:
        'Optie A, incline treadmill: helling 8-15%, snelheid ±4-5,5 km/u, RPE 4-5/10, niet aan de handgrepen hangen. Optie B, buiten hiken: liefst hoogteverschil, rustig tempo, D+ en tijd op de benen bijhouden. Voorlopig voornamelijk rustige aerobe training. Horloge + borstband gebruiken. Zijn de benen erg vermoeid? Maak deze sessie lichter.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'light', eccentricLoad: 'light', intensity: 'moderate', upperBodyLoad: 'none', cardioLoad: 'moderate' },
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 45, note: 'Wennen' },
        { weekInPhase: 2, targetMinutes: 50, note: 'Opbouw' },
        { weekInPhase: 3, targetMinutes: 60, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 40, note: 'Rustweek (35-45 min)' },
      ],
    },
    {
      id: 'tpl_hill_intervals',
      name: 'Heuvelintervallen',
      type: 'cardio',
      focus: 'Snelheid × D+, bergop intervaltraining',
      durationVariants: { full: 45, short: 30 },
      defaultDayOfWeek: 6,
      cardioTarget: { zone: 'RPE 8-9 op de herhalingen, volledig herstel ertussen' },
      notes:
        'Herhalingen van 30-90 sec bergop (buiten) of op een treadmill op 4-5% helling, op hoge inspanning (RPE 8-9), met ruime rust/rustig afdalen ertussen. Bouwt tegelijk loopsnelheid/-kracht én D+ voor je tocht op, dit is de kwaliteitssessie van de week, geen rustige duurloop. Minder impact op de knieën/enkels dan vlakke sprints, dankzij de helling.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      // Uphill is mostly concentric and the walk down in between is easy, so the eccentric load stays low.
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'heavy', eccentricLoad: 'light', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'heavy' },
      // Two heavy leg days in a row are intended here.
      pairingOverride: [
        { withTemplateId: 'tpl_long_run', verdict: 'prefer' },
        { withTemplateId: 'tpl_mountain_hike', verdict: 'prefer' },
      ],
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 35, note: 'Wennen' },
        { weekInPhase: 2, targetMinutes: 40, note: 'Opbouw' },
        { weekInPhase: 3, targetMinutes: 45, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 30, note: 'Rustweek, rustig' },
      ],
    },
    {
      id: 'tpl_long_run',
      name: 'Lange duurloop',
      type: 'hiking',
      // Counts as running; the type 'hiking' only keeps the outdoor fields and elevation in the log.
      sport: 'running',
      focus: 'Uithouding × D+, richting marathon en je tocht',
      durationVariants: { full: 75, short: 45 },
      defaultDayOfWeek: 7,
      outdoorTarget: { targetElevationM: 300 },
      notes:
        'De langste sessie van de week, op vermoeide benen na zaterdag, precies die specificiteit is het doel, niet een fout. Rustig tempo (RPE 3-4/10), De minuten bouwen vanzelf op, nooit meer dan 10% boven je langste loop van de afgelopen maand. Buiten met D+ heeft de voorkeur boven een vlakke route, dit is de sessie die het meest direct naar je tocht vertaalt.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      // The longest session, on tired legs and with real descent: heavy for the legs in spite of the easy pace.
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'moderate', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'heavy' },
      pairingOverride: [{ withTemplateId: 'tpl_hill_intervals', verdict: 'prefer' }],
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 50, note: 'Wennen, rustig tempo' },
        { weekInPhase: 2, targetMinutes: 60, note: 'Opbouw' },
        { weekInPhase: 3, targetMinutes: 70, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 45, note: 'Rustweek (35-45 min, D+ ook lager)' },
      ],
    },
    // The long Sunday from Bergcapaciteit on (PATTERN_SWAPS in engine/planning/programLayout.ts). Duration and
    // elevation are in data/hikeLadder.ts. The pack is left out there on purpose: it climbs to the pack weight of
    // your goal and never in the same week as the elevation (engine/goals/packLadder.ts). No fixed day: the hike
    // takes the place of the session it replaces.
    {
      id: 'tpl_mountain_hike',
      name: 'Bergtocht',
      type: 'hiking',
      sport: 'hiking',
      focus: 'Tijd op de benen × D+ en D− × rugzak, richting je tocht',
      durationVariants: { full: 180, short: 90 },
      outdoorTarget: { targetElevationM: 500, backpackWeightKg: 6 },
      cardioTarget: { zone: 'Zone 1-2, RPE 3-4: je kunt blijven praten' },
      notes:
        'Een lange wandeling met zoveel mogelijk hoogteverschil, omhoog en omlaag, met de rugzak van deze week. Rustig tempo, eten en drinken onderweg zoals tijdens je tocht. Geen heuvels in de buurt? Herhaal een helling, een trap of een duin, of loop het stijgende deel op de loopband en het dalen op een trap. Ga je mee met stokken? Loop er in de tochten van deze weken al mee, dan weten je schouders en polsen wat ze moeten doen.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_LOWER,
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'heavy', intensity: 'low', upperBodyLoad: 'light', cardioLoad: 'moderate' },
      pairingOverride: [
        { withTemplateId: 'tpl_hill_intervals', verdict: 'prefer' },
        { withTemplateId: 'tpl_hike_day_one', verdict: 'prefer' },
      ],
      weeklyProgression: MOUNTAIN_HIKE_LADDER.map((step) => ({ ...step })),
    },
    // In Expeditieklaar Saturday is the first of two hiking days in a row, paired with the hike of Sunday on purpose.
    // The same pack, because on a trek you carry your tent every day, but less elevation (data/hikeLadder.ts).
    {
      id: 'tpl_hike_day_one',
      name: 'Wandeldag 1 van 2',
      type: 'hiking',
      sport: 'hiking',
      focus: 'Twee dagen achter elkaar: morgen weer op pad',
      durationVariants: { full: 150, short: 90 },
      outdoorTarget: { targetElevationM: 400, backpackWeightKg: 8 },
      cardioTarget: { zone: 'Zone 1-2, RPE 3: bewust rustig, morgen volgt dag 2' },
      notes:
        'De eerste van twee wandeldagen, zoals op je tocht. Rustiger dan zondag, met hoogteverschil en dezelfde rugzak als morgen. Het doel is niet deze dag zwaar maken, maar morgen op vermoeide benen weer kunnen vertrekken. Slaap je er een nacht tussen in je tent, dan oefen je ook tent opzetten, koken en slapen, precies wat je onderweg elke dag doet.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_LOWER,
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'moderate', intensity: 'low', upperBodyLoad: 'light', cardioLoad: 'moderate' },
      pairingOverride: [{ withTemplateId: 'tpl_mountain_hike', verdict: 'prefer' }],
      weeklyProgression: HIKE_DAY_ONE_LADDER.map((step) => ({ ...step })),
    },
    {
      id: 'tpl_herstel',
      name: 'Herstelwandeling',
      type: 'recovery',
      focus: 'Rust of rustig wandelen',
      durationVariants: { full: 45 },
      defaultDayOfWeek: 1,
      notes: 'Geen zware training, geen hardlopen, geen zware incline. 30-60 min rustig wandelen is prima. Doel: herstellen van het zware weekend (heuvelintervallen + lange duurloop), frisse start van de nieuwe week.',
      // No warm-up: too light to need one.
      cooldown: COOLDOWN_RECOVERY,
      baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'none' },
    },
    // A plain walk, the default under "Wandelen" in a separate training (engine/forge/session/adHocGroups.ts). The
    // type 'recovery' keeps it from counting as a hard training of the week (engine/week/fullWeek.ts).
    {
      id: 'tpl_walk',
      name: 'Wandeling',
      type: 'recovery',
      focus: 'Een gewone wandeling',
      durationVariants: { full: 45 },
      cooldown: COOLDOWN_RECOVERY,
      baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'none' },
    },
    // Takes the place of the easy run in the weeks before a race that comes before the main goal
    // (engine/running/raceBlock.ts), so it has no fixed day.
    {
      id: 'tpl_tempo_run',
      name: 'Tempoloop',
      type: 'cardio',
      sport: 'running',
      focus: 'Drempeltempo, richting je wedstrijd',
      durationVariants: { full: 45, short: 30 },
      notes:
        'Rustig inlopen, dan blokken rond je drempel: comfortabel zwaar, je kunt nog korte zinnen zeggen (RPE 6-7, zone 3). Niet harder dan dat: het gaat om lang volhouden, niet om snel. Uitlopen. Houdt je wedstrijdtempo bij, telt ook gewoon als looptraining voor je doel.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'moderate', eccentricLoad: 'light', intensity: 'moderate', upperBodyLoad: 'none', cardioLoad: 'heavy' },
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 40, note: 'Wennen aan drempeltempo' },
        { weekInPhase: 2, targetMinutes: 45, note: 'Iets langer op drempel' },
        { weekInPhase: 3, targetMinutes: 50, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 35, note: 'Rustweek' },
      ],
    },
    // Takes the place of the hills on Saturday in the race block (engine/running/raceBlock.ts). Intervals of 2
    // minutes or longer raise VO2max more than easy running (Milanović 2015, Wen 2019; 4 x 4 minutes, Helgerud 2007).
    {
      id: 'tpl_intervals',
      name: 'Intervallen',
      type: 'cardio',
      sport: 'running',
      focus: 'Snelheid voor je wedstrijd: lange blokken rond je 5 km-tempo',
      durationVariants: { full: 55, short: 40 },
      cardioTarget: { zone: 'Zone 4 in de blokken, ongeveer je 5 km-tempo' },
      notes:
        'Rustig inlopen met een paar versnellingen. Dan blokken van 4 minuten hard: zone 4, ongeveer je 5 km-tempo, alleen nog losse woorden. Ertussen 3 minuten rustig joggen. Uitlopen. Gelijkmatig: het laatste blok even snel als het eerste.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'heavy', eccentricLoad: 'light', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'heavy' },
      pairingOverride: [{ withTemplateId: 'tpl_long_run', verdict: 'prefer' }],
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 50, note: 'Wennen' },
        { weekInPhase: 2, targetMinutes: 55, note: 'Vier blokken' },
        { weekInPhase: 3, targetMinutes: 60, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 45, note: 'Rustweek' },
      ],
    },
    // Some Saturdays (engine/running/raceBlock.ts#saturdayTemplate): hills followed by a controlled descent. A few
    // short descents protect against muscle damage for weeks, but after 6 to 9 weeks without one that is gone
    // (repeated bout effect).
    {
      id: 'tpl_hills_descent',
      name: 'Heuvelsprints en afdalen',
      type: 'cardio',
      sport: 'running',
      focus: 'Bergop snelheid, daarna gecontroleerd afdalen voor je tocht',
      durationVariants: { full: 45, short: 30 },
      outdoorTarget: { targetElevationM: 150 },
      notes:
        'Opwarmen, dan een paar keer 1 minuut hard bergop met wandelend terug. Daarna het nieuwe deel: rustig en beheerst naar beneden, telkens opnieuw. Een trappenhuis af (met de lift of rustig omhoog), een duin af, of een heuvel af. Kleine pasjes, knieën licht gebogen, niet rennen. De eerste keren geeft dit spierpijn in je bovenbenen; dat is precies de prikkel, en het wordt snel minder.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'heavy', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'moderate' },
      pairingOverride: [
        { withTemplateId: 'tpl_long_run', verdict: 'prefer' },
        { withTemplateId: 'tpl_mountain_hike', verdict: 'prefer' },
      ],
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 35, note: 'Kort afdalen' },
        { weekInPhase: 2, targetMinutes: 40, note: 'Op en af' },
        { weekInPhase: 3, targetMinutes: 45, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 35, note: 'Rustweek, kort afdalen' },
      ],
    },
    // Proposed as an extra training after good weeks (engine/history/extraRun.ts). No fixed day: it gets the day
    // furthest from the heavy leg days.
    {
      id: 'tpl_strides_run',
      name: 'Duurloop met versnellingen',
      type: 'cardio',
      sport: 'running',
      focus: 'Extra rustige kilometers, plus soepel snel leren lopen',
      durationVariants: { full: 35, short: 25 },
      cardioTarget: { zone: 'RPE 3-4, de versnellingen soepel snel' },
      notes:
        'Rustig in zone 2, net als je rustige duurloop. Aan het eind 6 versnellingen van 20 seconden: rustig optrekken tot ongeveer je 5 km-tempo, ontspannen, niet sprinten. Ertussen wandelen of heel rustig joggen tot je weer op adem bent. Een extra loop maakt je week langer zonder dat één loop te lang wordt.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'light', impact: 'moderate', eccentricLoad: 'none', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'moderate' },
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 30, note: 'Extra loop' },
        { weekInPhase: 2, targetMinutes: 35, note: 'Extra loop' },
        { weekInPhase: 3, targetMinutes: 35, note: 'Extra loop' },
        { weekInPhase: 4, targetMinutes: 25, note: 'Rustweek' },
      ],
    },
    // The other choices for the extra training (engine/history/extraRun.ts): one per week, by what your goal needs
    // most, and only after Akkoord.
    {
      id: 'tpl_fartlek',
      name: 'Fartlek',
      type: 'cardio',
      sport: 'running',
      focus: 'Snelheid, speels: korte harde stukken in een rustige loop',
      durationVariants: { full: 40, short: 30 },
      cardioTarget: { zone: 'Rustig, met stukken van 1 minuut op 5 tot 10 km-tempo' },
      notes:
        'Rustig inlopen, dan stukken van 1 minuut hard: ongeveer je 5 tot 10 km-tempo, alleen losse woorden. Ertussen anderhalve minuut rustig. Op gevoel mag: een lantaarnpaal of bocht als eindpunt. Uitlopen. Sneller dan je tempoloop, zodat de twee niet hetzelfde trainen.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'light', impact: 'moderate', eccentricLoad: 'none', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'moderate' },
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 35, note: 'Wennen' },
        { weekInPhase: 2, targetMinutes: 40, note: 'Iets meer stukken' },
        { weekInPhase: 3, targetMinutes: 40, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 30, note: 'Rustweek' },
      ],
    },
    {
      id: 'tpl_progression_run',
      name: 'Progressieve duurloop',
      type: 'cardio',
      sport: 'running',
      focus: 'Tempo: rustig beginnen, het laatste stuk iets steviger',
      durationVariants: { full: 45, short: 30 },
      cardioTarget: { zone: 'Zone 2, het laatste stuk zone 3' },
      notes:
        'Begin rustig in zone 2. Het laatste stuk (10 tot 20 minuten, staat in je plan) iets steviger, zone 3: korte zinnen lukken nog. Niet harder dan dat, en de laatste minuten weer rustig. Oefent tempo houden op vermoeide benen, zonder een zware training te worden.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'light', impact: 'moderate', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'none', cardioLoad: 'moderate' },
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 40, note: 'Wennen' },
        { weekInPhase: 2, targetMinutes: 45, note: 'Opbouw' },
        { weekInPhase: 3, targetMinutes: 45, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 35, note: 'Rustweek' },
      ],
    },
    {
      id: 'tpl_recovery_run',
      name: 'Herstelloop',
      type: 'cardio',
      sport: 'running',
      focus: 'Heel rustig losdraaien',
      durationVariants: { full: 25, short: 20 },
      cardioTarget: { zone: 'Zone 1, RPE 2-3' },
      notes:
        'Heel rustig, langzamer dan je rustige duurloop. Geen tempo, geen doel. Voelen je benen zwaar, dan mag je wandelen of hem overslaan.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'light', impact: 'light', eccentricLoad: 'none', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'light' },
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 25, note: 'Herstel' },
        { weekInPhase: 2, targetMinutes: 25, note: 'Herstel' },
        { weekInPhase: 3, targetMinutes: 25, note: 'Herstel' },
        { weekInPhase: 4, targetMinutes: 20, note: 'Rustweek' },
      ],
    },
    // The beginner start (BEGINNER_SWAPS in engine/planning/programLayout.ts) puts these in the place of the easy and
    // the long run. Two templates with the same content, so each keeps the place of its own run (SLOT_OF) and can go
    // back when the start is over.
    {
      id: 'tpl_walk_jog',
      name: 'Wandelen en joggen',
      type: 'cardio',
      sport: 'running',
      focus: 'Wennen aan lopen',
      durationVariants: { full: START_PLANNED_MINUTES.tpl_easy_run, short: 15 },
      cardioTarget: { zone: 'Rustig, praten kan' },
      notes: WALK_JOG_NOTES,
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: WALK_JOG_STRESS,
    },
    {
      id: 'tpl_walk_jog_long',
      name: 'Lang wandelen en joggen',
      type: 'cardio',
      sport: 'running',
      focus: 'Je langste training van de week, rustig',
      durationVariants: { full: START_PLANNED_MINUTES.tpl_long_run, short: 20 },
      cardioTarget: { zone: 'Rustig, praten kan' },
      notes: WALK_JOG_NOTES,
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: WALK_JOG_STRESS,
    },
    // For a period without a gym (engine/forge/exercises/noGym.ts), which puts it in the place of a strength
    // training. No fixed day.
    {
      id: 'tpl_bodyweight',
      name: 'Eigen gewicht',
      type: 'strength',
      focus: 'Benen, borst en kuiten zonder toestel',
      durationVariants: { full: 20, short: 15 },
      notes:
        'Een korte sessie zonder sportschool, 15 tot 20 minuten. Rustig tempo, twee herhalingen over aan het eind van elke set. Lunges zonder gewicht. Kuitheffingen op een trede of een stoeprand.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_LOWER,
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'light', eccentricLoad: 'light', intensity: 'low', upperBodyLoad: 'light', cardioLoad: 'light' },
      exercises: [
        { id: 'bw1', exerciseName: 'Eccentric Squat', sets: 3, reps: '10-15', priority: 'core', notes: 'Zonder gewicht, langzaam naar beneden.' },
        { id: 'bw2', exerciseName: 'Reverse Lunge', sets: 3, reps: '8-10 per been', priority: 'core', notes: 'Zonder gewicht.' },
        { id: 'bw3', exerciseName: 'Push-Up', sets: 3, reps: '8-15', priority: 'core', notes: 'Te zwaar? Met je handen op een bank of tafel.' },
        { id: 'bw4', exerciseName: 'Bodyweight Calf Raise', sets: 3, reps: '15-20', priority: 'accessory' },
      ],
    },
    // For a period without a gym with hills nearby (engine/forge/exercises/noGym.ts), in the weeks where sprints do
    // not fit. No fixed day.
    {
      id: 'tpl_hill_easy',
      name: 'Rustige heuvelloop',
      type: 'cardio',
      focus: 'Rustig lopen met een heuvel erin',
      durationVariants: { full: 35, short: 25 },
      cardioTarget: { zone: 'RPE 3-4, ook bergop' },
      notes:
        'Een rustige loop met een heuvel of een trap erin. Bergop in je eigen rustige tempo, bergaf wandelend of in kleine pasjes. Geen afdalen in tempo en geen sprints.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'light', impact: 'moderate', eccentricLoad: 'light', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'moderate' },
    },
    // Proposed when your last descent was three weeks ago or longer, or as the last known descent before a trek
    // (engine/route/descentClock.ts). Only Akkoord plans it. Five to ten minutes of descent, so moderate for the legs
    // and not heavy.
    {
      id: 'tpl_stairs_down',
      name: 'Trap af',
      type: 'hiking',
      sport: 'hiking',
      focus: 'Korte afdaalprikkel voor je bovenbenen',
      durationVariants: { full: 20, short: 15 },
      notes:
        'Vijf minuten rustig inlopen. Dan tien minuten dalen: een trappenhuis af (met de lift of rustig omhoog), een duin af of een helling af, telkens opnieuw. Kleine passen, knieën licht gebogen, niet rennen. Ongeveer 30 verdiepingen of 100 meter dalen is genoeg. De eerste keer geeft dit spierpijn in je bovenbenen; dat is de prikkel, en het wordt snel minder.',
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'light', eccentricLoad: 'moderate', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'light' },
    },
    // The same route or stairs with the same pack at an easy pace every six to eight weeks
    // (engine/route/calibrationTrek.ts), to compare with yourself. Only Akkoord plans it.
    {
      id: 'tpl_ijktocht',
      name: 'IJktocht',
      type: 'hiking',
      sport: 'hiking',
      focus: 'Een vaste meting: dezelfde route, dezelfde rugzak, rustig tempo',
      durationVariants: { full: 60, short: 45 },
      notes:
        'Loop je vaste ijkroute: een heuvelroute of een trappenhuis dat je elke keer weer kunt doen. Neem dezelfde rugzak als vorige keer en loop rustig, je kunt hele zinnen praten. Draag je horloge met hartslag, zodat ASCEND je klimtempo en je hartslag in het laatste deel kan vergelijken. Duw niet om sneller te zijn: het gaat om wat je op hetzelfde rustige tempo doet. Morgenochtend vraagt ASCEND hoe je benen zijn.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'light', eccentricLoad: 'moderate', intensity: 'low', upperBodyLoad: 'light', cardioLoad: 'moderate' },
    },
    {
      id: 'tpl_ruck_walk',
      name: 'Rugzakwandeling',
      type: 'hiking',
      sport: 'hiking',
      focus: 'Lang onderweg met een rugzak, zonder de klap van hardlopen',
      durationVariants: { full: 75, short: 45 },
      outdoorTarget: { backpackWeightKg: 5 },
      notes:
        'Stevig doorwandelen met de rugzak van deze week, heuvels of trappen als dat kan. Deze winter begin je licht, rond 5 tot 6 kilo; het gewicht klimt in kleine stappen naar je rugzakdoel. Rustig, je kunt hele zinnen praten. Bouwt uren onderweg en het dragen van een rugzak op, met veel minder belasting voor je benen dan een loop. Nooit zwaarder dan de rugzak van je bergtocht die week.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'light', eccentricLoad: 'light', intensity: 'low', upperBodyLoad: 'light', cardioLoad: 'moderate' },
      weeklyProgression: [
        { weekInPhase: 1, targetMinutes: 60, note: 'Wennen' },
        { weekInPhase: 2, targetMinutes: 75, note: 'Langer onderweg' },
        { weekInPhase: 3, targetMinutes: 90, note: 'Zwaarste week' },
        { weekInPhase: 4, targetMinutes: 50, note: 'Rustweek' },
      ],
    },
    // A measurement in the race block (engine/running/raceBlock.ts), in the place of the easy or the tempo run.
    {
      id: 'tpl_test_run',
      name: 'Testloop 5 km',
      type: 'cardio',
      sport: 'running',
      focus: 'Je tempo meten',
      durationVariants: { full: 45 },
      notes:
        '10 minuten inlopen, dan 5 km zo snel als je gelijkmatig kunt volhouden, op een vlakke route. Uitlopen. Vul daarna alleen de 5 km in: afstand 5 en de tijd van de test, met de zwaarte die je voelde. Dan staat je echte tempo vast.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'moderate', eccentricLoad: 'light', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'heavy' },
    },
    {
      id: 'tpl_race',
      name: 'Wedstrijd',
      type: 'cardio',
      sport: 'running',
      focus: 'Je tussendoel',
      durationVariants: { full: 60 },
      notes:
        'Goed inlopen met een paar korte versnellingen. Start rustig, op een tempo dat je volhoudt, en versnel in de tweede helft als het gaat. Genieten: dit is waar je voor trainde.',
      warmup: DYNAMIC_WARMUP,
      cooldown: COOLDOWN_RUN,
      baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'heavy', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'heavy' },
    },
    // No fixed day: you log a ride when you cycle, and it is only planned when "Fietsen" is on and the week asks for
    // it.
    {
      id: 'tpl_bike',
      name: 'Fietstocht',
      type: 'cardio',
      sport: 'cycling',
      focus: 'Duurvermogen op de fiets',
      durationVariants: { full: 90, short: 45 },
      notes:
        'Grotendeels continu, RPE 3-4/10. Telt mee voor je conditie en, buiten met hoogtemeters, deels voor klimmen. Niet voor tijd op de benen, afdalen of rugzak dragen: daarvoor blijft hiken nodig. Binnen fietsen telt niet mee voor klimmen.',
      // Leg work without impact or eccentric load, so it is no heavy leg day for the 48-hour rule.
      baseStressProfile: { lowerBodyLoad: 'moderate', impact: 'none', eccentricLoad: 'none', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'moderate' },
    },
  ]);
}

// Starts on the Monday of this week, so week 1 fits today. Without a goal date these are the four phases as given;
// with a date storage/core/database.ts#syncProgramHorizon counts the phases back from it.

export function buildProgram(): Program {
  const startDate = mondayOfWeek(todayISO());
  return {
    id: 'prog_ascend',
    name: 'ASCEND PROGRAMMA',
    startDate,
    phases: layoutPhases(startDate, undefined, todayISO()),
  };
}

// The fixed week, repeated over the whole program.

function buildPlannedSessions(program: Program, templates: SessionTemplate[]): PlannedSession[] {
  const totalWeeks = program.phases.reduce((sum, p) => sum + p.weekCount, 0);
  const sessions: PlannedSession[] = [];
  // Nothing is planned on the days before the app was installed: otherwise a first start on a Saturday shows five
  // missed sessions.
  const firstDay = todayISO();
  const pattern = templates.filter((t) => t.defaultDayOfWeek);
  const swaps = activeSwaps(templates, {}, () => true);

  for (let week = 0; week < totalWeeks; week++) {
    const weekStart = addDays(program.startDate, week * 7);
    const phaseId = resolveProgramWeek(program, weekStart)?.phase.id;
    patternForWeek(pattern, templates, swaps, phaseId).forEach(({ template, dayOfWeek }, order) => {
      const date = addDays(weekStart, dayOfWeek - 1);
      if (date < firstDay) return;
      sessions.push({
        id: makeId('planned'),
        templateId: template.id,
        scheduledDate: date,
        weekStartDate: weekStart,
        status: 'planned',
        order,
      });
    });
  }
  return sessions;
}

// The ladder toward the GR5. Distance, elevation, descent, time on the legs, pack and days in a row take turns, so no
// part has to be finished first. Descent follows a step behind ascent, because tolerance for it builds more slowly.
// The ids are stored in the progress of the user (storage/goals/goalMilestoneSync.ts): never change them.

export function buildObjective(): Objective {
  const objectiveId = 'obj_gr5';
  const defs: [string, Objective['milestones'][number]['requirement']][] = [
    ['40 min rustig: hardlopen of stevig wandelen', { kind: 'duration', activityType: ['cardio', 'hiking'], minMinutes: 40 }],
    ['60 min bergconditie volhouden', { kind: 'duration', activityType: 'hiking', minMinutes: 60 }],
    ['15 km wandeling', { kind: 'distance', minKm: 15 }],
    ['Twee dagen achter elkaar (licht)', { kind: 'consecutiveDays', days: 2 }],
    ['300 D+', { kind: 'elevation', minMeters: 300 }],
    ['Lichte rugzaktocht: 8 kg, 10 km', { kind: 'backpack', minWeightKg: 8, minKm: 10 }],
    ['500 D+ / 300 D−', { kind: 'elevation', minMeters: 500, minLossMeters: 300 }],
    ['750 D+ / 500 D−', { kind: 'elevation', minMeters: 750, minLossMeters: 500 }],
    ['1000 D+ / 750 D−', { kind: 'elevation', minMeters: 1000, minLossMeters: 750 }],
    ['15 km + 1000 D+', { kind: 'distanceAndElevation', minKm: 15, minMeters: 1000 }],
    // The requirement follows the pack weight of the goal; storage/goals/goalMilestoneSync.ts sets your own goal
    // later.
    [packMilestone(TENT_PACK_KG).title, packMilestone(TENT_PACK_KG).requirement],
    ['Weekend bergsimulatie', { kind: 'manual' }],
    ['GR5 KLAAR', { kind: 'manual' }],
  ];

  return {
    id: objectiveId,
    name: 'GR5 / ALPENKLAAR',
    description: 'Opbouw richting een meerdaagse Alpine trektocht zoals de GR5, de Alpenfase uit je eigen schema.',
    milestones: defs.map(([title, requirement], i) => ({
      id: `${objectiveId}_m${i + 1}`,
      objectiveId,
      order: i + 1,
      title,
      requirement,
    })),
  };
}

export function buildDefaultProgramData() {
  const program = buildProgram();
  const templates = buildTemplates();
  const plannedSessions = buildPlannedSessions(program, templates);
  const objective = buildObjective();

  // No made-up history and no milestone reached beforehand.
  return {
    program,
    templates,
    plannedSessions,
    objectives: [objective],
    sessionLogs: [],
    milestoneProgress: [],
  };
}
