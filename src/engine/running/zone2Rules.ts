// All limits for tempo at zone 2 on stable pieces. Almost all are own guesses, to be checked on real runs
// after two to four weeks, so they stand here and nowhere else (2026-11-09-pace-stable-pieces.md).

export const ZONE2_RULES = {
  // Heart rate and pace are smoothed over this many seconds.
  smoothSec: 30,
  // Minimum piece, no pause over 20 s (MAX_GAP_SEC).
  minPieceSec: 5 * 60,
  // A run counts with its pieces from this many seconds together; with less, one short piece would speak for all of it.
  minRunSec: 15 * 60,
  // The first 10 minutes never count.
  startAfterSec: 10 * 60,
  // Time for heart rate to settle after a clear pace change or pause.
  settleSec: 3 * 60,
  // At least this share of the 30 s values within the band around the median.
  withinShare: 0.9,
  // Heart rate band around the median of the piece, beats.
  hrBandBpm: 5,
  // Pace band around the median (flat pace, as speed), share.
  paceBand: 0.07,
  // Less up and down than this per km is flat: the real pace holds.
  flatMetresPerKm: 5,
  // The same for km counted with the current counter (`runDetail.counter` 2), which counts higher.
  flatMetresPerKmCounted: 10,
  // A piece with a mean gradient above this drops out.
  maxNetGrade: 0.02,
  // A stretch of this many metres steeper than STEEP_GRADE cuts the piece.
  steepWindowM: 200,
  steepGrade: 0.04,
  // After this minute a piece counts only while drift stayed small.
  driftFromSec: 60 * 60,
  // Pace per beat at most this share below the first stable piece.
  maxDrift: 0.03,
  // A stretch above zone 3 longer than hardSec is hard: by default nothing after its start counts.
  hardZone: 3 as const,
  hardSec: 2 * 60,
  // Exception: exactly one hard stretch of at most hardShortSec blocks only itself and hardRecoverSec after it.
  // Guesses: 6 min leaves room above the 4 min test and below a tempo block; 10 min as at the start.
  hardShortSec: 6 * 60,
  hardRecoverSec: 10 * 60,
  // Felt temperature: below free no correction, up to out a small one, above it the run does not count.
  heatFreeC: 20,
  heatOutC: 25,
  heatBpmPerC: 0.7,
  dewOutC: 18,
  // This many consecutive km give a piece, coarsely.
  minKms: 2,
  // The rest of a run without a stable piece (own estimates): fewer kilometres say too little, and it weighs half.
  restMinKms: 3,
  restWeight: 0.5,
  // A traffic light in a kilometre is fine there, a longer stop lets the heart rate drop too far.
  restPauseSec: 60,
  // A run counts with its minutes in pieces, up to this cap.
  runWeightCapMin: 30,
  // First estimate below so many runs, days or weeks.
  // Six runs is what one and a half easy runs a week give in the eight weeks; bandT keeps few runs modest.
  firstRuns: 6,
  firstSpanDays: 28,
  firstWeeks: 3,
  // The line goes through the runs of this many weeks.
  lineWeeks: 8,
  // The 80 percent band of a line through n runs: the t value for n - 2, from 4 on. With few runs the band is wider.
  bandT: [1.533, 1.476, 1.44, 1.415, 1.397, 1.383, 1.372, 1.363, 1.356, 1.35, 1.345, 1.341, 1.337, 1.333, 1.33, 1.328, 1.325],
  bandTMany: 1.31,
  // Floor for the spread per run, share of the pace.
  minSpread: 0.02,
  // Rounding in seconds; a band wider than tooWideSec says nothing.
  roundSec: 5,
  tooWideSec: 30,
  // progressMoment celebrates only when the side of the band nearest zero is this much faster.
  celebrateSec: 5,
} as const;
