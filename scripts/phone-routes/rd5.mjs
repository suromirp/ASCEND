// Cuts squares of one degree out of a routing file of BRouter. Such a file holds five by five squares: a list of 25
// ends (with the version of the tags in the top 16 bits), the squares column by column from the south west, and a tail
// with a checksum over that list.

const HEAD = 200;
const PLACE = 0xffffffffffffn;

/** The checksum of BRouter: crc32 without the last inversion. */
export function crc(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return c >>> 0;
}

/** Where every square lies, from the first 200 bytes. */
export function readHead(head) {
  const rows = Array.from({ length: 25 }, (_, i) => head.readBigUInt64BE(i * 8));
  const ends = rows.map((row) => Number(row & PLACE));
  return { tagVersion: Number(rows[0] >> 48n), starts: [HEAD, ...ends.slice(0, -1)], ends };
}

/** E5_N50 begins at 5 east and 50 north. */
export function cornerOf(name) {
  const m = /^([EW])(\d+)_([NS])(\d+)$/.exec(name);
  if (!m) throw new Error(`strange name ${name}`);
  return { lon: Number(m[2]) * (m[1] === 'W' ? -1 : 1), lat: Number(m[4]) * (m[3] === 'S' ? -1 : 1) };
}

/** The places in the list of the squares [lon, lat], in the order of the file. */
export function placesIn(name, squares) {
  const corner = cornerOf(name);
  return squares
    .map(([lon, lat]) => [lon - corner.lon, lat - corner.lat])
    .filter(([x, y]) => x >= 0 && x < 5 && y >= 0 && y < 5)
    .map(([x, y]) => x * 5 + y)
    .sort((a, b) => a - b);
}

/** `piece(from, to)` gives the bytes of the whole file, `to` not included. */
export function cut(head, tail, places, piece) {
  const { tagVersion, starts, ends } = readHead(head);
  if (((crc(head) ^ 2) >>> 0) !== tail.readUInt32BE(8)) throw new Error('the list of the file does not fit its checksum');
  const newHead = Buffer.alloc(HEAD);
  const kept = [];
  let at = HEAD;
  for (let i = 0; i < 25; i++) {
    if (places.includes(i)) {
      kept.push(piece(starts[i], ends[i]));
      at += ends[i] - starts[i];
    }
    newHead.writeBigUInt64BE((BigInt(tagVersion) << 48n) | BigInt(at), i * 8);
  }
  const newTail = Buffer.from(tail);
  newTail.writeUInt32BE((crc(newHead) ^ 2) >>> 0, 8);
  return Buffer.concat([newHead, ...kept, newTail]);
}
