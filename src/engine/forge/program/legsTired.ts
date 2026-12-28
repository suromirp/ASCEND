// Why a strength training goes easier on the legs, and the one way to say it.

import { capitalize } from '../../../utils/capitalize';
import { legsTiredText as text } from '../../../text/legsTired';

export interface LegsTired {
  /** What the legs are tired from, in words. */
  because: string;
  /** The leg index, the source of the word on the pages about your legs, calls them fresh. Only for now, not for a log. */
  fresh?: true;
  /** You reported soreness yourself, or had pain in your legs: then no sentence calls them fresh. */
  reported?: 'sore' | 'pain';
}

/** The start of every sentence about these legs, so that no screen calls them tired while another calls them fresh. */
function lead({ because, fresh, reported }: LegsTired): string {
  if (!fresh) return text.tired(because);
  if (reported) return reported === 'sore' ? text.reported : capitalize(text.neutral(because));
  return text.fresh(because);
}

export const legsTiredLine = (tired: LegsTired) => (tired.fresh ? text.freshLine : text.line)(lead(tired));
export const legsTiredReason = (tired: LegsTired, nearest = false) => (nearest ? text.reasonNearest : text.reason)(lead(tired));
