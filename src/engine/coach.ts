// ASCEND — the coach's short lines: one sentence with today's training,
// and one reaction after you tick a training off. Fixed rules, no AI; the
// longer advice lives in engine/adviceEngine.ts and the weekly review in
// engine/weekReview.ts. A line only says what is true: ASCEND does not
// claim to adjust something it doesn't.
//
// Pure: no React, no IndexedDB.

import { buildSessionBrief } from './sessionBrief';
import { isShortTraining, SHORT_TRAINING_TEXT } from './shortTraining';
import { isStopPain, painReports, significantPain } from './pain';
import type { Program } from '../models/program';
import type { InjuryNote } from '../models/injury';
import { complaintPart, sameSpot } from './painComplaint';
import { isOpenOn, isSoreness } from './injuryKind';
import type { SessionLog, SessionTemplate } from '../models/training';
import { buildWorkoutPlan } from './workoutPlan';
import { progressionTarget } from './programLayout';
import { INTENSITY } from '../data/workoutStructure';
import { isLegHeavyTemplate } from './scheduler';
import { addDays } from '../utils/dates';
import { hasRole } from './templateRoles';
import { joinNL } from '../utils/joinNL';
import { hardLogOnEasy, type FitContext } from './activityFit';
import { sportOfLog } from './sportOfLog';
import { anySportDefinition } from '../data/sports';
import { customName } from './sports';

// The top of the planned effort, e.g. 4 for "RPE 3-4".
export function plannedRpeTop(template: SessionTemplate, date: string, program: Program | null | undefined): number | undefined {
  const plan = buildWorkoutPlan(template, date, program);
  const levels = plan?.timeline.filter((s) => s.kind !== 'strength' && !s.noTarget).map((s) => s.intensity) ?? [];
  if (levels.length === 0) return undefined;
  const m = INTENSITY[Math.max(...levels) as 1 | 2 | 3 | 4].rpe.match(/(\d+)(?:-(\d+))?/);
  return m ? Number(m[2] ?? m[1]) : undefined;
}

// Planned at most this effort: an easy session. Feeling light there is the
// point, never a sign it could be more.
export const EASY_RPE_TOP = 4;

function feltHeavy(log: SessionLog, template: SessionTemplate | undefined, program: Program | null | undefined): boolean {
  if (log.subjectiveFeel === 'worse') return true;
  if (log.rpe === undefined || !template) return false;
  const top = plannedRpeTop(template, log.completedDate, program);
  return top !== undefined && log.rpe >= top + 2;
}

export interface CoachLineInputs {
  template: SessionTemplate;
  date: string;
  program: Program | null | undefined;
  tomorrow: SessionTemplate[];
  yesterdayLogs: SessionLog[];
  templateById: Map<string, SessionTemplate>;
}

// De zone uit de feiten van de sessiebrief ("Zone 3"), zoals de Briefing en de missiekaart hem tonen.
function briefZone(template: SessionTemplate, date: string, program: Program | null | undefined, templateById: Map<string, SessionTemplate>): number | undefined {
  const fact = buildSessionBrief(template, date, program, { templates: [...templateById.values()] }).facts.find((f) => /^zone \d/i.test(f.value));
  return fact ? Number(/\d/.exec(fact.value)![0]) : undefined;
}

