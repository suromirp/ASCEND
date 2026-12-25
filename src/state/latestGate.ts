// Only the last read counts: two loadState calls can finish in reverse order and the older would overwrite the
// newer. Each gets a sequence number and only the last started shows its outcome. A superseded read returns only
// after the newest is done or failed, so a caller always sees a shown outcome.

export interface LatestRunner {
  run(work: (stillLatest: () => boolean) => Promise<void>): Promise<void>;
}

export function createLatestRunner(): LatestRunner {
  let last = 0;
  let latest: Promise<void> = Promise.resolve();
  return {
    run(work) {
      const ticket = ++last;
      const stillLatest = () => ticket === last;
      const done = (async () => {
        await work(stillLatest);
        if (!stillLatest()) await latest;
      })();
      latest = done;
      return done;
    },
  };
}
