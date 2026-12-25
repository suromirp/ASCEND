// The runs that the test mode kept on the phone. They hold real places: nothing here reads or sends them, the phone only
// opens its own share sheet with the file you choose.

import { withTimeout } from '../utils/withTimeout';
import { routeCues, type RunLogFile } from './routeCues';

const LIMIT_MS = 5_000;

/** Undefined when the phone does not answer; empty outside the Android app and in one from before the test mode. */
export async function runLogs(): Promise<RunLogFile[] | undefined> {
  const phone = routeCues();
  if (!phone || phone === 'missing') return [];
  try {
    if (!(await withTimeout(phone.check(), LIMIT_MS)).testMode) return [];
    return await withTimeout(phone.logs(), LIMIT_MS);
  } catch {
    return undefined;
  }
}

async function done(job: Promise<void> | undefined): Promise<boolean> {
  if (!job) return false;
  try {
    await withTimeout(job, LIMIT_MS);
    return true;
  } catch {
    return false;
  }
}

const phone = () => {
  const cues = routeCues();
  return cues === 'missing' ? undefined : cues;
};

export const shareRunLog = (name: string): Promise<boolean> => done(phone()?.shareLog(name));
export const eraseRunLog = (name: string): Promise<boolean> => done(phone()?.deleteLog(name));

/** With all data of the app. */
export async function eraseRunLogs(): Promise<void> {
  for (const log of (await runLogs()) ?? []) await eraseRunLog(log.name);
}
