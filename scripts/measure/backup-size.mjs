// How large a back-up is per part and per field: bytes, share and counts, never content.
// Usage: npm run measure:backup -- <file.json> [fields per part, default 6]
// Ids and texts can be keys too, so keys that are data show only as a number. Sizes are of the parts as JSON without
// indentation; the first line is the file itself.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
const top = Number(process.argv[3] ?? 6);
if (!file) {
  console.error('usage: node scripts/measure/backup-size.mjs <file.json> [fields per part]');
  process.exit(1);
}
let backup;
const text = readFileSync(file, 'utf8');
try {
  backup = JSON.parse(text);
} catch {
  // Without the message of JSON.parse, which quotes the file.
  console.error('not a JSON file');
  process.exit(1);
}
const payload = backup?.payload ?? backup;
if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
  console.error('not a back-up');
  process.exit(1);
}

const bytes = (v) => Buffer.byteLength(JSON.stringify(v) ?? '');
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
// Parts of which the keys are ids or answers.
const KEYED_BY_DATA = new Set(['adviceResponses', 'missedTraining', 'proposalTexts']);
// A field name of the app: letters only. A key with a digit, a dash or an underscore can be an id or a date.
const isFieldName = (key) => /^[A-Za-z]{1,40}$/.test(key);

function fieldsOf(value) {
  const sum = new Map();
  for (const row of Array.isArray(value) ? value : [value]) {
    if (!isRecord(row)) continue;
    for (const [key, v] of Object.entries(row)) {
      const name = isFieldName(key) ? key : '(other keys)';
      const seen = sum.get(name) ?? { size: 0, n: 0 };
      sum.set(name, { size: seen.size + Buffer.byteLength(JSON.stringify(key)) + 1 + bytes(v), n: seen.n + 1 });
    }
  }
  return [...sum].sort((a, b) => b[1].size - a[1].size);
}

const total = Buffer.byteLength(text);
const kb = (n) => (n / 1000).toFixed(1).padStart(9);
const share = (n) => `${((n / total) * 100).toFixed(1)}%`.padStart(6);
console.log(`${kb(total)} kB  file, schema ${Number(backup.backupSchemaVersion ?? backup.schemaVersion)}`);
const parts = Object.entries(payload).map(([key, v]) => ({ key: isFieldName(key) ? key : '(other)', v, size: bytes(v) })).sort((a, b) => b.size - a.size);
for (const { key, v, size } of parts) {
  if (size < 10) continue;
  const count = Array.isArray(v) ? `${v.length} rows` : isRecord(v) ? `${Object.keys(v).length} keys` : '';
  console.log(`${kb(size)} kB ${share(size)}  ${key}  ${count}`);
  if (KEYED_BY_DATA.has(key)) continue;
  for (const [name, f] of fieldsOf(v).slice(0, top)) console.log(`${' '.repeat(12)}${kb(f.size)} kB ${share(f.size)}  ${name} (${f.n})`);
}
