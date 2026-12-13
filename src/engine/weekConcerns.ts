// ASCEND: wat er in een week niet klopt, in woorden. De weekcontrole
// (engine/weekValidator.ts) vindt het al; hier worden de bevindingen van de
// getoonde week gelezen als meldingen voor Week: één regel voor de kaart, een
// droog feit eronder en een korte tekst voor de rij van elke betrokken
// training (docs/visie/Waarschuwingen in Week.md, hoofdstuk 4).
//
// Elf regels: ILL (ziek, I-67), NO-GYM (zonder sportschool), REST-DAY, LEG-SPACING, TWO-HARD-RUNS, HARD-DAYS (een sport), TEST-DAY, AFTER-TEST, ONE-LONG,
// TEST-FRESH en TEST-REST (rust voor een test). De controle draait met `reportYours`, zodat ook een training op
// je rustdag meetelt die jij of een geaccepteerd voorstel vastzette. Alleen
// toekomstige dagen van de getoonde week; een verleden week meldt niets.
//
// Puur: geen React, geen IndexedDB.

import type { PlannedSession, SessionTemplate } from '../models/training';
import { daysBetween, mondayOfWeek, weekdayLongNL } from '../utils/dates';
import { idHasRole, idIsTestOrRace } from './templateRoles';
import { isIntentionalBackToBack, isLooseLogSession, legHeavyDayBefore, legSpacingDays, looseLogIdOf, requiredSpacingDays } from './scheduler';
import { freeDaysOfWeek, validateWeeks, type CheckInput, type CheckRule, type Finding } from './weekValidator';
import { intensityOfLog, isSportLogSession, restHoursFor, sportDoneLine, sportLogIdOf } from './sportDays';
import { anySportDefinition } from '../data/sports';
import { sportOfLog } from './sportOfLog';
import { NO_GYM_ASK } from './noGymGuard';
import { DAY_CAUSE_TEXT } from './dayRules';

// HARD-DAYS komt alleen voor met een sport in de week (een vaste afspraak op Zwaar of een gelogde zware sportdag); met
// Duur aanpassen na een sport op Eerst een voorstel blijft hij staan tot je Akkoord geeft (Ontwerp Losse sport, 9).
export const CONCERN_RULES: readonly CheckRule[] = ['LEAVE-OFF', 'ILL', 'NO-GYM', 'REST-DAY', 'LEG-SPACING', 'TWO-HARD-RUNS', 'HARD-DAYS', 'TEST-DAY', 'AFTER-TEST', 'ONE-LONG', 'TEST-FRESH', 'TEST-REST'];

interface ConcernText {
  // Dezelfde sleutel als de bevinding; verandert er iets in de week, dan verandert hij mee.
  key: string;
  // De ene zin die het probleem zegt (kaart) en het droge feit eronder.
  headline: string;
  fact: string;
  // De korte tekst per training in de rij.
  notes: Record<string, string>;
}

// Een punt van de weekcontrole: met een bevinding, en in Week een voorstel met Akkoord.
export interface CheckConcern extends ConcernText {
  rule: CheckRule;
  // De naam van een voorstel en de reden erbij, voor de Advice.
  title: string;
  why: string;
  finding: Finding;
  // Je koos op Vandaag dat deze training blijft staan (engine/weekKept.ts). Afgeleid, nooit opgeslagen.
  kept?: boolean;
  plain?: undefined;
}

// Een punt zonder voorstel in Week: de volle week na weggevallen dagen (engine/fullWeek.ts#fullWeekConcern).
// Het voorstel staat op Vandaag; hier staat het als punt in Let op, in dezelfde vorm als elk ander punt.
export interface PlainConcern extends ConcernText {
  rule: 'WEEK-FULL';
  plain: true;
  kept?: undefined;
}

export type WeekConcern = CheckConcern | PlainConcern;

