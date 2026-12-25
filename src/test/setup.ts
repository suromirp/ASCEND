// Vitest runs in plain Node without IndexedDB. Storage tests use the real idb repos, so fake-indexeddb/auto
// installs a global before any test file runs.
import 'fake-indexeddb/auto';
