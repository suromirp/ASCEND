// What does not fit in a week, in words. `weekValidator` finds it, and here the findings of the shown week become
// concerns for Week: one line for the card, a plain fact below it and a short text for the row of each training. The
// check runs with `reportYours`, so a training that you or an accepted proposal locked counts too. A past week reports
// nothing.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { flatChoice } from '../../data/modalities';
import { weekText } from '../../text/week';
import { addDays, daysBetween, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { idHasRole, idIsTestOrRace } from '../planning/templateRoles';
import { chosenWayNow, isIntentionalBackToBack, isLooseLogSession, legHeavyDayBefore, legSpacingDays, looseLogIdOf, requiredSpacingDays } from '../planning/scheduler';
import { freeDaysOfWeek, validateWeeks, type CheckInput, type CheckRule, type Finding } from './weekValidator';
import { intensityOfLog, isSportLogSession, restHoursFor, sportDoneLine, sportLogIdOf } from '../history/sportDays';
import { anySportDefinition } from '../../data/sports';
import { sportOfLog } from '../history/sportOfLog';
import { NO_GYM_ASK } from '../forge/exercises/noGymGuard';
import { DAY_CAUSE_TEXT } from './dayRules';
import { ownTurnBeside, twiceWords } from './twiceInWeek';

/**
 * HARD-DAYS only occurs with a sport in the week: a fixed appointment set to Zwaar or a logged hard sport day. When
 * the length after a sport is changed only through a proposal, it stays until you give Akkoord.
 */
export const CONCERN_RULES: readonly CheckRule[] = ['LEAVE-OFF', 'ILL', 'NO-GYM', 'REST-DAY', 'LEG-SPACING', 'TWO-HARD-RUNS', 'HARD-DAYS', 'TEST-DAY', 'AFTER-TEST', 'ONE-LONG', 'LONG-APART', 'TEST-FRESH', 'TEST-REST', 'TWICE'];

interface ConcernText {
  // The same key as the finding, so it changes when something in the week changes.
  key: string;
  // The one sentence that names the problem, for the card, and the plain fact below it.
  headline: string;
  fact: string;
  // The short text per training in its row.
  notes: Record<string, string>;
}

/** A concern of the week check. It has a finding, and in Week a proposal with Akkoord. */
export interface CheckConcern extends ConcernText {
  rule: CheckRule;
  // The name of a proposal and its reason, for the `Advice`.
  title: string;
  why: string;
  finding: Finding;
  // You chose on Vandaag that this training stays (`weekKept`). Derived, never stored.
  kept?: boolean;
  plain?: undefined;
}

/**
 * A concern without a proposal in Week: the full week after days that went (`fullWeekConcern`). Its proposal is on
 * Vandaag.
 */
export interface PlainConcern extends ConcernText {
  rule: 'WEEK-FULL';
  plain: true;
  kept?: undefined;
}

export type WeekConcern = CheckConcern | PlainConcern;

export const dayName = (iso: string) => `${weekdayLongNL(iso)} ${Number(iso.slice(8, 10))}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// A test or race during an illness, a cold or while building back up. The first sentence must fit the heading: under
// "Je bent verkouden" never "Ziek train je niet". A race does not move and you choose whether you start. A test only
// moves with Akkoord.
function illTestWhy(cause: 'ill' | 'cold' | 'ramp', race: boolean): string {
  if (race) {
    const first = cause === 'ill' ? 'Ziek train je niet.' : cause === 'cold' ? 'Verkouden loop je geen wedstrijd voluit.' : 'In je opbouw na ziekte loop je nog niet voluit.';
    return `${first} Je wedstrijd schuift niet mee. Of je start, kies je zelf.`;
  }
  const first = cause === 'ill' ? 'Ziek zegt een testloop niets over je vorm.' : cause === 'cold' ? 'Verkouden zegt een testloop weinig over je vorm.' : 'In je opbouw na ziekte zegt een testloop weinig over je vorm.';
  return `${first} Hij schuift alleen met jouw Akkoord.`;
}

export function weekConcerns(input: CheckInput, weekStart: string): CheckConcern[] {
  const monday = mondayOfWeek(weekStart);
  const names = new Map(input.templates.map((t) => [t.id, t.name]));
  const byId = new Map(input.sessions.map((s) => [s.id, s]));
  // Legs for a test of next week are made fresh by a training of this week, so this week asks it already.
  // What you put on a holiday yourself was asked when you did it, and a new holiday names it in its proposal. A test
  // stays named.
  const chosenOnLeave = (f: Finding) => {
    const row = f.rule === 'LEAVE-OFF' ? byId.get(f.subjectId) : undefined;
    return row?.lock?.by === 'user' && !idIsTestOrRace(row.templateId, input.templates);
  };
  const inWeek = (start: string) => validateWeeks({ ...input, reportYours: true }, new Set([start])).filter((f) => CONCERN_RULES.includes(f.rule) && !chosenOnLeave(f));
  const nextTest = monday === mondayOfWeek(input.today) ? inWeek(addDays(monday, 7)).filter((f) => f.rule === 'TEST-FRESH') : [];
  const findings = [...inWeek(monday), ...nextTest];
  // The pseudo row of a loose leg strength log (`looseLegStrengthDays`) is in no list of planned trainings. Name and
  // day come from the log itself, or it would be called Training and fall on the Monday.
  for (const id of new Set(findings.flatMap((f) => f.sessionIds))) {
    const log = isLooseLogSession(id) ? input.logs.find((l) => l.id === looseLogIdOf(id)) : undefined;
    if (log) byId.set(id, { id, templateId: log.templateId, scheduledDate: log.completedDate, weekStartDate: mondayOfWeek(log.completedDate), status: 'planned', order: 99 } as PlannedSession);
  }
  const nameOf = (id: string) => names.get(byId.get(id)?.templateId ?? '') ?? 'Training';
  const dateOf = (id: string) => byId.get(id)?.scheduledDate ?? monday;
  // A day without a training, or with only recovery, is a free day, as in the week check.
  const freeDays = freeDaysOfWeek(monday, input.sessions, input.logs, new Map(input.templates.map((t) => [t.id, t])));

  const concerns = findings.map((f): CheckConcern => {
    const base = { key: `${f.rule}:${[...f.sessionIds].sort().join(',')}`, rule: f.rule, finding: f };
    const [a, b] = f.sessionIds;
    switch (f.rule) {
      case 'REST-DAY': {
        const noneFree = freeDays.length === 0;
        const level2 = f.level >= 2;
        return {
          ...base,
          headline: noneFree ? 'Deze week heeft geen rustdag.' : 'Je rustdag heeft een training.',
          fact: noneFree ? 'Op elke dag staat een training.' : `${nameOf(a)} staat op ${dayName(dateOf(a))}, je rustdag.`,
          title: noneFree ? 'Je week heeft geen rustdag' : 'Een training van je rustdag halen',
          why: level2
            ? `Een rustdag is er om te herstellen. ${idHasRole(byId.get(a)?.templateId ?? '', 'race', input.templates) ? 'Je wedstrijd' : 'Je testloop'} schuift niet zonder jouw Akkoord, dus eerst komt de vraag.`
            : 'Een rustdag is er om te herstellen. Je koos dit zelf of accepteerde het in een voorstel, dus eerst komt de vraag.',
          notes: { [a]: 'op je rustdag' },
        };
      }
      case 'LEAVE-OFF': {
        // A training that you or a proposal locked stands on a day you are free or on a trek. The planning leaves it
        // there, so it is reported here, with a proposal for what is yours.
        const test = f.level >= 2 || idIsTestOrRace(byId.get(a)?.templateId ?? '', input.templates);
        return {
          ...base,
          headline: `${nameOf(a)} staat op ${dayName(dateOf(a))}, een dag waarop je vrij bent.`,
          fact: f.message,
          title: 'Een training van je vrije dag halen',
          why: test
            ? `Een testloop of wedstrijd schuift niet zonder jouw Akkoord. Je ziet hier alleen dat hij op een vrije dag staat.`
            : 'Je bent die dag vrij of op tocht. Je koos dit zelf of accepteerde het in een voorstel, dus eerst komt de vraag.',
          notes: { [a]: 'op een vrije dag' },
        };
      }
      case 'ILL': {
        // A training that you or a proposal locked on a day you are ill, or a heavy one with a cold or while building
        // back up. Reporting an illness only took away what was the system's, so this is always reported.
        const cause = f.illness ?? 'ill';
        const sick = cause === 'ill';
        const ramp = cause === 'ramp';
        const kept = DAY_CAUSE_TEXT[cause].kept;
        // Reporting an illness left a test or race in place. This looks at the role and not at the level, because with
        // a lock it is level 1. Fever and stomach flu are both ill, so the text says "ziek".
        const templateId = byId.get(a)?.templateId ?? '';
        const race = idHasRole(templateId, 'race', input.templates);
        if (race || idHasRole(templateId, 'test', input.templates)) {
          const what = race ? 'je wedstrijd staat er' : 'er staat een testloop';
          return {
            ...base,
            headline: sick ? `Je bent ziek, en ${what}.` : ramp ? `Je bouwt op na ziekte, en ${what}.` : `Je bent verkouden, en ${what}.`,
            fact: `${nameOf(a)} op ${dayName(dateOf(a))} ${kept}.`,
            title: `${nameOf(a)} op een ziektedag`,
            why: illTestWhy(sick ? 'ill' : ramp ? 'ramp' : 'cold', race),
            notes: { [a]: sick ? 'je bent ziek' : 'niets zwaars' },
          };
        }
        return {
          ...base,
          headline: sick ? 'Je bent ziek, en er staat een training.' : ramp ? 'Je bouwt op na ziekte, en er staat een zware training.' : 'Je bent verkouden, en er staat een zware training.',
          fact: `${nameOf(a)} op ${dayName(dateOf(a))} ${kept}.`,
          title: `${nameOf(a)} laten vervallen`,
          // The second sentence fits the kind: only when you are ill does a missed training not count as missed. With a
          // cold or while building back up, easy movement is allowed.
          why: `Je zette deze training zelf hier of accepteerde hem in een voorstel, dus eerst komt de vraag. ${sick ? 'Wat je mist terwijl je ziek bent, telt niet als gemist.' : 'Rustig bewegen mag wel, niets zwaars.'}`,
          notes: { [a]: sick ? 'je bent ziek' : 'niets zwaars' },
        };
      }
      case 'NO-GYM': {
        // A gym training that you or a proposal locked on a day without a gym. The period only converts its own
        // trainings, so this one is reported here, with a proposal.
        return {
          ...base,
          headline: NO_GYM_ASK,
          fact: `${nameOf(a)} staat op ${dayName(dateOf(a))}, in je periode zonder sportschool.`,
          title: `${nameOf(a)} zonder sportschool`,
          why: 'Zonder sportschool wordt kracht een korte sessie met je eigen gewicht, of hij vervalt. Je koos deze dag zelf of accepteerde hem in een voorstel, dus eerst komt de vraag.',
          notes: { [a]: 'geen sportschool' },
        };
      }
      case 'LEG-SPACING': {
        // A sport you did that counts for your legs: the fact first, with the rest that sport asks for.
        const sportLog = f.fromSport ? input.logs.find((l) => l.id === sportLogIdOf(a) || l.id === sportLogIdOf(b)) : undefined;
        const sport = sportLog ? sportOfLog(sportLog).countedSport : undefined;
        if (sportLog && sport) {
          const late = isSportLogSession(a) ? b : a;
          const label = anySportDefinition(sport).label.toLowerCase();
          const base = input.templates.find((t) => t.id === sportLog.templateId);
          const hours = restHoursFor(sport, intensityOfLog(sportLog, sport), !!base?.restShort);
          const gap = Math.abs(daysBetween(sportLog.completedDate, dateOf(late)));
          return {
            key: `${f.rule}:${[...f.sessionIds].sort().join(',')}`, rule: f.rule, finding: f,
            headline: `${sportDoneLine(sport, sportLog.completedDate, input.today)} ${nameOf(late)} staat er vlak na.`,
            fact: `${nameOf(late)} staat op ${dayName(dateOf(late))}, ${plural(gap, 'dag', 'dagen')} na je ${label}. Liefst zit er ${hours} uur tussen een zware sport en een zware beendag.`,
            title: `${nameOf(late)} verder van je ${label}`,
            why: `Wat je ${label === 'zwemmen' ? 'zwom' : 'speelde'} telt mee voor je benen. Het kan helpen om een zware beendag niet vlak erna te zetten. Het bewijs voor recreanten is matig.`,
            notes: { [late]: `${plural(gap, 'dag', 'dagen')} na ${label}` },
          };
        }
        const gap = Math.abs(daysBetween(dateOf(a), dateOf(b)));
        const early = dateOf(a) <= dateOf(b) ? a : b;
        const late = early === a ? b : a;
        const between = Math.max(0, gap - 1);
        const days = plural(gap, 'dag', 'dagen');
        const tplOf = (id: string): SessionTemplate | undefined => input.templates.find((t) => t.id === byId.get(id)?.templateId);
        const [tEarly, tLate] = [tplOf(early), tplOf(late)];
        const need = tEarly && tLate ? Math.max(1, legSpacingDays(tEarly, tLate)) : 1;
        // With a flat version in it these are not two heavy leg days, and Week says so on the same screen. The planner
        // still keeps the room of the training itself, so the concern stays.
        const onFlat = (id: string) => {
          const templateId = byId.get(id)?.templateId ?? '';
          const log = input.logs.find((l) => l.plannedSessionId === id);
          return !!flatChoice(templateId, log ? (log.outdoorData ?? log.cardioData)?.modality : chosenWayNow(id));
        };
        if (onFlat(a) || onFlat(b)) {
          const text = weekText.flatNearLegs;
          return {
            ...base,
            headline: text.headline(nameOf(early), nameOf(late)),
            fact: text.fact(dayName(dateOf(early)), dayName(dateOf(late))),
            title: text.title,
            why: text.why,
            notes: { [early]: text.before(gap, nameOf(late)), [late]: text.after(gap, nameOf(early)) },
          };
        }
        // A pair that belongs together on its own days, put elsewhere. Said as two heavy leg days in a row, with both
        // names and days, so a name with "en" in it stays readable.
        if (tEarly && tLate && isIntentionalBackToBack(tEarly, tLate)) {
          return {
            ...base,
            headline: 'Twee beendagen achter elkaar.',
            fact: `${nameOf(early)} op ${dayName(dateOf(early))} en ${nameOf(late)} op ${dayName(dateOf(late))}, zonder dag ertussen. Liefst ${need === 2 ? 72 : 48} uur ertussen.`,
            title: 'Beendagen verder uit elkaar',
            why: `Deze twee horen bewust bij elkaar, op hun eigen dagen. Op andere dagen zit er liefst ${need === 2 ? 72 : 48} uur tussen beendagen. Jij zette ze zo neer, dus er verschuift niets zonder jouw Akkoord.`,
            notes: { [early]: `${days} voor ${nameOf(late)}`, [late]: `${days} na ${nameOf(early)}` },
          };
        }
        // The same sum as `findHeavyConflicts`: a day more after a session whose own log was unusually heavy, so the
        // text never asks for less than the check does.
        const recentLogs = input.logs.filter((l) => daysBetween(l.completedDate, input.today) <= 56);
        const templateMap = new Map(input.templates.map((t) => [t.id, t]));
        const heavyId = [early, late].find((id) => requiredSpacingDays(id, recentLogs, input.sessions, templateMap) > 1);
        const raw = tEarly && tLate ? legSpacingDays(tEarly, tLate) : 1;
        const bumped = raw === 0 && legHeavyDayBefore(dateOf(early), input.sessions, templateMap, [early, late]) ? 1 : raw;
        const wanted = Math.max(1, bumped + (heavyId ? 1 : 0));
        const betweenText = between === 0 ? 'geen dag' : plural(between, 'dag', 'dagen');
        // Enough days between and still reported: the session between them is heavy for the legs too.
        const three = between >= wanted;
        return {
          ...base,
          headline: `${nameOf(early)} en ${nameOf(late)} liggen te dicht op elkaar.`,
          fact: three
            ? `Er zit ${betweenText} tussen, maar de training ertussen telt ook voor je benen. Dat zijn drie beendagen achter elkaar.`
            : `Er zit ${betweenText} tussen, liefst ${plural(wanted, 'dag', 'dagen')} ertussen (${(wanted + 1) * 24} uur).${heavyId ? ` ${nameOf(heavyId)} was zwaarder dan normaal, daarom een dag extra.` : ''}`,
          title: 'Beendagen verder uit elkaar',
          why: `Beendagen hebben tijd nodig om te herstellen. Liefst zit er ${(wanted + 1) * 24} uur tussen.`,
          notes: { [early]: `${days} voor ${nameOf(late)}`, [late]: `${days} na ${nameOf(early)}` },
        };
      }
      case 'HARD-DAYS': {
        // The plain fact first: which sport, how many hard days and the limit. The training of ASCEND is the last hard
        // one of the week and only becomes easier after Akkoord.
        const sport = f.sport;
        const subject = f.subjectId;
        const hard = f.hardDays;
        const sportName = (sport?.name ?? 'je sport').toLowerCase();
        return {
          ...base,
          headline: `Met ${sportName}${sport ? ` op ${weekdayLongNL(sport.date)}` : ''} past er deze week een harde training minder.`,
          fact: hard
            ? `Deze week ${plural(hard.count, 'harde dag', 'harde dagen')}, liefst hoogstens ${hard.limit}. ${nameOf(subject)} staat op ${dayName(dateOf(subject))}.`
            : `${nameOf(subject)} staat op ${dayName(dateOf(subject))}.`,
          title: `${nameOf(subject)} rustiger`,
          why: `Een zware wedstrijd of partij telt als harde dag. Met te veel harde dagen in een week herstel je slecht tussen je trainingen. Er verandert niets zonder jouw Akkoord.`,
          notes: { [subject]: 'harde dag te veel' },
        };
      }
      case 'TWO-HARD-RUNS':
        return {
          ...base,
          headline: `Twee harde lopen op ${dayName(f.date)}.`,
          fact: `${nameOf(a)} en ${nameOf(b)} staan op dezelfde dag.`,
          title: 'Niet twee harde lopen op een dag',
          why: 'Twee harde lopen op een dag zijn veel voor je benen. Eén per dag laat ze herstellen.',
          notes: { [b]: 'tweede harde loop' },
        };
      case 'TEST-DAY': {
        // In this finding a is the other training and b the test or race.
        const kind = idHasRole(byId.get(b)?.templateId ?? '', 'race', input.templates) ? 'wedstrijd' : 'testloop';
        return {
          ...base,
          headline: `${nameOf(a)} staat op dezelfde dag als je ${kind}.`,
          fact: `${nameOf(a)} en je ${kind} staan allebei op ${dayName(f.date)}.`,
          title: `Niets zwaars op de dag van je ${kind}`,
          why: `Op de dag van een ${kind} doe je niets anders zwaars, zodat de ${kind === 'wedstrijd' ? 'wedstrijd' : 'test'} laat zien wat je kunt.`,
          notes: { [a]: `zelfde dag als je ${kind}` },
        };
      }
      case 'AFTER-TEST': {
        const kind = idHasRole(byId.get(b)?.templateId ?? '', 'race', input.templates) ? 'wedstrijd' : 'testloop';
        return {
          ...base,
          headline: `De dag na je ${kind} staat een zware training.`,
          fact: `${nameOf(a)} staat op ${dayName(dateOf(a))}, een dag na je ${kind} op ${dayName(dateOf(b))}.`,
          title: `Geen zware training na je ${kind}`,
          why: `Na een ${kind} krijgt je lijf een dag zonder zwaar werk.`,
          notes: { [a]: `dag na je ${kind}` },
        };
      }
      case 'ONE-LONG': {
        const list = f.sessionIds.map((id) => byId.get(id)).filter((s): s is PlannedSession => !!s).sort((x, y) => x.scheduledDate.localeCompare(y.scheduledDate));
        const first = list[0];
        const last = list[list.length - 1];
        return {
          ...base,
          headline: 'Deze week staan twee volle lange trainingen.',
          fact: nameOf(first.id) === nameOf(last.id)
            ? `${nameOf(first.id)} staat op ${dayName(first.scheduledDate)} en op ${dayName(last.scheduledDate)}, allebei de volle lengte.`
            : `${nameOf(first.id)} op ${dayName(first.scheduledDate)} en ${nameOf(last.id)} op ${dayName(last.scheduledDate)}, allebei de volle lengte.`,
          title: 'Eén volle lange training in de week',
          why: 'Twee volle lange trainingen in een week zijn veel. Eén vol en de ander korter houdt de week te doen.',
          notes: { [last.id]: 'tweede lange training' },
        };
      }
      case 'LONG-APART': {
        const { first, last } = f.longs ?? { first: dateOf(a), last: dateOf(b) };
        const { fact, note, ...words } = weekText.longApart;
        return { ...base, ...words, fact: fact(nameOf(a), dayName(first), nameOf(b), dayName(last), daysBetween(first, last)), notes: { [f.subjectId]: note } };
      }
      case 'TWICE': {
        const row = byId.get(a);
        const beside = row && ownTurnBeside(row, { sessions: input.sessions, logs: input.logs, templateById: new Map(input.templates.map((t) => [t.id, t])), today: input.today, leave: input.leave, illness: input.illness });
        if (!beside) throw new Error(base.key);
        const { note, ...words } = twiceWords(row, beside, nameOf(a));
        return { ...base, ...words, notes: { [a]: note } };
      }
      case 'TEST-REST': {
        // The plain fact first: the hours between the heavy day and the test, and how many ASCEND prefers.
        const rest = f.rest!;
        const test = f.sessionIds[f.sessionIds.length - 1];
        const heavy = f.sessionIds.length > 1 ? f.sessionIds[0] : undefined;
        const heavyName = rest.name;
        return {
          ...base,
          headline: `Je testloop staat ${rest.hours} uur na een zware dag.`,
          fact: `${heavyName} op ${dayName(rest.date)} en je testloop op ${dayName(dateOf(test))}. Liefst ${rest.limitHours} uur ertussen.`,
          title: 'Meer rust voor je testloop',
          why: `Een test laat zien wat je kunt met frisse benen. Liefst zit er ${rest.limitHours} uur tussen een zware loop- of beendag en een test. Bij Rust voor een test kies je ook ${rest.limitHours === 72 ? '48' : '72'} uur. ${f.subjectId === test ? 'De zware dag is gedaan en blijft staan. Er verschuift niets zonder jouw Akkoord.' : 'Jij of een voorstel zette dit zo neer, dus er verschuift niets zonder jouw Akkoord.'}`,
          notes: { ...(heavy ? { [heavy]: `${rest.hours} uur voor je testloop` } : {}), [test]: `${rest.hours} uur na ${heavyName}` },
        };
      }
      default: {
        const index = f.legIndex === undefined ? '' : f.legIndex.toFixed(1).replace('.', ',');
        const kind = idHasRole(byId.get(a)?.templateId ?? '', 'race', input.templates) ? 'wedstrijd' : 'testloop';
        return {
          ...base,
          headline: `Je benen zijn nog niet fris genoeg voor je ${kind}.`,
          fact: `Op ${dayName(f.date)} is je beenindex ${index}. Fris is ${f.limit} of lager. De beenindex zegt hoe zwaar je benen de laatste dagen belast zijn.`,
          title: `Frissere benen voor je ${kind}`,
          why: 'Zware beendagen vlak voor een test maken je benen moe. Een kortere of latere beendag maakt ze frisser.',
          notes: { [a]: 'benen niet fris' },
        };
      }
    }
  });
  return dedupeRestNoGym(concerns);
}

/**
 * On your rest day in a period without a gym, one training would stand in Let op twice, so only the most important
 * concern stays. A test or race (REST-DAY at level 2) goes first, else the missing gym weighs most. The level is
 * tested exactly, because 3 is a rule of the system and does not go first here.
 */
export function dedupeRestNoGym<T extends { rule: string; finding: { level: number; sessionIds: readonly string[] } }>(concerns: T[]): T[] {
  const noGymOn = new Set(concerns.filter((c) => c.rule === 'NO-GYM').map((c) => c.finding.sessionIds[0]));
  const restOn = new Set(concerns.filter((c) => c.rule === 'REST-DAY' && c.finding.level === 2).map((c) => c.finding.sessionIds[0]));
  return concerns.filter((c) => {
    const id = c.finding.sessionIds[0];
    if (c.rule === 'REST-DAY') return !(noGymOn.has(id) && !restOn.has(id));
    if (c.rule === 'NO-GYM') return !restOn.has(id);
    return true;
  });
}

export function noticeHeadline(concerns: WeekConcern[]): string {
  return concerns.length === 1 ? concerns[0].headline : `Deze week heeft ${concerns.length} punten die niet kloppen.`;
}

/**
 * A concern without a proposal goes in front, so it never falls behind "en nog". A second one with the same key is
 * not added.
 */
export function withPlainConcern<T extends { concerns: WeekConcern[] }>(notice: T, plain: PlainConcern | undefined): T {
  if (!plain || notice.concerns.some((c) => c.key === plain.key)) return notice;
  return { ...notice, concerns: [plain, ...notice.concerns] };
}

/**
 * What the card Let op promises. There is a button only when there is something to ask, and "Nog 2 voorstellen
 * open" counts only concerns with a proposal here. It says "voorstellen" because the heading counts all "punten",
 * and two different counts of the same word read as a mistake.
 */
export interface NoticeCardInput {
  concerns: readonly WeekConcern[];
  // Concerns that already have a proposal on Vandaag.
  covered: readonly string[];
  // The proposal of this concern was answered with "Liever niet" or Akkoord.
  answered: (c: WeekConcern) => boolean;
  proposalsOn: boolean;
  // Whether there is a proposal per concern. Undefined while that has not been worked out.
  hasFix?: (c: WeekConcern) => boolean;
}

export interface NoticeCard {
  // 'primary' is "Bekijk voorstel" as the main button, 'again' is "Toch een voorstel" after "Liever niet", and 'kept' is
  // "Bekijk voorstel" as a text button because you chose on Vandaag.
  button?: 'primary' | 'again' | 'kept';
  // "Nog 1 voorstel open." when you answered some of them.
  openLine?: string;
  // After working it out, no open concern had a proposal.
  noFix: boolean;
}

export function noticeCard({ concerns, covered, answered, proposalsOn, hasFix }: NoticeCardInput): NoticeCard {
  const askable = concerns.filter((c) => !c.plain && !covered.includes(c.key));
  const answeredCount = askable.filter(answered).length;
  const openCount = askable.length - answeredCount;
  const quiet = askable.length > 0 && openCount === 0;
  // You chose on Vandaag that the training stays, so the proposal is a plain text button.
  const kept = !quiet && askable.length > 0 && askable.every((c) => c.kept);
  const noFix = !!hasFix && askable.length > 0 && askable.every((c) => !hasFix(c));
  if (!proposalsOn || noFix || askable.length === 0) return { noFix: proposalsOn && noFix };
  const openLine = answeredCount > 0 && openCount > 0 ? `Nog ${openCount} ${openCount === 1 ? 'voorstel' : 'voorstellen'} open.` : undefined;
  return { button: quiet ? 'again' : kept ? 'kept' : 'primary', openLine, noFix: false };
}

/**
 * The text per training for its row. One concern only, because the day row has room for one thing. A concern of the
 * week check goes before the full week, which says the least about that one training.
 */
export function rowNotes(concerns: WeekConcern[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of [...concerns.filter((x) => !x.plain), ...concerns.filter((x) => x.plain)]) {
    for (const [id, text] of Object.entries(c.notes)) if (!out.has(id)) out.set(id, text);
  }
  return out;
}
