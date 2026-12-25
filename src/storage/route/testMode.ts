// Whether the test mode of a guided run is on: then the phone keeps the run with its cues (RunLog.java). Only on this
// phone and never in the backup, just like the runs themselves.

const KEY = 'ascend.testMode';

export function testModeOn(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

/** Whether it was kept. */
export function setTestMode(on: boolean): boolean {
  try {
    if (on) localStorage.setItem(KEY, 'on');
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
