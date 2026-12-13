// ASCEND: het bergprofiel van de week: de belasting van elke dag, en één zin
// over de zwaarste dag en de ruimte tussen de beendagen.
//
// De maat is één en dezelfde als op Stand ("Belasting per week"): minuten maal
// inspanning (sessie-RPE, Foster e.a. 2001). Wat je deed telt met je eigen
// minuten en je eigen RPE (zonder RPE de geplande inspanning); wat nog komt
// telt met de geplande minuten en de geplande inspanning. Een training die
// niet gebeurd is (gemist, overgeslagen) telt niet, een rustdag is 0. De
// rekenregels zelf staan in `weeklyLoad` (engine/standing.ts); dit bestand
// verdeelt die per dag en voegt de beendagen toe. De eenheid heeft geen
// betekenis op zichzelf: de hoogte vergelijkt dagen en weken met elkaar.
//
// Een beendag is een dag met een training die zwaar is voor de benen
// (`isLegHeavyTemplate`: beenkracht, heuvelintervallen, lange duurloop,
// bergtocht). De ruimte ertussen komt uit dezelfde regel als de planner
// (`legSpacingDays`: 48 uur, na een tocht met veel dalen 72 uur). Het weekendblok
// (`isIntentionalBackToBack`: heuvelintervallen op zaterdag en de lange duurloop op
// zondag) plant de planner bewust, maar de zin noemt het eerlijk als te kort (I-375).
//
// Puur: geen React, geen IndexedDB.

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { addDays, daysBetween, mondayOfWeek, weekDates, weekdayLongNL } from '../utils/dates';
import { logDay, plannedByIdOf } from './logDay';
import { countsAsTraining } from './weekLogs';
import { isIntentionalBackToBack, isLegHeavyTemplate, isWeekendBlockPair, legSpacingDays } from './scheduler';
import { weeklyLoad, type LoadInputs } from './standing';
import { capitalize } from '../utils/capitalize';

export interface DayLoad {
  date: string;
  load: number; // minuten maal inspanning; 0 op een rustdag
  minutes: number;
  // Er is op deze dag iets gedaan (een log) of er komt nog iets (gepland).
  hasTraining: boolean;
  // Op deze dag staat een test met inlopen die in twee delen telt (standing.ts#LoadItem.split): de
  // hoogte is dan niet meer gewoon minuten maal zwaarte, en de uitleg zegt dat.
  split?: boolean;
  // De training die het zwaarst is voor de benen, als die er is.
  legTemplate?: SessionTemplate;
  // Een dag van een tocht: de wandeling die de tocht zelf plaatste. Tochtdagen
  // liggen bewust aaneen, daar hoort geen waarschuwing over rust bij.
  trekDay?: boolean;
}

export interface WeekProfileInputs extends Omit<LoadInputs, 'isRestWeek'> {
  weekStart: string;
}

