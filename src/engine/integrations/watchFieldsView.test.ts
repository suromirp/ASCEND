import { describe, expect, it } from 'vitest';
import { WATCH_MODELS } from '../../data/watchModels';
import {
  WATCH_LABEL_SIZE,
  cellAriaLabel,
  cellDrawing,
  fieldHint,
  labelLines,
  pageDotLabel,
  pageScrollBehavior,
  replacedLine,
  resolveVersion,
  textWidth,
  watchPageState,
} from './watchFields';

const model = WATCH_MODELS.fr255;

describe('the page: which state', () => {
  it('setting off: the card "staan uit", also for a kind with advice', () => {
    expect(watchPageState({ watchFieldsShown: false }, 'zone2', model)).toBe('off');
  });
  it('a kind without advice or an unknown kind: the empty state', () => {
    expect(watchPageState({}, undefined, model)).toBe('noAdvice');
    expect(watchPageState({}, 'kracht', model)).toBe('noAdvice');
  });
  it('otherwise the watch is shown', () => {
    expect(watchPageState({}, 'zone2', model)).toBe('ready');
    expect(watchPageState({ watchFieldsShown: true }, 'packHike', model)).toBe('ready');
  });
});

describe('replaced fields', () => {
  it('no line for zero, singular and plural', () => {
    expect(replacedLine(0)).toBeUndefined();
    expect(replacedLine(1)).toBe('1 veld bestaat niet op dit horloge en is vervangen.');
    expect(replacedLine(2)).toBe('2 velden bestaan niet op dit horloge en zijn vervangen.');
  });
  it('a stored field the model does not know gives the line', () => {
    const store = { zone2: { v2: { pages: [['heartRate', 'bestaatNiet'], ['distance']] } } };
    const resolved = resolveVersion(store, 'zone2', 'v2', model)!;
    expect(replacedLine(resolved.replaced)).toBe('1 veld bestaat niet op dit horloge en is vervangen.');
  });
});

describe('teksten', () => {
  it('the label of a tap button and a dot', () => {
    expect(cellAriaLabel(0, 1, 'Afstand')).toBe('Pagina 1, veld 2, Afstand. Tik om te veranderen.');
    expect(pageDotLabel(1, 3)).toBe('Pagina 2 van 3');
  });
  it('the line with a field: help, chest strap, only for running or workout', () => {
    expect(fieldHint({ id: 'a', group: 'other', label: 'A' })).toBeUndefined();
    expect(fieldHint({ id: 'a', group: 'other', label: 'A', note: 'Uitleg.', needs: 'dynamics-accessory' })).toBe('Uitleg. Vraagt een borstband met loopdynamiek of een pod.');
    expect(fieldHint({ id: 'a', group: 'other', label: 'A', only: 'run' })).toBe('Alleen bij hardlopen.');
    expect(fieldHint({ id: 'a', group: 'other', label: 'A', only: 'workout' })).toBe('Alleen in een gestuurde workout.');
  });
});

describe('motion when switching pages', () => {
  it('smooth only on Normaal; Rustig and Uit jump to the end state', () => {
    expect(pageScrollBehavior('full')).toBe('smooth');
    expect(pageScrollBehavior('calm')).toBe('auto');
    expect(pageScrollBehavior('off')).toBe('auto');
  });
});

describe('the drawing of a place', () => {
  it('the longest labels break in the narrowest place and do not run out of it', () => {
    for (const label of ['L. ronde hartslag %max', 'Gem. vert. oscillatie']) {
      const lines = labelLines(label, 126);
      expect(lines.length).toBe(2);
      for (const l of lines) expect(textWidth(l, WATCH_LABEL_SIZE)).toBeLessThanOrEqual(126 - 16);
    }
  });

  it('a short label stays on one line', () => {
    expect(labelLines('Afstand', 126)).toEqual(['Afstand']);
  });

  it('every field in every place of every layout: text fits the place, at least 14 units', () => {
    for (const [count, layout] of Object.entries(model.layouts)) {
      for (const cell of layout.cells) {
        for (const field of model.fields) {
          const d = cellDrawing(cell, field);
          const where = `${count} velden, ${field.id}, plek ${cell.w} breed`;
          expect(d.labelLines.length, where).toBeLessThanOrEqual(2);
          d.labelLines.forEach((l, i) => {
            const est = textWidth(l, WATCH_LABEL_SIZE);
            const fit = d.labelFit[i];
            if (fit === undefined) expect(est, where).toBeLessThanOrEqual(cell.w - 16);
            // A word that does not break is shortened, but never to less than three quarters.
            else expect(fit / est, where).toBeGreaterThanOrEqual(0.75);
          });
          if (d.value) {
            expect(d.valueSize, where).toBeGreaterThanOrEqual(20);
            const unit = d.unit ? 4 + textWidth(d.unit, WATCH_LABEL_SIZE) : 0;
            expect(textWidth(d.value, d.valueSize, 0.64) + unit, where).toBeLessThanOrEqual(cell.w - 16);
          } else {
            expect(d.bars, where).toHaveLength(3);
          }
          // Everything stays inside the cell, above and below.
          expect(d.labelY[0] - 12, where).toBeGreaterThanOrEqual(cell.y);
          expect(d.valueY, where).toBeLessThanOrEqual(cell.y + cell.h);
        }
      }
    }
  });

  it('a field with an example draws a number, a meter three bars', () => {
    const cell = model.layouts[1].cells[0];
    const withSample = model.fields.find((f) => f.sample)!;
    const without = model.fields.find((f) => !f.sample)!;
    expect(without).toBeDefined();
    expect(cellDrawing(cell, withSample).bars).toBeUndefined();
    expect(cellDrawing(cell, without).bars).toHaveLength(3);
  });
});
