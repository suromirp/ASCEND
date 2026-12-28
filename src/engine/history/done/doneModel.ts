// What the screen after one training shows, ready to draw. The screen calculates nothing of its own.

import type { DoneTomorrow } from './doneTomorrow';
import type { DoneRoad } from './doneRoad';

export interface DoneVerdict {
  tone: 'good' | 'plain' | 'warn' | 'waiting';
  title: string;
  text?: string;
}

export interface DoneFigure {
  id: 'time' | 'distance' | 'pace' | 'gain' | 'loss' | 'pack' | 'heart';
  value: string;
  unit: string;
}

export type Point = [x: number, y: number];

/** Every number from 0 to 1: left to right, and from the bottom of its own strip to the top. */
export interface DoneChart {
  hr: { tone: 'in' | 'above' | 'below'; points: Point[] }[];
  pace: Point[][];
  height: Point[];
  band?: { zone: number; from: number; to: number };
  paceStart?: { text: string; at: number };
  paceEnd?: { text: string; at: number };
  axis: [string, string, string];
  shade?: { from: number; to: number };
  /** In words, for who cannot see it. */
  label: string;
}

export interface DoneZones {
  parts: { zone: 1 | 2 | 3 | 4 | 5; minutes: number; share: number }[];
  target?: number;
  label: string;
}

export interface DoneRepeat {
  index: number;
  /** Absent when the repeats are too short for a pace of their own; then the highest heart rate stands there. */
  pace?: string;
  top?: number;
  /** Beats the heart rate fell in the minute after. */
  drop?: number;
}

export interface DoneSetsRow {
  name: string;
  asked?: string;
  reps: string;
  weight?: string;
  heavier: boolean;
}

/** `ready`: the chart is there. `loading` and `failed` keep its place. `none`: there is no line to come. */
export type LinePhase = 'ready' | 'loading' | 'failed' | 'none';

export interface DoneScreen {
  eyebrow: string;
  title: string;
  verdict: DoneVerdict;
  line: LinePhase;
  chart?: DoneChart;
  /** Large, then small. */
  figures: { main: DoneFigure[]; extra: DoneFigure[]; fromWatch: boolean };
  /** Why there is no chart. */
  lessData?: string;
  zones?: DoneZones;
  repeats?: DoneRepeat[];
  sets?: DoneSetsRow[];
  next?: { title: string; headline: string; text: string };
  /** The series is on its way and can still give `next`, so its place is held. */
  nextWaits: boolean;
  road?: DoneRoad;
  tomorrow?: DoneTomorrow;
}
