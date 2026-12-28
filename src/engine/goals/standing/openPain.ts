// The complaints as "Je stand" speaks about them, in the order and from the day of the proposal PAIN-SPOT, so the page and
// the proposal never name another spot. Pure.

import type { InjuryNote } from '../../../models/injury';
import { standingText } from '../../../text/standing';
import { openComplaints } from '../../body/bodyMap';
import { complaintPart, sameSpot } from '../../body/painComplaint';
import { painDateOf } from '../../body/painProposal';
import type { StandingInputs } from './answerTypes';

interface OpenPain { note: InjuryNote; /** The newest day it hurt this much. */ date: string; /** Your own scores for this spot, newest first. */ scores: { day: string; score: number }[] }

/** The scores of this complaint, so none from before it: an earlier one was another time. An older log that names a spot without a number has none. */
function scoresOf(i: StandingInputs, note: InjuryNote): OpenPain['scores'] {
  return i.logs.filter((l) => l.completedDate >= note.date && l.completedDate <= i.today)
    .flatMap((l) => (l.painReports ?? []).filter((p) => sameSpot(note, complaintPart(p.area), p.side)).map((p) => ({ at: l.completedAt, day: l.completedDate, score: p.score })))
    .sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
}

/** Severe first, then the newest. */
export function openPain(i: StandingInputs): OpenPain[] {
  return openComplaints([...i.injuries], i.today)
    .map((note) => ({ note, date: painDateOf(note, [...i.logs], i.today), scores: scoresOf(i, note) }))
    .sort((a, b) => Number(b.note.severity === 'ernstig') - Number(a.note.severity === 'ernstig') || b.date.localeCompare(a.date) || a.note.id.localeCompare(b.note.id));
}

/** The place in running text, without its side. A place that is not on the list stays as you named it. */
export function spotWord(note: Pick<InjuryNote, 'bodyPart'>): string {
  const word = note.bodyPart.toLowerCase().replace(/\s+(links|rechts|midden|beide.*)$/, '');
  return (standingText.spots as Record<string, string>)[word] ?? word;
}
