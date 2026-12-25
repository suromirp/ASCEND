// Your own verdict on one test run, next to the logs so the log never changes. 'ignore' ("Telt niet mee") keeps the
// test out of your paces and the prediction; 'counts' ("Telt mee") takes in a test that was slower than the one
// before.

export type TestVerdict = 'counts' | 'ignore';

export interface TestJudgment {
  logId: string;
  verdict: TestVerdict;
  /** ISO date of your answer. */
  date: string;
}
