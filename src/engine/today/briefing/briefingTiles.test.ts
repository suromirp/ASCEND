import { describe, expect, it } from 'vitest';
import type { WearItem } from '../../weather/clothing';
import type { BriefingRow } from './briefingModel';
import { BRIEFING_TEXT } from './briefingText';
import { briefingTiles } from './briefingTiles';

const row = (id: BriefingRow['id'], line: string, over: Partial<BriefingRow> = {}): BriefingRow => ({ id, label: id, line, opens: true, ...over });
const outside = { wear: ['shortSleeves', 'shorts', 'windJacket'] satisfies WearItem[], coverSkin: false };
const ids = (rows: BriefingRow[], route: boolean) => briefingTiles(rows, undefined, { route }).map((t) => t.row.id);

describe('briefingTiles', () => {
  it('shows the places nearby only without a route: with one they are on the route screen', () => {
    const rows = [row('spots', 'Waar kun je dit doen?'), row('stretch', '4 oefeningen')];
    expect(ids(rows, false)).toEqual(['stretch', 'spots']);
    expect(ids(rows, true)).toEqual(['stretch']);
  });
  it('has clothes only when there is something to wear', () => {
    const weather = row('weather', '12°, droog');
    expect(briefingTiles([weather], undefined, { route: true })).toEqual([]);
    expect(briefingTiles([weather], { wear: [], coverSkin: false }, { route: true })).toEqual([]);
    const [tile] = briefingTiles([weather], outside, { route: true });
    expect(tile.wear).toHaveLength(2);
    // The third is named, not only left out of the pictures.
    expect(tile.sub.split(', ')).toHaveLength(2);
  });
  it('warns with cold that harms bare skin, also without clothes to name', () => {
    const [tile] = briefingTiles([row('weather', '-12°')], { wear: [], coverSkin: true }, { route: true });
    expect(tile.warn).toBe(true);
    expect(tile.title.length).toBeGreaterThan(0);
  });
  it('lays nothing ready for a training that is done, only the stretching stays', () => {
    const rows = [row('weather', '12°'), row('fuel', '0,5 l'), row('watch', 'Staat erop'), row('stretch', '4 oefeningen'), row('spots', 'Waar?')];
    expect(briefingTiles(rows, outside, { route: false, done: true }).map((t) => t.row.id)).toEqual(['stretch']);
  });
  it('leaves who ticks it off to the line at the end, and keeps the state of the watch', () => {
    const [tile] = briefingTiles([row('watch', `${BRIEFING_TEXT.watchSent}. ${BRIEFING_TEXT.watchTicks}.`)], undefined, { route: true });
    expect(tile.sub).toBe(BRIEFING_TEXT.watchSent);
    expect(tile.done).toBe(true);
  });
  it('gives a line that says what to do the whole width, and never shortens it', () => {
    const line = 'Er staat een hardloopworkout op. Start Stair Stepper zonder workout.';
    const [tile] = briefingTiles([row('watch', line, { tone: 'warn' })], undefined, { route: true });
    expect(tile).toMatchObject({ sub: line, wide: true, warn: true });
    expect(tile.done).toBeUndefined();
  });
});
