// A made-up height picture as PDOK sends it, for the tests: one strip per ten rows, packed by nobody.

import type { AhnBox } from './ahn';

export function tiffOf(box: AhnBox, ground: (x: number, y: number) => number, spread = false): ArrayBuffer {
  const cols = (box.east - box.west) / box.cell;
  const rows = (box.north - box.south) / box.cell;
  const perStrip = 10;
  const strips = Math.ceil(rows / perStrip);
  const fields: [number, number, number][] = [
    [256, 4, cols], [257, 4, rows], [258, 3, 32], [259, 3, 1], [273, 4, 0], [277, 3, 1], [278, 4, perStrip], [279, 4, 0], [317, 3, spread ? 3 : 1], [339, 3, 3],
  ];
  const lists = 8 + 2 + fields.length * 12 + 4;
  const data = lists + strips * 8;
  const bytes = new ArrayBuffer(data + cols * rows * 4);
  const view = new DataView(bytes);
  view.setUint16(0, 0x4949);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, fields.length, true);
  fields.forEach(([tag, type, value], i) => {
    const at = 10 + i * 12;
    const list = tag === 273 ? lists : tag === 279 ? lists + strips * 4 : undefined;
    view.setUint16(at, tag, true);
    view.setUint16(at + 2, type, true);
    view.setUint32(at + 4, list === undefined ? 1 : strips, true);
    if (type === 3) view.setUint16(at + 8, value, true);
    else view.setUint32(at + 8, list ?? value, true);
  });
  for (let s = 0; s < strips; s++) {
    view.setUint32(lists + s * 4, data + s * perStrip * cols * 4, true);
    view.setUint32(lists + strips * 4 + s * 4, Math.min(perStrip, rows - s * perStrip) * cols * 4, true);
  }
  const out = new Uint8Array(bytes);
  for (let r = 0; r < rows; r++) {
    const from = data + r * cols * 4;
    const row = new DataView(new ArrayBuffer(cols * 4));
    for (let c = 0; c < cols; c++) row.setFloat32(c * 4, ground(box.west + (c + 0.5) * box.cell, box.north - (r + 0.5) * box.cell), !spread);
    const plain = new Uint8Array(row.buffer);
    if (!spread) out.set(plain, from);
    else {
      let before = 0;
      for (let i = 0; i < plain.length; i++) {
        const byte = plain[(i % cols) * 4 + Math.floor(i / cols)];
        out[from + i] = (byte - before) & 255;
        before = byte;
      }
    }
  }
  return bytes;
}
