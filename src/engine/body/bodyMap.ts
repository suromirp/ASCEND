import type { InjuryNote } from '../../models/injury';
import type { WeeklyHealthCheck } from '../../models/checkIn';
import type { Stretch } from '../../models/training';
import { BODY_CARE, GENERAL_RED_FLAGS, type BodyCare } from '../../data/bodyCare';
import { BODY_PART_OPTIONS } from '../../data/bodyAreas';
import { isOpenOn, isSoreness, sorenessEnd } from './injuryKind';
import { BODY_SPOTS, STRETCH_AREA_SPOT, type BodySide, type BodySpot, type BodyView } from '../../data/bodySpots';
import {
  COOLDOWN_LOWER, COOLDOWN_RECOVERY, COOLDOWN_RUN, COOLDOWN_UPPER, DYNAMIC_WARMUP, EVENING_ROUTINE, MORNING_ROUTINE, PROBLEM_AREAS,
} from '../../data/stretches';


export const BODY_VIEWS: { value: BodyView; label: string }[] = [
  { value: 'front', label: 'Voorkant' },
  { value: 'back', label: 'Achterkant' },
];

// More than this is not shown under "Rekken en losmaken": a spot with several groups gives the first two of each.
const MAX_STRETCHES = 6;
const PER_AREA_WHEN_MANY = 2;

/**
 * A soft hyphen after "Rechter" or "Linker", so that a long name such as Rechterachillespees does not break in the
 * middle of a word on a narrow screen.
 */
export function breakableSpotName(name: string): string {
  return name.replace(/^(Rechter|Linker)(?=\p{Ll})/u, '$1\u00AD');
}

export function spotsForView(view: BodyView): BodySpot[] {
  return BODY_SPOTS.filter((s) => s.view === view);
}

export function spotById(id: string | undefined): BodySpot | undefined {
  return BODY_SPOTS.find((s) => s.id === id);
}

/** An old link to a group of stretches (/stretches/:areaId) points at this spot. */
export function spotForStretchArea(areaId: string | undefined): BodySpot | undefined {
  return areaId ? spotById(STRETCH_AREA_SPOT[areaId]) : undefined;
}

/** In pixels from the top left corner of the figure. */
export interface HitBox {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export const MIN_TAP = 44;
const HIT_PAD = 10;
// The centre of the spot stays at least this many pixels inside the box, so that a tap on it picks that spot.
const CENTER_MARGIN = 2;
const MIRROR_X = 100;

interface Box { left: number; top: number; right: number; bottom: number }

/**
 * Every spot gets a box of at least 44 by 44 px, and no two boxes of the same view overlap. A box of a pair does not
 * cross the middle line; boxes that still touch are cut along the axis with the smallest overlap. When it does not
 * fit, the overlap stays and the test catches it: then the figure must grow or the spot must move.
 */
export function hitBoxes(view: BodyView, scale: number): HitBox[] {
  const spots = spotsForView(view);
  const mid = MIRROR_X * scale;
  const boxes: Box[] = spots.map((s) => {
    const w = Math.max(MIN_TAP, s.rx * 2 * scale + HIT_PAD);
    const h = Math.max(MIN_TAP, s.ry * 2 * scale + HIT_PAD);
    let left = s.cx * scale - w / 2;
    if (s.side) {
      if (s.cx < MIRROR_X && left + w > mid) left = mid - w;
      if (s.cx > MIRROR_X && left < mid) left = mid;
    }
    const top = s.cy * scale - h / 2;
    return { left, top, right: left + w, bottom: top + h };
  });
  const centers = spots.map((s) => ({ x: s.cx * scale, y: s.cy * scale }));

  // Cuts the sides of i and j that face each other, together `overlap` px.
  const separate = (i: number, j: number, axis: 'x' | 'y', overlap: number): void => {
    const lo = axis === 'x' ? 'left' : 'top';
    const hi = axis === 'x' ? 'right' : 'bottom';
    const c = axis === 'x' ? 'x' : 'y';
    // a lies before b along the axis.
    const [a, b] = centers[i][c] <= centers[j][c] ? [i, j] : [j, i];
    const slackA = boxes[a][hi] - Math.max(boxes[a][lo] + MIN_TAP, centers[a][c] + CENTER_MARGIN);
    const slackB = Math.min(boxes[b][hi] - MIN_TAP, centers[b][c] - CENTER_MARGIN) - boxes[b][lo];
    const cutA = Math.min(Math.max(slackA, 0), Math.max(overlap / 2, overlap - Math.max(slackB, 0)));
    const cutB = Math.min(Math.max(slackB, 0), overlap - cutA);
    boxes[a][hi] -= cutA;
    boxes[b][lo] += cutB;
  };

  for (let pass = 0; pass < 40; pass++) {
    let changed = false;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const ox = Math.min(boxes[i].right, boxes[j].right) - Math.max(boxes[i].left, boxes[j].left);
        const oy = Math.min(boxes[i].bottom, boxes[j].bottom) - Math.max(boxes[i].top, boxes[j].top);
        if (ox <= 0.001 || oy <= 0.001) continue;
        const before = JSON.stringify([boxes[i], boxes[j]]);
        separate(i, j, ox <= oy ? 'x' : 'y', ox <= oy ? ox : oy);
        if (JSON.stringify([boxes[i], boxes[j]]) !== before) changed = true;
      }
    }
    if (!changed) break;
  }
  return spots.map((s, i) => ({
    id: s.id,
    left: boxes[i].left,
    top: boxes[i].top,
    width: boxes[i].right - boxes[i].left,
    height: boxes[i].bottom - boxes[i].top,
  }));
}

