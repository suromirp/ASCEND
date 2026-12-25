// Lets go of the storage when the app is put away. A page that Chrome freezes with an open IndexedDB transaction
// keeps holding the storage, and every other window then waits without end at its first read; Chrome does not solve
// that by itself. So no new transaction starts while the page is hidden (`getDB` waits, and what runs just finishes),
// and at a freeze every transaction that is still open is broken off.

export type PageLife = 'visible' | 'hidden' | 'frozen';

export function storageOpenFor(life: PageLife): boolean {
  return life === 'visible';
}

let life: PageLife = 'visible';
let waiters: (() => void)[] = [];
const openTransactions = new Set<IDBTransaction>();
let installed = false;

// Exported for the tests; the page itself drives it from its events.
export function setPageLife(next: PageLife): void {
  life = next;
  if (storageOpenFor(life)) {
    const ready = waiters;
    waiters = [];
    ready.forEach((fn) => fn());
  }
}

export function storageIsOpen(): boolean {
  return storageOpenFor(life);
}

/** Whether something is being read or written now; a reload waits for it. */
export function storageIsBusy(): boolean {
  return openTransactions.size > 0;
}

// Resolves at once while the app is in view, otherwise when it is back.
export function whenStorageOpen(): Promise<void> {
  if (storageOpenFor(life)) return Promise.resolve();
  return new Promise((resolve) => waiters.push(resolve));
}

// A transaction is rolled back as a whole, so the data stays as it was; the step that started it fails when the page
// comes back and runs again at a later opening. `commit()` would keep the writes, but Chrome only accepts it while
// the transaction is active, which it never is between two events.
function releaseOpenTransactions(): number {
  let n = 0;
  for (const tx of openTransactions) {
    try {
      tx.abort();
      n++;
    } catch {
      // Already finished.
    }
  }
  openTransactions.clear();
  return n;
}

// Once per page. Does nothing outside a browser, as in the tests.
export function installStorageLifecycle(): void {
  if (installed || typeof document === 'undefined' || typeof IDBDatabase === 'undefined') return;
  installed = true;

  const native = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
    const tx = native.apply(this, args);
    openTransactions.add(tx);
    const done = () => openTransactions.delete(tx);
    tx.addEventListener('complete', done);
    tx.addEventListener('abort', done);
    return tx;
  } as IDBDatabase['transaction'];

  if (document.visibilityState === 'hidden') life = 'hidden';
  document.addEventListener('visibilitychange', () => setPageLife(document.visibilityState === 'hidden' ? 'hidden' : 'visible'));
  document.addEventListener('freeze', () => {
    setPageLife('frozen');
    releaseOpenTransactions();
  });
  document.addEventListener('resume', () => setPageLife(document.visibilityState === 'hidden' ? 'hidden' : 'visible'));
}
