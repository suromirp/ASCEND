// The limits of the short test. Each is a guess from research, to be tuned after six to eight tests on the
// own spread.

export const SHORT_TEST_RULES = {
  // 10 min warm-up, 4 min at test pace, 1 min standing.
  warmupSec: 10 * 60,
  testSec: 4 * 60,
  standSec: 60,
  // A shorter easy run gets no test: too little run is left.
  minRunMinutes: 25,
  // Where the test piece is searched: a start between these minutes.
  searchFromSec: 5 * 60,
  searchToSec: 20 * 60,
  // A start between minute 8 and 15 is comparable (heart rate drift: always the same moment).
  validFromSec: 8 * 60,
  validToSec: 15 * 60,
  // The fastest 4 minutes is a test within 8% of the test pace, comparable within 2%.
  foundTolerance: 0.08,
  paceTolerance: 0.02,
  // A pause splits the test with this much running on both sides, within 15% of the test pace: short pieces swing.
  splitSideSec: 30,
  splitTolerance: 0.15,
  // Heart rate of the test: mean of the last 60 seconds.
  lastSec: 60,
  // A longer heart rate gap in that minute voids the test.
  maxHrGapSec: 15,
  // A stop: under this many metres in more than this many seconds.
  stopMetres: 3,
  maxStopSec: 10,
  // Stood still: under this many metres in the minute after.
  stillMetres: 25,
  // Heart rate at end of test and of the standing minute: mean of the last 5 and 10 seconds.
  dropHalfSec: 5,
  // Own median: the last so many valid tests; a verdict only from the minimum.
  baselineMax: 6,
  baselineMin: 4,
  // Beats from the median from which it is probably real (with strap, and at the wrist).
  notableBpm: 4,
  wristNotableBpm: 8,
  // This much higher RPE than usual counts as heavier.
  harderRpe: 1,
} as const;
