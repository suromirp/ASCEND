// A button must not stay on "Bezig..." because an answer stalls: after the limit this throws, and the caller puts the
// button back in a finally.

export class TimeoutError extends Error {
  constructor(message = 'Het duurde te lang.') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number, message?: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * `result` is the outcome of the promise, or 'slow' when the limit comes first. After `cancel`, for when the screen
 * is gone, there is no 'slow' any more.
 */
export function timeLimit<T>(promise: Promise<T>, ms: number): { result: Promise<T | 'slow'>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const result = new Promise<T | 'slow'>((resolve, reject) => {
    timer = setTimeout(() => {
      timer = undefined;
      resolve('slow');
    }, ms);
    promise.then(
      (value) => {
        cancel();
        resolve(value);
      },
      (err) => {
        cancel();
        reject(err);
      },
    );
  });
  return { result, cancel };
}
