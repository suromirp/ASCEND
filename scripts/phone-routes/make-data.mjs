// Makes the routing data for the phone: the squares of the Netherlands, cut from the files of
// BRouter (OpenStreetMap, ODbL), and the list the app reads. One request at a time, as their server asks.
// Usage: node scripts/phone-routes/make-data.mjs <folder>
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { cut, placesIn, readHead } from './rd5.mjs';

const FROM = 'https://brouter.de/brouter/segments4';
const FILES = ['E0_N50', 'E5_N50'];
// Every square with a piece of the Netherlands in it, so at the border a strip of the neighbours comes along.
const SQUARES = [[3, 51], [4, 51], [4, 52], [4, 53], [5, 50], [5, 51], [5, 52], [5, 53], [6, 50], [6, 51], [6, 52], [6, 53], [7, 52], [7, 53]];
const PAUSE_MS = 5_000;

async function bytes(name, from, to) {
  for (let again = 0; ; again++) {
    await wait(PAUSE_MS * (again + 1));
    try {
      const answer = await fetch(`${FROM}/${name}.rd5`, { headers: { Range: `bytes=${from}-${to === undefined ? '' : to - 1}` } });
      if (answer.status !== 206) throw new Error(`answer ${answer.status}`);
      return { data: Buffer.from(await answer.arrayBuffer()), changed: answer.headers.get('last-modified') };
    } catch (err) {
      if (again === 4) throw err;
      console.log(`${name}: ${err.message}, again`);
    }
  }
}

const folder = process.argv[2];
if (!folder) throw new Error('give a folder');
mkdirSync(folder, { recursive: true });
const files = [];
let tagVersion;
let newest = 0;
for (const name of FILES) {
  const first = await bytes(name, 0, 200);
  const list = readHead(first.data);
  const places = placesIn(name, SQUARES);
  const from = list.starts[places[0]];
  const tail = await bytes(name, list.ends[24]);
  const body = await bytes(name, from, list.ends[places.at(-1)]);
  if (first.changed !== body.changed || first.changed !== tail.changed) throw new Error(`${name} changed while it was fetched`);
  const data = cut(first.data, tail.data, places, (a, b) => body.data.subarray(a - from, b - from));
  tagVersion = list.tagVersion;
  newest = Math.max(newest, Date.parse(first.changed));
  files.push({ name, data, sha256: createHash('sha256').update(data).digest('hex') });
}
const made = new Date(newest).toISOString().slice(0, 10);
// BRouter wants a file under its own name, so the date stands in the list and in the name of the download.
const index = { format: 1, made, tagVersion, squares: SQUARES, files: files.map((f) => ({ name: `${f.name}.rd5`, bytes: f.data.length, sha256: f.sha256, from: `${f.name}-${made}.rd5` })) };
for (const f of files) writeFileSync(join(folder, `${f.name}-${made}.rd5`), f.data);
writeFileSync(join(folder, 'index.json'), JSON.stringify(index));
console.log(JSON.stringify(index, null, 1));