// One sentence for today's training, the most useful one first.
export function coachLineForToday({ template, date, program, tomorrow, yesterdayLogs, templateById }: CoachLineInputs): string {
  const note = progressionTarget(template, program, date)?.step.note ?? '';
  const soreYesterday = yesterdayLogs.flatMap((l) => significantPain(l).map((r) => r.area));
  // Een test of wedstrijd is geen training om in te korten: een "korte versie" bestaat niet.
  // Na pijn of een zware dag: bij een test liever een andere dag, bij een wedstrijd rustiger starten.
  if (hasRole(template, 'test') || hasRole(template, 'race')) {
    const heavy = yesterdayLogs.some((l) => feltHeavy(l, templateById.get(l.templateId), program));
    const tired = soreYesterday.length > 0 || heavy;
    if (hasRole(template, 'race')) {
      return tired
        ? 'Je benen zijn nog niet helemaal fris. Start rustiger dan je van plan was en bouw pas op als het lekker loopt.'
        : 'Warm goed in en start rustig. Loop de eerste kilometer niet te snel en bouw daarna op.';
    }
    return tired
      ? 'Een test op zware benen is geen goede meting. Voelt het inlopen zwaar, loop dan rustig en test een andere dag.'
      : 'Warm goed in en loop de eerste kilometer niet te snel. Dan laat de test zien wat je kunt.';
  }
  if (soreYesterday.length > 0) {
    return `Gisteren pijn aan je ${joinNL([...new Set(soreYesterday)].map((a) => a.toLowerCase()))}. Voelt het nog niet goed, neem dan de korte versie of verplaats de training.`;
  }
  const heavyYesterday = yesterdayLogs.find((l) => feltHeavy(l, templateById.get(l.templateId), program));
  if (heavyYesterday) {
    const heavyName = templateById.get(heavyYesterday.templateId)?.name;
    return `${heavyName ? `${heavyName} voelde gisteren zwaar` : 'Gisteren voelde zwaar'}. Begin rustig; gaat het vandaag niet, neem dan de korte versie.`;
  }
  if (/rustweek/i.test(note)) return 'Rustweek: korter en rustiger is precies goed. Zo komt de opbouw binnen.';
  if (/^Kort en fris|Minder volume/.test(note)) return 'Afbouwen voor de start: minder, maar wel in hetzelfde tempo. Fris aankomen is het doel.';

  const legsTomorrow = tomorrow.find((t) => isLegHeavyTemplate(t) && t.type !== 'recovery');
  switch (template.id) {
    case 'tpl_mountain_hike':
      return 'De belangrijkste training van de week. Rustig tempo, elk uur iets eten en drinken, en beheerst dalen.';
    case 'tpl_hike_day_one':
      return 'Dag 1 van 2: bewust rustig. Morgen moet je gewoon weer kunnen vertrekken.';
    case 'tpl_long_run':
      return 'De langste loop van de week. Rustig, op vermoeide benen is precies de bedoeling; wandelen bergop mag.';
    case 'tpl_stairs_down':
      return 'Een trappenhuis, duin of helling. Kleine passen en beheerst omlaag, niet rennen.';
    case 'tpl_ijktocht':
      return 'Een meting, geen wedstrijd. Zelfde route en rugzak, rustig tempo, horloge met hartslag aan.';
    case 'tpl_hill_intervals':
      return 'Kwaliteit boven aantal: hard bergop, rustig terug. Stop als je techniek rommelig wordt.';
    case 'tpl_lower_a':
      return legsTomorrow
        ? `Zware beendag. Morgen staat ${legsTomorrow.name}, dus houd een herhaling in de tank.`
        : 'Zware beendag. Techniek eerst.';
  }
  // Een training boven zone 2 (tempoloop): dezelfde praatregel als de Briefing (engine/sessionBrief.ts,
  // "Zone 3, korte zinnen"), nooit "hele zinnen" of "rustig" (profielen 14 november, punt F).
  const zone = template.type === 'cardio' || template.type === 'hiking' ? briefZone(template, date, program, templateById) : undefined;
  const legsNote = legsTomorrow ? ` Morgen staat ${legsTomorrow.name}.` : '';
  if (zone === 3) return `Stevig en gelijkmatig. Praten gaat in korte zinnen; lukt dat niet meer, dan loop je te hard.${legsNote}`;
  if (zone !== undefined && zone > 3) return `Hard in de zware stukken, rustig ertussen. Praten lukt dan nauwelijks.${legsNote}`;
  if (legsTomorrow && (template.type === 'cardio' || template.type === 'hiking')) {
    return `Houd het vandaag rustig: morgen staat ${legsTomorrow.name}.`;
  }
  if (template.type === 'strength') return 'Techniek eerst.';
  return 'Rustig en gelijkmatig. Kun je hele zinnen praten, dan zit je goed.';
}

// Days back in which the same sore spot counts as "again".
const PAIN_WINDOW_DAYS = 14;