const EXTRA_POOLS: Stretch[][] = [DYNAMIC_WARMUP, COOLDOWN_UPPER, COOLDOWN_LOWER, COOLDOWN_RUN, COOLDOWN_RECOVERY, MORNING_ROUTINE, EVENING_ROUTINE];

function findStretch(name: string): Stretch | undefined {
  for (const pool of EXTRA_POOLS) {
    const found = pool.find((s) => s.name === name);
    if (found) return found;
  }
  return undefined;
}

/** One group gives all its stretches; more groups give the first two of each, then the loose ones. */
export function stretchesForSpot(spot: BodySpot): Stretch[] {
  const areas = spot.stretchAreaIds
    .map((id) => PROBLEM_AREAS.find((a) => a.id === id))
    .filter((a): a is (typeof PROBLEM_AREAS)[number] => a !== undefined);
  const out: Stretch[] = [];
  const add = (s: Stretch | undefined) => {
    if (s && !out.some((o) => o.name === s.name)) out.push(s);
  };
  const perArea = areas.length > 1 ? PER_AREA_WHEN_MANY : Infinity;
  for (const area of areas) area.stretches.slice(0, perArea).forEach(add);
  for (const name of spot.extraStretches ?? []) add(findStretch(name));
  return out.slice(0, MAX_STRETCHES);
}

/** Rounded, at least 1. A stretch per side counts double. */
export function stretchMinutes(stretches: Stretch[]): number {
  const seconds = stretches.reduce((n, s) => n + (s.durationSec ?? 30) * (s.note?.includes('per kant') || s.note?.includes('per enkel') ? 2 : 1), 0);
  return Math.max(1, Math.round(seconds / 60));
}

export interface SpotCare extends BodyCare {
  // All reasons to see a physiotherapist: first the general ones, then those of this spot.
  physioAll: string[];
}

export function careForSpot(spot: BodySpot): SpotCare {
  const care = BODY_CARE[spot.care];
  if (!care) throw new Error(`Geen zorg voor ${spot.care}`);
  return { ...care, physioAll: [...GENERAL_RED_FLAGS, ...care.physio] };
}

/**
 * Only what the user reported: an open severe pain report on this spot, or an answer this week of not being able to
 * train with this spot as the area.
 */
export function physioSignal(spot: BodySpot, notes: InjuryNote[], checks: WeeklyHealthCheck[] | undefined, weekStart: string, today: string): boolean {
  const severe = (openComplaintsBySpot(notes, today)[spot.id] ?? []).some((n) => n.severity === 'ernstig');
  if (severe) return true;
  return (checks ?? []).some((c) => c.weekStart === weekStart && c.trouble === 'niet_kunnen' && !!c.area && spot.injuryParts.some((p) => p.toLowerCase() === c.area!.toLowerCase()));
}

// Paired spots have a left and a right; neck, upper back and lower back lie along the spine and also have a middle.
// "Beide" is always possible and leaves the side out of the name.

export type SideChoice = BodySide | 'beide';