// De zeven dagen van een week, van maandag tot zondag.
export function dayLoads(inputs: WeekProfileInputs): DayLoad[] {
  const monday = mondayOfWeek(inputs.weekStart);
  const current = mondayOfWeek(inputs.today);
  const offset = Math.round(daysBetween(current, monday) / 7);
  // weeklyLoad loopt van -weeksBack tot en met +weeksAhead rond de huidige week.
  // Voor de weergave telt een log op de dag van zijn geplande training (engine/logDay.ts);
  // de log zelf blijft ongemoeid, dit zijn kopieen met een andere dag voor deze som.
  const plannedById = plannedByIdOf(inputs.plannedSessions);
  const shown = inputs.logs.map((l) => {
    const day = logDay(l, plannedById);
    return day === l.completedDate ? l : { ...l, completedDate: day };
  });
  const weeks = weeklyLoad({ ...inputs, logs: shown }, Math.max(0, -offset), Math.max(0, offset));
  const week = weeks.find((w) => w.weekStart === monday);
  const byId = new Map(inputs.templates.map((t) => [t.id, t]));
  const logged = new Set(inputs.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const end = addDays(monday, 7);

  // Welke templates op welke dag staan (voor de beendagen), met dezelfde
  // keuze als weeklyLoad: wat gedaan is op de dag van doen, wat nog komt op
  // de geplande dag, en niets wat gemist of overgeslagen is. Staat een losse log
  // van een bron in voor een open training (engine/looseLog.ts), dan telt de
  // belasting één keer (weeklyLoad), maar de beendag blijft die van de geplande
  // training: haar template blijft hier staan.
  const templatesByDate = new Map<string, SessionTemplate[]>();
  const add = (date: string, t: SessionTemplate | undefined) => {
    if (!t || t.type === 'recovery') return;
    templatesByDate.set(date, [...(templatesByDate.get(date) ?? []), t]);
  };
  for (const l of shown) if (l.completedDate >= monday && l.completedDate < end) add(l.completedDate, byId.get(l.templateId));
  for (const s of inputs.plannedSessions) {
    if (s.scheduledDate < monday || s.scheduledDate >= end || s.scheduledDate < inputs.today) continue;
    if (s.status === 'skipped' || logged.has(s.id)) continue;
    add(s.scheduledDate, byId.get(s.templateId));
  }

  const trekDays = new Set(inputs.plannedSessions.filter((s) => s.leave?.role === 'placed' && s.status !== 'skipped').map((s) => s.scheduledDate));
  return weekDates(monday).map((date) => {
    const items = (week?.items ?? []).filter((i) => i.date === date);
    const legs = (templatesByDate.get(date) ?? []).filter(isLegHeavyTemplate);
    return {
      date,
      load: items.reduce((n, i) => n + i.load, 0),
      minutes: items.reduce((n, i) => n + i.minutes, 0),
      hasTraining: items.length > 0,
      ...(items.some((i) => i.split) ? { split: true } : {}),
      legTemplate: legs[0],
      ...(trekDays.has(date) ? { trekDay: true } : {}),
    };
  });
}

// "2 van 5 gedaan": wat gepland staat (zonder rustdagen; een overgeslagen
// training telt mee als gepland en niet gedaan, zoals in de weekterugblik,
// engine/weekLogs.ts#countsAsTraining) en wat daarvan een log heeft. Gedaan is
// nooit een vlag: een training is gedaan als er een log naar verwijst.
export function weekProgress(sessions: PlannedSession[], logs: SessionLog[], templateById: Map<string, SessionTemplate>, leftOut?: (id: string) => boolean): { done: number; total: number } {
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  let done = 0;
  let total = 0;
  for (const s of sessions) {
    if (!countsAsTraining(s, templateById.get(s.templateId), leftOut)) continue;
    total++;
    if (logged.has(s.id)) done++;
  }
  return { done, total };
}

// The time at the top of Week (done of total) lives in engine/weekLogs.ts#weekTime: the
// same sum as the weekly review, loose trainings included.

// --- de zin onder de kam ---------------------------------------------------------

const NUMBER_WORDS = ['geen', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes'];
const words = (n: number) => NUMBER_WORDS[n] ?? String(n);
// "Benen A (zwaar)" wordt "Benen A": de toevoeging hoort bij de lijst, niet bij de zin.
const shortName = (t: SessionTemplate) => t.name.replace(/\s*\([^)]*\)\s*$/, '');

// `around`: de zondag van de week ervoor en de maandag van de week erna (I-380). Een beendag daar telt mee voor
// de ruimte tussen paren, anders zegt de zin "ruim genoeg" terwijl er na de lange duurloop van zondag op
// maandag Benen A staat. Een rand telt alleen als hij direct aan de week grenst.
export function ridgeSentence(days: DayLoad[], today: string, around?: { before?: DayLoad; after?: DayLoad }): string {
  const peak = days.reduce<DayLoad | undefined>((best, d) => (d.load > (best?.load ?? 0) ? d : best), undefined);
  const past = (days.at(-1)?.date ?? today) < today;
  // Een voorbije week kan trainingen hebben gehad die niet telden (gemist, overgeslagen, een wandeling): "Deze week
  // staat er geen training" zou dan niet kloppen.
  if (!peak) return past ? 'Die week telde geen training mee in de belasting.' : 'Deze week staat er geen training.';
  const heaviest = `${capitalize(weekdayLongNL(peak.date))} ${past || peak.date < today ? 'was' : 'is'} je zwaarste dag.`;

  const own = days.filter((d) => d.legTemplate);
  const first = days[0];
  const last = days.at(-1);
  const before = around?.before?.legTemplate && first && daysBetween(around.before.date, first.date) === 1 ? around.before : undefined;
  const after = around?.after?.legTemplate && last && daysBetween(last.date, around.after.date) === 1 ? around.after : undefined;
  const legs = [...(before ? [before] : []), ...own, ...(after ? [after] : [])];
  // Zonder eigen beendag kan een rand geen paar vormen (de rand ligt dan minstens twee dagen van de volgende).
  if (own.length === 0) return `${heaviest} Geen zware beendag.`;
  if (legs.length === 1) return `${heaviest} Eén zware beendag: ${shortName(legs[0].legTemplate!)}. Je benen hebben ruimte.`;

  // Per paar opeenvolgende beendagen: genoeg ruimte volgens de regel van de planner?
  interface Pair { first: DayLoad; second: DayLoad; gap: number; need: number; intended: boolean; trek: boolean }
  const pairs: Pair[] = [];
  for (let i = 1; i < legs.length; i++) {
    const first = legs[i - 1];
    const second = legs[i];
    pairs.push({
      first, second,
      gap: daysBetween(first.date, second.date),
      // As the planner: the day after the long run only when the day before it was not a heavy leg day too.
      need: Math.max(legSpacingDays(first.legTemplate!, second.legTemplate!), i >= 2 && daysBetween(legs[i - 2].date, first.date) === 1 ? 1 : 0),
      // Two days of one tocht follow each other by design.
      trek: !!first.trekDay && !!second.trekDay,
      // Bewust achter elkaar is alleen echt achter elkaar: met een dag ertussen geldt de gewone regel (eigenaar 20 november).
      intended: (daysBetween(first.date, second.date) === 1 && isIntentionalBackToBack(first.legTemplate!, second.legTemplate!)) || (!!first.trekDay && !!second.trekDay),
    });
  }
  const names = (p: Pair) => `${shortName(p.first.legTemplate!)} en ${shortName(p.second.legTemplate!)}`;
  // "zit één dag", "zitten vier dagen": het werkwoord volgt het aantal dagen.
  const between = (p: Pair) => {
    const d = p.gap - 1;
    const verb = d > 1 ? (past ? 'zaten' : 'zitten') : past ? 'zat' : 'zit';
    return `${verb} ${d === 0 ? 'geen hele dag' : d === 1 ? 'één dag' : `${words(d)} dagen`}`;
  };

  // Het slechtste paar eerst (I-375): wat te kort is, ook het weekendblok dat bewust achter elkaar staat,
  // en pas daarna het krapste paar dat nog genoeg heeft. De dagen van één tocht en een bewust paar dat niet het
  // weekendblok is (de twee bergdagen van Expeditie) liggen echt bewust aaneen: daar kan de gebruiker niets aan doen.
  const fixed = (p: Pair) => p.trek || (p.intended && !isWeekendBlockPair(p.first.legTemplate!, p.second.legTemplate!));
  const short = pairs.filter((p) => !fixed(p) && p.gap <= p.need)
    .sort((a, b) => (a.gap - a.need) - (b.gap - b.need) || a.gap - b.gap || Number(a.intended) - Number(b.intended))[0];
  if (short) {
    const hours = (short.need + 1) * 24;
    const line = `${heaviest} Let op: tussen ${names(short)} ${between(short)}, liefst ${hours} uur.`;
    return short.intended && isWeekendBlockPair(short.first.legTemplate!, short.second.legTemplate!) ? `${line} Dat ${past ? 'was' : 'is'} het weekendblok, instelbaar bij Planning.` : line;
  }
  const regular = pairs.filter((p) => !fixed(p)).sort((a, b) => (a.gap - a.need) - (b.gap - b.need))[0];
  if (regular) {
    const margin = regular.gap - regular.need - 1;
    const verdict = margin >= 1 ? 'ruim genoeg' : 'net genoeg';
    return `${heaviest} Tussen ${names(regular)} ${between(regular)}, ${verdict}.`;
  }
  if (pairs.every((p) => p.trek)) return `${heaviest} De tochtdagen liggen bewust achter elkaar.`;
  return `${heaviest} ${names(pairs.find((p) => !p.trek) ?? pairs[0])} liggen bewust achter elkaar, op vermoeide benen.`;
}