// Pain comes first: it decides what tomorrow looks like. The same spot
// twice in two weeks is a pattern, worth writing down under Lichaam,
// where ASCEND takes it into account (engine/adviceEngine.ts#injuryAdvice).
// The pain-monitoring model (docs/onderzoek/Pijn spierpijn en vermoeidheid
// melden.md): up to 2 is fine if it is gone by the morning, 3 to 5 holds
// back building on that spot, above 5, worse while going on or on a bone
// means a stop.
// `injuries`: de klachten op Lichaam, met wat dit log er zelf aan toevoegt; zonder kennen we ze niet en blijft de uitnodiging om te melden staan.
function painReaction(log: SessionLog, history: SessionLog[], injuries?: readonly InjuryNote[]): string | undefined {
  const reports = painReports(log);
  if (reports.length === 0) return undefined;
  const stop = reports.filter(isStopPain);
  if (stop.length > 0) {
    const p = stop[0];
    const why = p.onBone ? 'op één plekje op het bot' : p.worseDuring ? 'die erger werd terwijl je doorging' : `van ${p.score} op 10`;
    return `Pijn aan je ${p.area.toLowerCase()} ${why}: de komende 2 dagen niet lopen of springen op die plek, fietsen en bovenlichaam mogen. Doet wandelen daarna nog pijn, of doet het 's nachts pijn, laat het dan onderzoeken.`;
  }
  const significant = significantPain(log);
  if (significant.length === 0) {
    return `Een beetje pijn aan je ${joinNL(reports.map((r) => r.area.toLowerCase()))}. Tot 2 op 10 mag, als het morgenochtend weer weg is. Morgen volgt de vraag hoe het gaat.`;
  }
  const areas = significant.map((r) => r.area);
  const since = addDays(log.completedDate, -PAIN_WINDOW_DAYS);
  const again = areas.filter((a) => history.some((l) => l.id !== log.id && l.completedDate >= since && l.completedDate <= log.completedDate && significantPain(l).some((r) => r.area === a)));
  const where = joinNL(areas.map((a) => a.toLowerCase()));
  if (again.length > 0) {
    const which = joinNL(again.map((a) => a.toLowerCase()));
    const known = !!injuries && again.every((a) => injuries.some((n) => isOpenOn(n, log.completedDate) && !isSoreness(n) && sameSpot(n, complaintPart(a), undefined)));
    const where2 = known ? 'Het staat bij Lichaam, daar houdt je planning er rekening mee.' : 'Meld het bij Lichaam, dan houdt je planning er rekening mee.';
    return `${which.charAt(0).toUpperCase()}${which.slice(1)} deed de afgelopen twee weken vaker pijn. ${where2} Wordt het erger, laat een fysiotherapeut ernaar kijken.`;
  }
  return `Pijn aan je ${where}. Trainen mag, zolang het morgenochtend niet erger is; de komende 2 weken blijft de opbouw op die plek gelijk. Scherpe pijn of pijn die erger wordt is een reden om te stoppen.`;
}

