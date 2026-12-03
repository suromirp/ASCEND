// ASCEND: de ontwikkelvlag. Aan met `localStorage.setItem('ascend.debug', '1')` in de console van het toestel; uit met
// removeItem. Alleen voor regels in de console (zoals de schaduw van het spierbudget, engine/budgetShadow.ts), nooit
// voor iets op het scherm. Zonder localStorage of bij een fout: uit.

export const DEBUG_KEY = 'ascend.debug';

export function debugOn(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DEBUG_KEY) === '1';
  } catch {
    return false;
  }
}
