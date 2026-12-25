// A guided run on Android: RouteCueService.java follows your place, also with the screen off, and plays the cues. The
// place stays on the phone, in memory, and is gone when the run stops; only the test mode keeps it, in a file on the
// phone that nobody sees until you share it. The line, the cues, the sounds and the texts go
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

export type CueSounds = Partial<Record<CueSound, CueAudio>>;

/** What is needed before a run can start. */
interface RouteCuesCheck {
  place: boolean;
  gps: boolean;
  notifications: boolean;
  earbuds: boolean;
  /** Left out by an installed app from before these parts. */
  testMode?: boolean;
  spokenMetres?: boolean;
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
  points: readonly RoutePoint[];
  cues: readonly TurnCue[];
  sounds: CueSounds;
  vibrate: boolean;
  leadSec: number;
  language: string;
  /** The test mode keeps the run, with this on top of it. */
  log?: Record<string, unknown>;
  texts: { channel: string; stop: string; waiting: string; testMode: string; /** With "{m}" for the metres. */ distance: string; labels: Record<CueSound, string> };
}

export interface GuidedState {
  phase: 'none' | 'waiting' | 'on' | 'off' | 'lost' | 'done' | 'stopped';
  /** Your place on the route is known. */
  found?: boolean;
  alongM?: number;
  nextKey?: CueSound;
  nextM?: number;
  lat?: number;
  lon?: number;
  accuracyM?: number;
  bearing?: number;
  /** Only in the test mode: whether the run is being kept. */
  log?: 'on' | 'failed';
}

interface RouteCuesPlugin {
  check(): Promise<RouteCuesCheck>;
  start(options: Omit<GuidedRun, 'points'> & { line: [number, number][] }): Promise<void>;
  stop(): Promise<void>;
  status(): Promise<GuidedState>;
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
  stop(): Promise<void>;
  status(): Promise<GuidedState>;
  /** False when the phone has no voice for this language, so that you heard the tone. */
  preview(key: CueSound, sound: CueAudio, options: { vibrate: boolean; language: string; metres: number }): Promise<boolean>;
  logs(): Promise<RunLogFile[]>;
  shareLog(name: string): Promise<void>;
  deleteLog(name: string): Promise<void>;
  onState(listener: (state: GuidedState) => void): () => void;
}

let plugin: RouteCuesPlugin | undefined;

/** `missing`: the installed app is older than this part. `null`: not the Android app. */
export function routeCues(): RouteCues | 'missing' | null {
  if (!Capacitor.isNativePlatform()) return null;
  if (!Capacitor.isPluginAvailable('RouteCues')) return 'missing';
  const native = (plugin ??= registerPlugin<RouteCuesPlugin>('RouteCues'));
  return {
    check: () => native.check(),
    async start({ points, ...run }) {
      try {
        await native.start({ ...run, line: points.map((p) => [p.lat, p.lon]) });
        return true;
      } catch {
        return false;
      }
    },
    stop: () => native.stop(),
    status: () => native.status(),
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
