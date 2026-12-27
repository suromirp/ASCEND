import { describe, expect, it } from 'vitest';
import { routeStartText } from '../../text/routeStart';

describe('how to set the machine', () => {
  it('is at most two ordinary sentences without brackets or a scale', () => {
    for (const [way, line] of Object.entries(routeStartText.belt)) {
      expect(line!.split(/(?<=\.) /).length, way).toBeLessThanOrEqual(2);
      expect(line, way).not.toMatch(/RPE|\(/);
    }
  });
});
