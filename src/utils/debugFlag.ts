// Turn it on with `localStorage.setItem('ascend.debug', '1')` in the console of the device. Only for lines in the
// console, never for something on the screen.

const DEBUG_KEY = 'ascend.debug';

export function debugOn(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DEBUG_KEY) === '1';
  } catch {
    return false;
  }
}
