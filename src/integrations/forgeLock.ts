// Forge on a locked Android phone: ForgeLockPlugin.java lets the app stand above the lock screen while you train, says
// when the phone locks, and shows the live notification. What is on the screen comes from the page. An app from before
// this part, and the browser, do nothing.

import { Capacitor, registerPlugin } from '@capacitor/core';
import type { LockNotice } from '../engine/forge/session/lockScreen';

type ForgeLockNotice = LockNotice & {
  channel: string;
  /** The drawing of the exercise, a png as base64. */
  picture?: string;
};

interface ForgeLockPlugin {
  overLock(options: { on: boolean }): Promise<{ locked: boolean }>;
  unlock(): Promise<{ unlocked: boolean }>;
  aside(): Promise<void>;
  show(notice: ForgeLockNotice): Promise<void>;
  hide(): Promise<void>;
  addListener(event: 'locked', listener: (state: { locked: boolean }) => void): Promise<{ remove(): Promise<void> }>;
}

export interface ForgeLock {
  /** While it is on, `onLocked` hears when the phone locks and unlocks. Gives back how to stop. */
  above(onLocked: (locked: boolean) => void): () => void;
  /** Asks for the code. False when you do not give it. */
  unlock(): Promise<boolean>;
  /** Gives way to the lock screen of the phone, until it is unlocked. An older app stays where it is. */
  aside(): void;
  show(notice: ForgeLockNotice): void;
  hide(): void;
}

let plugin: ForgeLockPlugin | undefined;

export function forgeLock(): ForgeLock | null {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('ForgeLock')) return null;
  const native = (plugin ??= registerPlugin<ForgeLockPlugin>('ForgeLock'));
  const quiet = () => undefined;
  return {
    above(onLocked) {
      let live = true;
      const tell = (state: { locked: boolean }) => { if (live) onLocked(state.locked); };
      const added = native.addListener('locked', tell);
      // First the listener, or a phone that locks in between is missed and shows all of Forge.
      void added.then(() => (live ? native.overLock({ on: true }).then(tell) : undefined)).catch(quiet);
      return () => {
        live = false;
        void native.overLock({ on: false }).catch(quiet);
        void added.then((handle) => handle.remove()).catch(quiet);
      };
    },
    unlock: () => native.unlock().then((answer) => answer.unlocked, () => false),
    aside: () => void native.aside().catch(quiet),
    show: (notice) => void native.show(notice).catch(quiet),
    hide: () => void native.hide().catch(quiet),
  };
}
