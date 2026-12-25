// Long work on the main thread in small steps, so that the screen keeps answering.

const STEP_MS = 24;

/** Call the result after every piece of work: it lets the browser through once a step has lasted long enough. */
export function smallSteps(): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < STEP_MS) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
    since = performance.now();
  };
}