export const dayName = (iso: string) => `${weekdayLongNL(iso)} ${Number(iso.slice(8, 10))}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// De uitleg bij een test of wedstrijd in je ziekte, verkoudheid of opbouw (I-74, I-137). De eerste zin hoort bij de
// kop: onder "Je bent verkouden" nooit "Ziek train je niet". De rest is voor alle drie gelijk: een wedstrijd schuift
// niet en of je start kies je zelf; een test schuift alleen met jouw Akkoord.
export function illTestWhy(cause: 'ill' | 'cold' | 'ramp', race: boolean): string {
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
  const findings = validateWeeks({ ...input, reportYours: true }, new Set([monday])).filter((f) => CONCERN_RULES.includes(f.rule));
  // De pseudo-rij van een losse beenkrachtlog (scheduler.ts#looseLegStrengthDays) staat in geen lijst van geplande
  // trainingen: naam en dag komen uit de log zelf, anders heet hij Training en valt hij op de maandag.
  for (const id of new Set(findings.flatMap((f) => f.sessionIds))) {
    const log = isLooseLogSession(id) ? input.logs.find((l) => l.id === looseLogIdOf(id)) : undefined;
    if (log) byId.set(id, { id, templateId: log.templateId, scheduledDate: log.completedDate, weekStartDate: mondayOfWeek(log.completedDate), status: 'planned', order: 99 } as PlannedSession);
  }
  const nameOf = (id: string) => names.get(byId.get(id)?.templateId ?? '') ?? 'Training';
  const dateOf = (id: string) => byId.get(id)?.scheduledDate ?? monday;
  // Een dag zonder training (of met alleen Herstel) is een vrije dag; dezelfde opvatting als de controle.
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
        // Een training die jij of een voorstel vastzette staat op een dag waarop je vrij bent of op tocht.
        // De planning zelf laat die staan; hier staat het, met een voorstel voor wat van jou is.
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
        // Een training die jij of een voorstel vastzette op een dag dat je ziek bent, of een zware training terwijl je
        // verkouden bent of opbouwt na ziekte (engine/dayRules.ts). Ziek melden haalde alleen weg wat van het systeem
        // was; hier staat het altijd (eigenaar, 16 november, I-67), met een voorstel.
        const cause = f.illness ?? 'ill';
        const sick = cause === 'ill';
        const ramp = cause === 'ramp';
        const kept = DAY_CAUSE_TEXT[cause].kept;
        // Een test of wedstrijd op een ziektedag (I-74): die liet ziek melden staan. Op de rol, niet op het niveau: met een
        // slot is hij niveau 1 (Warden, 23 november). Een test schuift alleen met jouw Akkoord, een wedstrijd schuift niet;
        // of je start, kies je zelf. Koorts en buikgriep zijn allebei ziek, dus de tekst zegt ziek.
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
          // De tweede zin hoort bij de soort: alleen bij ziek telt wat je mist niet als gemist; verkouden en in de opbouw
          // mag rustig bewegen wel (Pathfinder en Warden, 16 november).
          why: `Je zette deze training zelf hier of accepteerde hem in een voorstel, dus eerst komt de vraag. ${sick ? 'Wat je mist terwijl je ziek bent, telt niet als gemist.' : 'Rustig bewegen mag wel, niets zwaars.'}`,
          notes: { [a]: sick ? 'je bent ziek' : 'niets zwaars' },
        };
      }
      case 'NO-GYM': {
        // Een sportschooltraining die jij of een voorstel vastzette op een dag zonder sportschool. De periode zet alleen
        // haar eigen training om; hier staat het, met een voorstel (docs/beslissingen/2026-11-15-zonder-sportschool-verplaatst.md).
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
        // Een sport die je deed en die meetelt (engine/sportDays.ts): het feit eerst, met de rust van die sport.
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
        // A pair that belongs together on its own days, put elsewhere (engine/weekValidator.ts): said as two
        // heavy leg days in a row, with both names and days, so a name with "en" in it stays readable.
        if (tEarly && tLate && isIntentionalBackToBack(tEarly, tLate)) {
          return {
            ...base,
            headline: 'Twee zware beendagen achter elkaar.',
            fact: `${nameOf(early)} op ${dayName(dateOf(early))} en ${nameOf(late)} op ${dayName(dateOf(late))}, zonder dag ertussen. Liefst ${need === 2 ? 72 : 48} uur ertussen.`,
            title: 'Zware beendagen verder uit elkaar',
            why: `Deze twee horen bewust bij elkaar, op hun eigen dagen. Op andere dagen zit er liefst ${need === 2 ? 72 : 48} uur tussen zware beendagen. Jij zette ze zo neer, dus er verschuift niets zonder jouw Akkoord.`,
            notes: { [early]: `${days} voor ${nameOf(late)}`, [late]: `${days} na ${nameOf(early)}` },
          };
        }
        // The same sum as the check itself (findHeavyConflicts in engine/scheduler.ts): a day more after a
        // session whose own log was unusually heavy, so the text never asks for less than the check does.
        const recentLogs = input.logs.filter((l) => daysBetween(l.completedDate, input.today) <= 56);
        const heavyId = [early, late].find((id) => requiredSpacingDays(id, recentLogs) > 1);
        const templateMap = new Map(input.templates.map((t) => [t.id, t]));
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
            ? `Er zit ${betweenText} tussen, maar de training ertussen is ook zwaar voor je benen. Dat zijn drie zware beendagen achter elkaar.`
            : `Er zit ${betweenText} tussen, liefst ${plural(wanted, 'dag', 'dagen')} ertussen (${(wanted + 1) * 24} uur).${heavyId ? ` ${nameOf(heavyId)} was zwaarder dan normaal, daarom een dag extra.` : ''}`,
          title: 'Zware beendagen verder uit elkaar',
          why: `Zware beendagen hebben tijd nodig om te herstellen. Liefst zit er ${(wanted + 1) * 24} uur tussen.`,
          notes: { [early]: `${days} voor ${nameOf(late)}`, [late]: `${days} na ${nameOf(early)}` },
        };
      }
      case 'HARD-DAYS': {
        // Het droge feit eerst: welke sport, hoeveel harde dagen en de grens. De training van ASCEND is de laatste
        // harde van de week; hij wordt pas na Akkoord rustiger (engine/weekFixProposal.ts).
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
        // a is de andere training, b de test of wedstrijd (de volgorde van de bevinding).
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
      case 'TEST-REST': {
        // Het droge feit eerst: hoeveel uur er tussen de zware dag en de test zit, en hoeveel ASCEND liefst houdt.
        const rest = f.rest!;
        const test = f.sessionIds[f.sessionIds.length - 1];
        const heavy = f.sessionIds.length > 1 ? f.sessionIds[0] : undefined;
        const heavyName = rest.name;
        return {
          ...base,
          headline: `Je testloop staat ${rest.hours} uur na een zware dag.`,
          fact: `${heavyName} op ${dayName(rest.date)} en je testloop op ${dayName(dateOf(test))}. Liefst ${rest.limitHours} uur ertussen.`,
          title: 'Meer rust voor je testloop',
          why: `Een test laat zien wat je kunt met frisse benen. Liefst zit er ${rest.limitHours} uur tussen een zware loop- of beendag en een test. Bij Rust voor een test kies je ook ${rest.limitHours === 72 ? '48' : '72'} uur. ${f.subjectId === test ? 'De zware dag is gedaan, dus alleen je testloop kan schuiven, niet zonder jouw Akkoord.' : 'Jij of een voorstel zette dit zo neer, dus er verschuift niets zonder jouw Akkoord.'}`,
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

// Op je rustdag in een periode zonder sportschool staat één training twee keer in Let op: houd het belangrijkste punt.
// Een test of wedstrijd (REST-DAY niveau 2) gaat voor; anders is het geen sportschool het zwaarst.
// Toets het niveau exact: 3 is een systeemregel en gaat hier niet voor (I-108).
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

// Wat de kaart zegt: bij één punt de zin zelf, bij meer de telling.
export function noticeHeadline(concerns: WeekConcern[]): string {
  return concerns.length === 1 ? concerns[0].headline : `Deze week heeft ${concerns.length} punten die niet kloppen.`;
}

// Een punt zonder voorstel (de volle week) gaat vooraan, zodat hij nooit achter "en nog" valt; een tweede met
// dezelfde sleutel komt er niet bij. Puur: de staat rekent hem uit, dit zet hem in de lijst.
export function withPlainConcern<T extends { concerns: WeekConcern[] }>(notice: T, plain: PlainConcern | undefined): T {
  if (!plain || notice.concerns.some((c) => c.key === plain.key)) return notice;
  return { ...notice, concerns: [plain, ...notice.concerns] };
}

// Wat de kaart Let op belooft: een knop alleen als er iets te vragen is, en "Nog n voorstellen open" telt alleen
// punten met een voorstel hier. Het zegt voorstellen, geen punten: de kop telt alle punten, en "3 punten" naast
// "Nog 1 punt open" leest als een rekenfout. Een punt zonder voorstel (de volle week) vraagt niets en telt niet als open, dus
// een kaart met alleen zo'n punt heeft geen knop en geen telling. Puur; de component tekent de uitkomst.
export interface NoticeCardInput {
  concerns: readonly WeekConcern[];
  // Punten waar op Vandaag al een voorstel voor staat.
  covered: readonly string[];
  // Is er al op het voorstel van dit punt geantwoord (Liever niet of Akkoord)?
  answered: (c: WeekConcern) => boolean;
  proposalsOn: boolean;
  // Het voorstel is uitgerekend: per punt of er een is. Zolang het niet is uitgerekend: undefined.
  hasFix?: (c: WeekConcern) => boolean;
}

export interface NoticeCard {
  // 'primary': "Bekijk voorstel" als hoofdknop; 'again': "Toch een voorstel" na Liever niet; 'kept': "Bekijk
  // voorstel" als tekstknop, jij koos op Vandaag; undefined: geen knop.
  button?: 'primary' | 'again' | 'kept';
  // "Nog 1 voorstel open." als je een deel beantwoordde; anders undefined.
  openLine?: string;
  // Na het rekenen had geen open punt een voorstel.
  noFix: boolean;
}

export function noticeCard({ concerns, covered, answered, proposalsOn, hasFix }: NoticeCardInput): NoticeCard {
  const askable = concerns.filter((c) => !c.plain && !covered.includes(c.key));
  const answeredCount = askable.filter(answered).length;
  const openCount = askable.length - answeredCount;
  const quiet = askable.length > 0 && openCount === 0;
  // Jij koos op Vandaag dat de training blijft staan: het voorstel is dan een gewone tekstknop (engine/weekKept.ts).
  const kept = !quiet && askable.length > 0 && askable.every((c) => c.kept);
  const noFix = !!hasFix && askable.length > 0 && askable.every((c) => !hasFix(c));
  if (!proposalsOn || noFix || askable.length === 0) return { noFix: proposalsOn && noFix };
  const openLine = answeredCount > 0 && openCount > 0 ? `Nog ${openCount} ${openCount === 1 ? 'voorstel' : 'voorstellen'} open.` : undefined;
  return { button: quiet ? 'again' : kept ? 'kept' : 'primary', openLine, noFix: false };
}

// De tekst per training voor de rij: één punt, ook als er meer over dezelfde training gaan (de dagrij heeft
// ruimte voor één ding, docs/visie/Ontwerp Week minimaal.md hoofdstuk 5). Een punt van de weekcontrole gaat voor
// de volle week, die het minst over die ene training zegt; de rest staat in Let op.
export function rowNotes(concerns: WeekConcern[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of [...concerns.filter((x) => !x.plain), ...concerns.filter((x) => x.plain)]) {
    for (const [id, text] of Object.entries(c.notes)) if (!out.has(id)) out.set(id, text);
  }
  return out;
}
