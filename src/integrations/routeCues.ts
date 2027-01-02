// A guided run on Android: RouteCueService.java follows your place, also with the screen off, and plays the cues. The
// place stays on the phone, in memory, and is gone when the run stops; only the test mode keeps it, with the heart rate
// of a chest strap, in a file on the phone that nobody sees until you share it. The line, the cues, the sounds and the texts go
// from here to there, so they change without a new APK. An older app does not have this part.

import { Capacitor, registerPlugin } from '@capacitor/core';
import type { RoutePoint } from '../models/route';
import type { CueSound, TurnCue } from '../models/turnCue';

/** `wav` is base64 and also the fallback when the phone has no voice for `say`. */
export interface CueAudio {
  wav?: string;
  say?: string;
  /** The same with "{m}" for the metres; the phone uses it when it knows them for sure. */
  sayAt?: string;
  /** -1 is left, 1 is right; only for `say`, a wav has its side already. */
  pan?: number;
}

/** Said with the metres when you go on on a new route: a much longer one, one that turns you round too, or turning back. */
type LongerSound = 'longer' | 'aroundLonger' | 'aroundBack';
export type CueSounds = Partial<Record<CueSound | LongerSound | `step${number}`, CueAudio>>;

/** What is needed before a run can start. */
interface RouteCuesCheck {
  place: boolean;
  gps: boolean;
  notifications: boolean;
  earbuds: boolean;
  /** Left out by an installed app from before these parts. */
  testMode?: boolean;
  /** The test mode also keeps the heart rate of a chest strap. */
  heartLog?: boolean;
  spokenMetres?: boolean;
  changeSound?: boolean;
  /** Knows the cues for a roundabout. */
  roundabouts?: boolean;
  /** The phone saves power, and may then stop the gps with the screen off. */
  saver?: boolean;
  /** Can go on on another line during a run. */
  otherWay?: boolean;
  /** It can go on on a new route from where you are, and knows when you are on it. */
  newRoute?: boolean;
  /** It keeps the clock of the steps of your training, and says each one. */
  steps?: boolean;
  /** Words that are no turn do not change when a turn sounds. */
  saysLonger?: boolean;
  /** It follows you up and down a hill, however often, and says how far you are in a step. */
  hills?: boolean;
  /** It runs without a route, and keeps the way you went to bring you back. */
  freeRun?: boolean;
}

/** One run kept by the test mode. */
export interface RunLogFile {
  name: string;
  startedMs: number;
  seconds: number;
  /** Still being written. */
  open: boolean;
}

interface GuidedRun {
  /** Left out with `free`. */
  points: readonly RoutePoint[];
  /** Without a route. */
  free?: true;
  cues: readonly TurnCue[];
  sounds: CueSounds;
  vibrate: boolean;
  leadSec: number;
  language: string;
  /** Seconds per step of the training, 0 for one that ends with a tap. Their sounds are `step0` and on, the last one for the end. */
  steps?: number[];
  /** Which of them go up or down a hill. */
  hills?: boolean[];
  /** The test mode keeps the run, with this on top of it. */
  log?: Record<string, unknown>;
  texts: { channel: string; stop: string; waiting: string; testMode: string; /** With "{m}" for the metres. */ distance: string; /** With "{km}". */ distanceKm: string; left: string; /** With "{time}". */ back: string; /** Without a route, with "{km}" and "{far}". */ ran?: string; toStart?: string; saver: string; labels: Record<CueSound, string> };
  /** The arrows of the notification, as lines in a box of 24 by 24. */
  signs: Partial<Record<CueSound | 'straight', { d: string; mirrored?: boolean }>>;
}

export interface GuidedState {
  /** `free`: a run without a route, and your start is known. */
  phase: 'none' | 'waiting' | 'free' | 'on' | 'off' | 'lost' | 'done' | 'stopped';
  /** Your place on the route is known. */
  found?: boolean;
  /** You run the route the wrong way round; `phase` is 'off' then. An older app never says it. */
  backwards?: boolean;
  /** You turned round after that, and are not on the route yet. */
  turned?: boolean;
  /** How far back your start is, when you left from it the wrong way. */
  homeM?: number;
  /** Along the route, or what you ran without one. */
  alongM?: number;
  /** Without a route: how many places `track` has. */
  places?: number;
  /** Since the start of the run; an older app leaves it out. */
  goneSec?: number;
  nextKey?: CueSound;
  nextM?: number;
  lat?: number;
  lon?: number;
  accuracyM?: number;
  bearing?: number;
  /** Your speed right now, calmed; left out when you stand still or it is not known. */
  speedMps?: number;
  /** When you are back at the start, from your own pace; left out as long as that is not known, and by an older app. */
  backAtMs?: number;
  /** The phone is locked and shows the run above its lock screen. */
  locked?: boolean;
  /** The last cue that sounded, and how long ago. */
  heardKey?: CueSound | LongerSound;
  heardSec?: number;
  /** The phone saves power. */
  saver?: boolean;
  /** You chose silence for this run. */
  silent?: boolean;
  /** The step you are in, counted from 0; as many as there are when the training is over. Left out without steps. */
  step?: number;
  /** Left out for a step that ends with a tap. */
  stepLeftSec?: number;
  stepSec?: number;
  /** How far along the route you came in this step. */
  stepM?: number;
  /** Only in the test mode: whether the run is being kept. */
  log?: 'on' | 'failed';
}

