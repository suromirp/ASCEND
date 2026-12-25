import { describe, expect, it } from 'vitest';
import guideSheet from '../today/TrainingGuideSheet.tsx?raw';
import watchSheet from '../integrations/WatchSheet.tsx?raw';

// What the engine cannot test because it is in the component. The training screen itself is tested rendered in
// exerciseLogger.render.test.ts.
describe('Waarom deze training and Je horloge: no more "Uitleg"', () => {
  it('the bottom sheets of Waarom deze training are named like the sheet', () => {
    expect(guideSheet).not.toContain('eyebrow="Uitleg"');
    expect(guideSheet.match(/eyebrow="Waarom deze training"/g)).toHaveLength(4);
  });

  it('the bottom sheet Zelf nabouwen in Je horloge carries the name of the sheet', () => {
    expect(watchSheet).not.toContain('eyebrow="Uitleg"');
    expect(watchSheet).toContain('<Sheet eyebrow={WATCH_SHEET_TEXT.title} title={WATCH_SHEET_TEXT.manual}');
  });
});
