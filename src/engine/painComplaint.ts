// ASCEND: pijn die je bij een training meldt wordt een open klacht op Lichaam (I-243). Het log blijft zoals het is
// (historie is append-only); de klacht is een eigen rij in de lijst met klachten, met een verwijzing naar het log.
// Richtlijn G13 (docs/onderzoek/Forge diepteonderzoek 2026-12-01.md) en het pijnmodel (engine/pain.ts): 0 tot 2
// blijft en is geen klacht; 3 tot 5 is Matig; boven 5, erger tijdens het doorgaan of op het bot is Ernstig.
//
// Puur: geen React, geen opslag.

import type { SessionLog } from '../models/training';
import type { PainReport } from '../models/checkIn';
import type { InjuryNote, InjurySeverity } from '../models/injury';
import { isStopPain, painReports, PAIN_HOLDS_BACK } from './pain';
import { isOpenOn, isSoreness } from './injuryKind';

const RANK: Record<InjurySeverity, number> = { licht: 0, matig: 1, ernstig: 2 };

// De ernst van een gemelde pijn, of niets bij 0 tot 2 (dat blijft, geen klacht).
export function painSeverity(p: PainReport): InjurySeverity | undefined {
  if (isStopPain(p)) return 'ernstig';
  if (p.score >= PAIN_HOLDS_BACK) return 'matig';
  return undefined;
}

// De naam van de plek zoals Lichaam hem kent (data/bodyAreas.ts): "Heup of lies" staat daar als Heup.
export function complaintPart(area: string): string {
  return area === 'Heup of lies' ? 'Heup' : area;
}

export const sameSpot = (note: Pick<InjuryNote, 'bodyPart' | 'side'>, part: string, side: PainReport['side']) =>
  note.bodyPart.toLowerCase().startsWith(part.toLowerCase())
  && (!note.side || !side || note.side === side || note.side === 'beide' || side === 'beide');

export interface PainComplaints {
  // Nieuwe klachten, elk met een verwijzing naar het log.
  add: InjuryNote[];
  // Een open klacht uit een eerder log op dezelfde plek die nu ernstiger is: dezelfde klacht met de hogere ernst (een
  // statuswijziging, zoals oplossen; models/injury.ts). Een klacht die je zelf op Lichaam zette wordt nooit opgehoogd:
  // dan komt er een nieuwe klacht naast, zodat Verwijderen van het log alles terugzet (state/logActions.ts#undoLog).
  raise: InjuryNote[];
}

// De id van een klacht uit een log: vast per log en plek, zodat opnieuw opslaan (een later antwoord op "Hoe ging
// het?") geen tweede klacht maakt.
export const painComplaintId = (logId: string, part: string) => `injury_pain_${logId}_${part.toLowerCase().replace(/[^a-z]+/g, '-')}`;

// De klachten die dit log maakte: die gaan weg als het log weggaat.
export const complaintsMadeBy = (logId: string, notes: readonly InjuryNote[]): InjuryNote[] =>
  notes.filter((n) => n.fromLogId === logId);

// Wat een log met pijn aan klachten oplevert. Een plek die uit dit log al een klacht werd: niets.
export function complaintsFromLog(log: Pick<SessionLog, 'id' | 'completedDate' | 'painAreas' | 'painReports'>, notes: readonly InjuryNote[]): PainComplaints {
  const out: PainComplaints = { add: [], raise: [] };
  const open = notes.filter((n) => isOpenOn(n, log.completedDate) && !isSoreness(n));
  for (const p of painReports(log)) {
    const severity = painSeverity(p);
    if (!severity) continue;
    const part = complaintPart(p.area);
    const id = painComplaintId(log.id, part);
    if (notes.some((n) => n.id === id)) continue;
    // De ernstigste open klacht op die plek telt; gelijk of erger dan nu: niets erbij.
    const known = [...open, ...out.add].filter((n) => sameSpot(n, part, p.side)).sort((a, b) => RANK[b.severity] - RANK[a.severity])[0];
    const ownNote = known && !known.fromLogId;
    if (known && !(ownNote && RANK[severity] > RANK[known.severity])) {
      if (RANK[severity] > RANK[known.severity] && !out.add.includes(known)) {
        const raised = { ...known, severity };
        out.raise = [...out.raise.filter((r) => r.id !== known.id), raised];
        open.splice(open.indexOf(known), 1, raised);
      }
      continue;
    }
    out.add.push({
      id,
      date: log.completedDate,
      bodyPart: part,
      severity,
      kind: 'pijn',
      ...(p.side ? { side: p.side } : {}),
      note: `Gemeld bij een training: ${p.score} van 10${p.worseDuring ? ', erger tijdens het doorgaan' : ''}${p.onBone ? ', op het bot' : ''}.`,
      fromLogId: log.id,
    });
  }
  return out;
}
