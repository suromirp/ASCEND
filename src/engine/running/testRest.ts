// Rest before a test (2026-11-02-rest-before-a-test.md), apart from the planner so the settings need not load
// the scheduler. The rule is in scheduler.ts (testPairConflict, tooCloseBeforeTest) and TEST-REST. Pure.

export type TestRestHours = 48 | 72;

/** The advice: 72 hours between the last heavy run or leg day and a test. */
export const TEST_REST_ADVICE: TestRestHours = 72;

/** Only 48 counts as 48; everything else, also nothing, is the advice. */
export function resolveTestRest(value: unknown): TestRestHours {
  return value === 48 ? 48 : TEST_REST_ADVICE;
}
