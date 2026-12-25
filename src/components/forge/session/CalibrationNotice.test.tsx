import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalibrationNotice } from './CalibrationNotice';

const noop = async () => undefined;
const html = (phase: 'open' | 'added' | 'gone') => renderToStaticMarkup(<CalibrationNotice name="Barbell Back Squat" phase={phase} onAccept={noop} onLater={() => undefined} onSettings={() => undefined} />);

describe('CalibrationNotice follows the actual state', () => {
  it('says that a set is added as long as it is there', () => {
    expect(html('added')).toContain('Er staat een set bij Barbell Back Squat');
  });
  it('says after Lichter that the set is no longer added, without "haal hem weg"', () => {
    const out = html('gone');
    expect(out).toContain('staat er nu niet bij');
    expect(out).not.toContain('haal hem dan weg');
  });
});