export const SIDE_LABEL: Record<SideChoice, string> = { links: 'Links', midden: 'Midden', rechts: 'Rechts', beide: 'Beide' };

/** In the order of the screen. A spot without a side of its own (belly, chest) has no choice. */
export function sideChoicesFor(spot: BodySpot): SideChoice[] {
  if (spot.middle) return ['links', 'midden', 'rechts', 'beide'];
  if (spot.side) return ['links', 'rechts', 'beide'];
  return [];
}

/** The other half of a pair (dij-l with dij-r). */
export function partnerOf(spot: BodySpot): BodySpot | undefined {
  if (!spot.side || spot.middle) return undefined;
  const base = spot.id.slice(0, -2);
  return BODY_SPOTS.find((s) => s.view === spot.view && s.id === `${base}-${spot.side === 'links' ? 'r' : 'l'}`);
}

/** With a pair the chosen half or both; along the spine that one spot, whose half comes from `halfClip`. */
export function spotsForSide(spot: BodySpot, side: SideChoice | undefined): BodySpot[] {
  const partner = partnerOf(spot);
  if (!partner) return [spot];
  if (side === 'beide' || side === undefined) return [spot, partner].sort((a, b) => a.cx - b.cx);
  return [spot, partner].filter((s) => s.side === side);
}

// The part of a spot along the spine that lights up, as a range on the x axis of the figure. The side is that of the
// person: on the front view their left is on the right of the picture, on the back view on the left.
const MIDDLE_STRIP = 0.34;
export function halfClip(spot: BodySpot, side: SideChoice | undefined): { x1: number; x2: number } {
  const left = spot.cx - spot.rx - 1;
  const right = spot.cx + spot.rx + 1;
  if (!spot.middle || side === undefined || side === 'beide') return { x1: left, x2: right };
  const strip = spot.rx * MIDDLE_STRIP;
  if (side === 'midden') return { x1: spot.cx - strip, x2: spot.cx + strip };
  // Left in the picture is the right side of the person on the front view.
  const imageLeft = (spot.view === 'front' ? 'rechts' : 'links') === side;
  return imageLeft ? { x1: left, x2: spot.cx - strip } : { x1: spot.cx + strip, x2: right };
}

const SIDE_WORD: Record<BodySide, string> = { links: 'links', midden: 'midden', rechts: 'rechts' };

/**
 * The name a complaint is stored under: "Knie rechts" or "Onderrug midden". The body part comes from
 * data/bodyAreas.ts, otherwise INJURY-LEGS does not recognise it. Without `side` the side of the spot counts; "beide"
 * leaves the side out, so that the name matches both.
 */
export function injuryNameFor(spot: BodySpot, side?: SideChoice): string {
  const part = spot.injuryParts[0];
  if (side === undefined) return spot.side ? `${part} ${SIDE_WORD[spot.side]}` : part;
  if (side === 'beide' || sideChoicesFor(spot).length === 0) return part;
  return `${part} ${SIDE_WORD[side]}`;
}

function sideOf(text: string): BodySide | undefined {
  const links = text.indexOf('link');
  const right = text.indexOf('recht');
  // "links en rechts" means both sides.
  if (links >= 0 && right >= 0) return undefined;
  if (links >= 0) return 'links';
  if (right >= 0) return 'rechts';
  if (text.includes('midden')) return 'midden';
  return undefined;
}

/**
 * Matches on the name of the body part. Without a side ("Knie") both sides belong to it. A name that is not on the
 * figure (elbow) gives no spot.
 */
export function spotsForInjury(note: Pick<InjuryNote, 'bodyPart'>): BodySpot[] {
  const text = note.bodyPart.toLowerCase();
  const side = sideOf(text);
  return BODY_SPOTS.filter((s) => {
    if (side && s.side && s.side !== side) return false;
    return s.injuryParts.some((p) => text.includes(p.toLowerCase()));
  });
}

/** A report on a spot along the spine without a side reads as the middle. */
export function sideOfInjury(note: Pick<InjuryNote, 'bodyPart' | 'side'>): SideChoice | undefined {
  if (note.side) return note.side;
  const named = sideOf(note.bodyPart.toLowerCase());
  if (named) return named;
  const spots = spotsForInjury(note);
  if (spots.length > 0 && spots.every((s) => s.middle)) return 'midden';
  return undefined;
}

