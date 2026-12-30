import type { Ground } from '../../../engine/route/turns/terrain';
import type { CueSound } from '../../../models/turnCue';
import { formatNumberNL } from '../../../utils/number';

/** By `steepnessOf`: up to 3, 6 and 10 per cent, and steeper. */
export const CLIMB_COLOR = ['var(--color-climb-0)', 'var(--color-climb-1)', 'var(--color-climb-2)', 'var(--color-climb-3)'];
export const GROUND_COLOR: Record<Ground, string> = { paved: 'var(--color-ground-paved)', gravel: 'var(--color-ground-gravel)', path: 'var(--color-ground-path)' };

/** Whole per cents: against the Dutch height survey nine of ten slopes were right within one. */
export const percentText = (grade: number): string => wholeText(grade * 100);

export const wholeText = (n: number): string => String(Math.round(n) || 0).replace('-', '\u2212');

// On a short phone the height goes into the sheet you pull up, so that the map keeps its room.
export const SHORT_PX = 700;

/** In steps you can see while running: 40 m, 350 m, 1,2 km. */
export function metresText(m: number): { value: string; unit: 'm' | 'km' } {
  return m < 995 ? { value: String(Math.max(10, Math.round(m / 10) * 10)), unit: 'm' } : { value: formatNumberNL(m / 1000, 1), unit: 'km' };
}

const RIGHT = 'M7 20v-7a4 4 0 0 1 4-4h8M14.5 4.5 19 9l-4.5 4.5';
const RIGHT_LEFT = 'M6 20.5v-4a3.5 3.5 0 0 1 3.5-3.5h4a3.5 3.5 0 0 0 3.5-3.5V4M12.5 8.5 17 4l4.5 4.5';
// Two square corners, so that it does not look like turning around.
const RIGHT_RIGHT = 'M4 20V6h13v12.5M12.5 14l4.5 4.5 4.5-4.5';
const AROUND = 'M15.5 20V7.5a3.5 3.5 0 0 0-7 0V19M4.5 15l4 4 4-4';
const STRAIGHT = 'M12 20V5M5.5 11.5 12 5l6.5 6.5';
const FINISH = 'M6.5 21V4h11l-3 4 3 4h-11';

// Half a roundabout with your way through it.
const ROUND_RIGHT = { d: 'M9.5 22.5v-4a6 6 0 0 0 6-6h7M19 9l3.5 3.5L19 16', behind: 'M9.5 6.5a6 6 0 1 0 0 12a6 6 0 1 0 0-12' };
const ROUND_STRAIGHT = { d: 'M12 23v-4a6 6 0 0 0 0-12V1.5M8.5 5 12 1.5 15.5 5', behind: 'M12 7a6 6 0 1 0 0 12a6 6 0 1 0 0-12' };

/** In a box of 24 by 24, drawn as a line. The notification of the phone draws the same ones. */
export const SIGNS: Partial<Record<CueSound | 'straight', { d: string; mirrored?: boolean; /** Lies faint behind it. */ behind?: string }>> = {
  straight: { d: STRAIGHT },
  right: { d: RIGHT },
  left: { d: RIGHT, mirrored: true },
  'right-left': { d: RIGHT_LEFT },
  'left-right': { d: RIGHT_LEFT, mirrored: true },
  'right-right': { d: RIGHT_RIGHT },
  'left-left': { d: RIGHT_RIGHT, mirrored: true },
  roundRight: ROUND_RIGHT,
  roundLeft: { ...ROUND_RIGHT, mirrored: true },
  roundStraight: ROUND_STRAIGHT,
  exitRight: { d: RIGHT },
  exitLeft: { d: RIGHT, mirrored: true },
  around: { d: AROUND },
  wrongWay: { d: AROUND },
  end: { d: FINISH },
  // Turned toward the line by TurnStrip.
  off: { d: STRAIGHT },
};

/** In the notification an arrow that does not turn along would point the wrong way, so beside the route it is a mark. */
export const NOTICE_SIGNS: typeof SIGNS = { ...SIGNS, off: { d: 'M12 4v10M12 19.5v.1' }, lost: { d: 'M12 4v10M12 19.5v.1' } };