// One reaction after ticking a training off, based on what you filled in. `fit`: je hartslagzones en rustige
// tempo, zodat een harde loop bij een rustige training niet "zoals gepland" heet (engine/activityFit.ts).
export const UNDER_RANGE_TEXT = 'Opgeslagen. Een of meer sets bleven onder het bereik. Dat staat in het verloop van je training.';
export const EXTRA_TRAINING_TEXT = 'Opgeslagen als extra training.';
export const HARD_PLANNED_TEXT = 'Dit telt zwaarder dan gepland. Houd je volgende training rustig.';
export const HARD_LOOSE_TEXT = 'Dit was geen rustige loop. Houd je volgende training rustig.';
// Een losse sport (zwemmen, padel, voetbal of een eigen sport) heeft geen plan, loop of korte versie: een eigen
// tak met zinnen die bij de sport passen (docs/visie/Ontwerp Losse sport.md, punt 3). `template` is het afgeleide
// sjabloon en bestaat alleen zolang de sport meetelt; zonder telt de sport nog niet mee.
export const SPORT_HEAVY_RPE = 7;
function sportReaction(log: SessionLog, template: SessionTemplate | undefined, off = false): string | undefined {
  const { countedSport, customSport } = sportOfLog(log);
  if (!countedSport && !customSport) return undefined;
  const label = countedSport ? anySportDefinition(countedSport).label : customName(customSport!);
  const counts = !!template && (!!template.countedSport || !!template.customSport);
  if (!counts) return off ? `Opgeslagen. ${label} telt niet mee.` : `Opgeslagen. ${label} telt nog niet mee.`;
  if (log.subjectiveFeel === 'worse') return 'Slechter dan normaal, dat hoort erbij. Houd het morgen rustig; goed slapen en eten kan helpen.';
  if (log.rpe !== undefined && log.rpe >= SPORT_HEAVY_RPE) return countedSport === 'padel' || countedSport === 'football' ? 'Zwaar gespeeld. Morgen liever geen zware beendag.' : 'Zwaar geweest. Morgen liever geen zware beendag.';
  if (log.plannedSessionId) return 'Gedaan zoals afgesproken.';
  const legs = template!.baseStressProfile?.lowerBodyLoad;
  if (legs === 'none' || legs === 'light') return `Opgeslagen. ${label} telt mee voor je week, nauwelijks voor je benen.`;
  return `Opgeslagen. ${label} telt mee voor je benen en je week.`;
}

export function coachReaction(log: SessionLog, template: SessionTemplate | undefined, program: Program | null | undefined, history: SessionLog[] = [], fit: Pick<FitContext, 'hr' | 'easyPace'> & { sessionMinutes?: number; sportOff?: boolean; injuries?: readonly InjuryNote[] } = {}): string {
  const pain = painReaction(log, history, fit.injuries);
  if (pain) return pain;
  const sport = sportReaction(log, template, fit.sportOff);
  if (sport) return sport;
  if (!template || template.type === 'recovery') return 'Goed dat je bewoog. Licht en rustig is precies de bedoeling van vandaag.';
  const top = plannedRpeTop(template, log.completedDate, program);
  // Zwaar of slechter gaat voor: dat zegt iets over morgen, ook na een korte training.
  if (log.rpe !== undefined && top !== undefined && log.rpe >= top + 2) {
    return `Zwaarder dan gepland (zwaarte ${log.rpe}, gepland tot ${top}). Volgende keer iets rustiger? Voelt het weer zo, neem dan de korte versie.`;
  }
  if (log.subjectiveFeel === 'worse') return 'Slechter dan normaal, dat hoort erbij. Houd het morgen rustig; goed slapen en eten kan helpen.';
  // Hard gelopen bij een rustige training: gemeten, niet ingevuld. Los (niet gepland) is het harder dan rustig.
  const hard = hardLogOnEasy(log, template, program, fit);
  // Het getal stond al op de kaart Van je horloge: hier wat het betekent (Pathfinder, 15 november).
  if (hard) return log.plannedSessionId ? HARD_PLANNED_TEXT : HARD_LOOSE_TEXT;
  // Eén drempel, één zin: onder de helft van de werksets of de duur is een korte training (engine/shortTraining.ts).
  // De oude tweede drempel (70 procent, "Korter dan gepland") is vervallen (besluit 2026-11-14-profielen-klein.md).
  if (isShortTraining(log, template, program, fit.sessionMinutes)) return SHORT_TRAINING_TEXT;
  // Niet gepland is ook niet "zoals gepland" of "lichter dan gepland" (profiel horloge, punt 2).
  if (!log.plannedSessionId) return EXTRA_TRAINING_TEXT;
  if (log.rpe !== undefined && top !== undefined && top > EASY_RPE_TOP && log.rpe <= top - 3) {
    return 'Lichter dan gepland. Dat kan een teken zijn dat je sterker wordt. Bouw het rustig verder op.';
  }
  // Een oefening die onder het bereik bleef is niet "zoals gepland" (I-260); het verloop van de training heeft de sets.
  if (log.forgeLog?.some((e) => e.kind === 'onder')) return UNDER_RANGE_TEXT;
  return 'Gedaan zoals gepland. Zo bouw je op.';
}
