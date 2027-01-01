// A chest strap on Android: HeartStrap.java reads the heart rate over Bluetooth and connects again by itself after a drop.
// The heart rate stays in memory, except in the test mode of a guided run (HeartLog.java). Which strap is yours is kept on the phone itself and is in no backup. An installed
// app from before this part does not have it.

import { Capacitor, registerPlugin } from '@capacitor/core';

export interface StrapState {
  /** "none": no strap chosen, or nobody asks for it. */
  phase: 'none' | 'permission' | 'bluetooth' | 'searching' | 'on';
  /** Only while it is from now: the phone leaves out a number of more than five seconds old. */
  bpm?: number;
  /** The strap says that it does not feel skin; `bpm` can then be an old one. */
  loose?: boolean;
  /** There was a heart rate, and the phone is looking for the strap again. */
  lost?: boolean;
}

export interface StrapCheck {
  radio: boolean;
  bluetooth: boolean;
  /** "denied": Android no longer shows its question. */
  permission: 'granted' | 'ask' | 'denied';
  /** Before Android 12 a search needs the location: its permission, and the switch of the phone. */
  byPlace?: boolean;
  place: boolean;
  /** Of the strap you chose; empty when it has none. */
  name?: string;
}

export interface FoundStrap {
  id: string;
  name: string;
  rssi: number;
}

interface HeartStrapPlugin {
  check(): Promise<StrapCheck>;
  ask(): Promise<{ permission: StrapCheck['permission'] }>;
  turnOn(): Promise<{ bluetooth: boolean }>;
  find(): Promise<{ why?: 'permission' | 'bluetooth' | 'failed' }>;
  stopFind(): Promise<void>;
  pair(strap: { id: string; name: string }): Promise<void>;
  forget(): Promise<void>;
  start(): Promise<StrapState>;
  stop(): Promise<void>;
  addListener(event: 'state', listener: (state: StrapState) => void): Promise<{ remove(): Promise<void> }>;
  addListener(event: 'found', listener: (strap: FoundStrap) => void): Promise<{ remove(): Promise<void> }>;
}

export interface HeartStrap {
  check(): Promise<StrapCheck>;
  ask(): Promise<StrapCheck['permission']>;
  /** False when you said no. */
  turnOn(): Promise<boolean>;
  /** Ends with the search, with the reason when it stopped halfway. The same strap can come more than once. */
  find(onFound: (strap: FoundStrap) => void): Promise<'permission' | 'bluetooth' | 'failed' | undefined>;
  stopFind(): Promise<void>;
  pair(strap: FoundStrap): Promise<void>;
  forget(): Promise<void>;
  /** For state/heartStrap.ts only, which counts who looks. */
  follow(listener: (state: StrapState) => void): () => void;
}

let plugin: HeartStrapPlugin | undefined;

export const hasHeartStrap = (): boolean => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('HeartStrap');

/** Null in a browser, on an iPhone and in an installed app that is older than this part. */
export function heartStrap(): HeartStrap | null {
  if (!hasHeartStrap()) return null;
  const native = (plugin ??= registerPlugin<HeartStrapPlugin>('HeartStrap'));
  return {
    check: () => native.check(),
    ask: async () => (await native.ask()).permission,
    turnOn: async () => (await native.turnOn()).bluetooth,
    async find(onFound) {
      const added = await native.addListener('found', onFound);
      try {
        return (await native.find()).why;
      } finally {
        void added.remove().catch(() => undefined);
      }
    },
    stopFind: () => native.stopFind(),
    pair: ({ id, name }) => native.pair({ id, name }),
    forget: () => native.forget(),
    follow(listener) {
      let live = true;
      const hear = (state: StrapState) => {
        if (live) listener(state);
      };
      // The listener first: without one the phone lets go of the strap.
      const added = native.addListener('state', hear);
      void added.then(() => (live ? native.start().then(hear) : undefined)).catch(() => undefined);
      return () => {
        live = false;
        void native.stop().catch(() => undefined);
        void added.then((handle) => handle.remove()).catch(() => undefined);
      };
    },
  };
}
