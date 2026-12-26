// Whether the test mode of a guided run is on: then the phone keeps the run with its cues (RunLog.java). Not in the
// backup of ASCEND. Android's own backup takes this switch along to a new phone, but never the runs themselves.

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
