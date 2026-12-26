// The Briefing is a layer over Vandaag or Week, and a row that opens a page closes all layers first. The Briefing
// leaves a mark when it goes, so that Back to the same page opens it again.

// The mission card or the evening card on Vandaag, or the sheet of a training (Vandaag or Week).
export type BriefingOrigin = 'mission' | 'evening' | 'sheet';

export interface BriefingReturn {
  origin: BriefingOrigin;
  templateId: string;
  date: string;
  // The sheet of a training only opens with a planned training.
  sessionId?: string;
  // The router path below the Briefing and its history step: only a step back to exactly that step reopens it, not a
  // later visit to the same page.
  path: string;
  entry?: string;
  // Milliseconds since the epoch.
  at: number;
}

// After a longer absence Back just opens the page.
export const BRIEFING_RETURN_MS = 30 * 60_000;

export interface ReturnHere {
  path: string;
  entry?: string;
  // Reached with a step back (the router says POP), not with a tap on the tab bar or a link.
  back: boolean;
  now: number;
  origin: BriefingOrigin;
  // Whether the mark belongs to this layer (same training and day). If not, it stays for another layer.
  accepts?: (mark: BriefingReturn) => boolean;
}

// `keep`: the mark stays for another layer on the same page. Otherwise it is used up, also when nothing opens.
export function briefingReturnFor(mark: BriefingReturn | undefined, here: ReturnHere): { open: BriefingReturn | undefined; keep: boolean } {
  if (!mark) return { open: undefined, keep: false };
  if (!here.back || mark.path !== here.path || mark.entry !== here.entry) return { open: undefined, keep: false };
  if (here.now - mark.at > BRIEFING_RETURN_MS || here.now < mark.at) return { open: undefined, keep: false };
  if (mark.origin !== here.origin || (here.accepts && !here.accepts(mark))) return { open: undefined, keep: true };
  if (mark.origin !== 'mission' && !mark.sessionId) return { open: undefined, keep: false };
  return { open: mark, keep: false };
}