/**
 * Pain is open until it is resolved; soreness and stiffness close by themselves, derived when reading and never
 * written.
 */
export function isOpen(note: InjuryNote, today: string): boolean {
  return isOpenOn(note, today);
}

/** The day it was resolved, or for soreness and stiffness the day it closed by itself. */
export function closedOn(note: InjuryNote): string | undefined {
  if (note.resolvedDate) return note.resolvedDate;
  return isSoreness(note) ? sorenessEnd(note) : undefined;
}

/**
 * For the amber dot and the detail of a spot. Soreness and stiffness do not count here: they have their own calm
 * look.
 */
export function openComplaintsBySpot(notes: InjuryNote[], today: string): Record<string, InjuryNote[]> {
  const out: Record<string, InjuryNote[]> = {};
  for (const note of notes.filter((n) => isOpen(n, today) && !isSoreness(n))) {
    for (const spot of spotsForInjury(note)) (out[spot.id] ??= []).push(note);
  }
  return out;
}

/** The sage glow on the figure. */
export function openSorenessBySpot(notes: InjuryNote[], today: string): Record<string, InjuryNote[]> {
  const out: Record<string, InjuryNote[]> = {};
  for (const note of notes.filter((n) => isOpen(n, today) && isSoreness(n))) {
    for (const spot of spotsForInjury(note)) (out[spot.id] ??= []).push(note);
  }
  return out;
}

const byDateDesc = (a: InjuryNote, b: InjuryNote) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/** Pain only. Soreness and stiffness expire by themselves and stand as a line below the figure. */
export function openComplaints(notes: InjuryNote[], today: string): InjuryNote[] {
  return notes.filter((n) => isOpen(n, today) && !isSoreness(n)).sort(byDateDesc);
}

export function openSoreness(notes: InjuryNote[], today: string): InjuryNote[] {
  return notes.filter((n) => isOpen(n, today) && isSoreness(n)).sort(byDateDesc);
}

/**
 * What was marked as resolved. Soreness and stiffness that closed by themselves are left out: they come back under
 * "Wat terugkomt" and would only fill the list.
 */
export function resolvedComplaints(notes: InjuryNote[], today: string): InjuryNote[] {
  return notes.filter((n) => !isOpen(n, today) && (!isSoreness(n) || !!n.resolvedDate)).sort(byDateDesc);
}

/** For a spot with a left and a right, without a side. */
export const PART_PLURAL: Record<string, string> = {
  Quadriceps: 'Bovenbenen', Knie: 'Knieën', Kuit: 'Kuiten', Schouder: 'Schouders', Hamstring: 'Hamstrings', Bil: 'Billen',
  Scheen: 'Scheenbenen', Heup: 'Heupen', Enkel: 'Enkels', Achillespees: 'Achillespezen', Pols: 'Polsen', Onderarm: 'Onderarmen',
};

/** A pair is called "Bovenbenen", because the side is chosen below it; the rest keeps its own name. */
export function spotTitle(spot: BodySpot): { title: string; sub: string } {
  const paired = sideChoicesFor(spot).length > 0 && !spot.middle;
  return { title: paired ? PART_PLURAL[spot.injuryParts[0]] ?? spot.name : spot.name, sub: spot.muscle };
}

/** With a side "Knie rechts", without a side on a pair the plural name, otherwise as stored. */
export function noteTitle(note: Pick<InjuryNote, 'bodyPart' | 'side'>): string {
  const spots = spotsForInjury(note);
  const first = spots[0];
  const side = note.side ?? sideOf(note.bodyPart.toLowerCase());
  if (first && sideChoicesFor(first).length > 0 && !first.middle && (!side || side === 'beide')) return PART_PLURAL[first.injuryParts[0]] ?? note.bodyPart;
  return note.bodyPart;
}

/** The spot to jump to from a complaint, preferably on the front view. */
export function spotForComplaint(note: Pick<InjuryNote, 'bodyPart'>): BodySpot | undefined {
  const spots = spotsForInjury(note);
  return spots.find((s) => s.view === 'front') ?? spots[0];
}

/** All names, also those on the figure, because reporting only through the figure is hard to find. */
export function reportableParts(): string[] {
  return [...BODY_PART_OPTIONS].sort((a, b) => a.localeCompare(b, 'nl'));
}

/** Today or in the past, never in the future. */
export function isValidReportDate(date: string, today: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
}
