// @vitest-environment happy-dom
// The rest bar at 360 px: the name has the whole width, so it does not wrap over three lines beside the buttons.

import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RestBar } from './ForgeTimers';

afterEach(cleanup);
// happy-dom rejects a cancelled animation as an unhandled error when the bar unmounts, and nothing here is about motion.
vi.mock('../../../utils/motion', () => ({ animateEl: () => undefined, reducedMotion: () => true }));

describe('the rest bar', () => {
  it('puts the name on a line of its own, above the clock and the buttons', () => {
    const rest = { endsAt: Date.now() + 120000, total: 120, name: 'Underhand Grip Cable Lat Pulldown' };
    render(createElement(RestBar, { rest, lift: 0, onAdd: () => undefined, onSkip: () => undefined }));
    const line = screen.getByText('Rust · Underhand Grip Cable Lat Pulldown');
    expect(line.parentElement!.querySelector(':scope > button')).toBeNull();
    const row = line.nextElementSibling!;
    expect(row.querySelectorAll('button')).toHaveLength(3);
    expect(row.textContent).toContain('2:00');
  });
});