interface RouteCuesPlugin {
  check(): Promise<RouteCuesCheck>;
  start(options: Omit<GuidedRun, 'points'> & { line: [number, number][] }): Promise<void>;
  change(options: { sounds: CueSounds; vibrate: boolean; language: string }): Promise<void>;
  goOn(options: { line: [number, number][]; cues: readonly TurnCue[]; leadSec: number; sameM: number; jumps?: number[]; say?: CueSound | LongerSound; sayM?: number }): Promise<void>;
  track(options: { from: number }): Promise<{ points: [number, number][] }>;
  nextStep(options: { from: number }): Promise<void>;
  stop(): Promise<void>;
  status(): Promise<GuidedState>;
  overLock(options: { on: boolean }): Promise<void>;
  unlock(): Promise<{ unlocked: boolean }>;
  openSaver(): Promise<void>;
  preview(options: { key: CueSound; sounds: CueSounds; vibrate: boolean; language: string; metres: number }): Promise<{ voice?: boolean } | undefined>;
  logs(): Promise<{ logs: RunLogFile[] }>;
  shareLog(options: { name: string }): Promise<void>;
  deleteLog(options: { name: string }): Promise<void>;
  addListener(event: 'state', listener: (state: GuidedState) => void): Promise<{ remove(): Promise<void> }>;
}

export interface RouteCues {
  check(): Promise<RouteCuesCheck>;
  /** False when the phone refused; then nothing runs. */
  start(run: GuidedRun): Promise<boolean>;
  /** Another sound while you run. Empty sounds without vibration are silence. */
  change(options: { sounds: CueSounds; vibrate: boolean; language: string }): Promise<void>;
  /** The run goes on on this line, the same as the one before up to `sameM`. False when the phone stays on the old one. `jumps` are the points that end a straight piece nobody runs, `say` is heard at once; an older app reads neither. */
  goOn(options: Pick<GuidedRun, 'points' | 'cues' | 'leadSec'> & { sameM: number; jumps?: number[]; say?: CueSound | LongerSound; sayM?: number }): Promise<boolean>;
  /** The way you went without a route, from place number `from` on. Nothing when the phone does not answer. */
  track(from: number): Promise<RoutePoint[]>;
  /** On to the step after `from`, before its time. False when you were already further. */
  nextStep(from: number): Promise<boolean>;
  stop(): Promise<void>;
  status(): Promise<GuidedState>;
  /** The run stands above the lock screen; an older app leaves it behind the lock. */
  overLock(on: boolean): Promise<void>;
  /** Asks for the code when the phone is locked. False when you do not give it. */
  unlock(): Promise<boolean>;
  /** The page of the phone where power saving goes off. */
  openSaver(): Promise<void>;
  /** False when the phone has no voice for this language, so that you heard the tone. */
  preview(key: CueSound, sound: CueAudio, options: { vibrate: boolean; language: string; metres: number }): Promise<boolean>;
  logs(): Promise<RunLogFile[]>;
  shareLog(name: string): Promise<void>;
  deleteLog(name: string): Promise<void>;
  onState(listener: (state: GuidedState) => void): () => void;
}

let plugin: RouteCuesPlugin | undefined;
const pairs = (points: readonly RoutePoint[]) => points.map((p): [number, number] => [p.lat, p.lon]);

/** `missing`: the installed app is older than this part. `null`: not the Android app. */
export function routeCues(): RouteCues | 'missing' | null {
  if (!Capacitor.isNativePlatform()) return null;
  if (!Capacitor.isPluginAvailable('RouteCues')) return 'missing';
  const native = (plugin ??= registerPlugin<RouteCuesPlugin>('RouteCues'));
  return {
    check: () => native.check(),
    async start({ points, ...run }) {
      try {
        await native.start({ ...run, line: pairs(points) });
        return true;
      } catch {
        return false;
      }
    },
    change: (options) => native.change(options),
    goOn: ({ points, ...rest }) => native.goOn({ ...rest, line: pairs(points) }).then(() => true, () => false),
    track: (from) => native.track({ from }).then(({ points }) => points.map(([lat, lon]) => ({ lat, lon })), () => []),
    nextStep: (from) => native.nextStep({ from }).then(() => true, () => false),
    stop: () => native.stop(),
    status: () => native.status(),
    overLock: (on) => native.overLock({ on }).catch(() => undefined),
    // An app without this never shows anything above the lock screen, so there is nothing to unlock.
    unlock: () => native.unlock().then((answer) => answer.unlocked, () => true),
    openSaver: () => native.openSaver().catch(() => undefined),
    preview: async (key, sound, options) => (await native.preview({ key, sounds: { [key]: sound }, ...options }))?.voice !== false,
    logs: async () => (await native.logs()).logs,
    shareLog: (name) => native.shareLog({ name }),
    deleteLog: (name) => native.deleteLog({ name }),
    onState(listener) {
      const added = native.addListener('state', listener);
      return () => void added.then((handle) => handle.remove()).catch(() => undefined);
    },
  };
}
