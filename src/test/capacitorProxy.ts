// A stand-in for a Capacitor plugin in tests. Real plugins (registerPlugin) are a Proxy that gives every property a
// method, `then` too. A promise resolved with one calls `plugin.then(resolve, reject)`; native does not know it and
// never calls either, so the promise hangs. This stand-in does the same.

export function fakeCapacitorPlugin(methods: Record<string, (...args: unknown[]) => unknown> = {}): Record<string, (...args: unknown[]) => Promise<unknown>> {
  return new Proxy({} as Record<string, (...args: unknown[]) => Promise<unknown>>, {
    get(_target, prop) {
      if (typeof prop !== 'string') return undefined;
      // `then`: a promise that never calls resolve or reject.
      if (prop === 'then') return () => new Promise<never>(() => undefined);
      const method = methods[prop];
      return (...args: unknown[]) => Promise.resolve(method ? method(...args) : {});
    },
  });
}

// Waits for the outcome, or gives 'hangt' after ms.
export function settlesWithin<T>(promise: Promise<T>, ms = 100): Promise<T | 'hangt'> {
  return Promise.race([promise, new Promise<'hangt'>((resolve) => setTimeout(() => resolve('hangt'), ms))]);
}
