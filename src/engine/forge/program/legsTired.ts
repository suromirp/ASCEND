// Why a strength training goes easier on the legs, and the one way to say it.

import { legsTiredText as text } from '../../../text/legsTired';

export interface LegsTired {
  /** What the legs are tired from, in words. */
  because: string;
  /** The leg index, the source of the word on the pages about your legs, calls them fresh. Only for now, not for a log. */
  fresh?: true;
  /** You reported soreness yourself. */
  sore?: true;
}

/** The start of every sentence about these legs, so that no screen calls them tired while another calls them fresh. */
function lead({ because, fresh, sore }: LegsTired): string {
  if (!fresh) return text.tired(because);
  return sore ? text.reported : text.fresh(because);
}

export const legsTiredLine = (tired: LegsTired) => (tired.fresh ? text.freshLine : text.line)(lead(tired));
export const legsTiredReason = (tired: LegsTired) => text.reason(lead(tired));
