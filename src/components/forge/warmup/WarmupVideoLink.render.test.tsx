import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { WARMUPS } from '../../../data/strengthWarmup';
import { WarmupStep } from './WarmupStep';
import { WarmupVideoLink } from './WarmupVideoLink';

vi.mock('./WarmupMoveArt', () => ({ WarmupMoveArt: () => null }));

const moves = WARMUPS.flatMap((w) => w.blocks.flatMap((b) => b.slots.flatMap((s) => s.moves)));
const noop = () => undefined;
const step = (move: (typeof moves)[number]) =>
  renderToStaticMarkup(
    <WarmupStep step={{ move } as never} done={false} active={false} timerMode="uit" leftMs={0} onToggle={noop} onTimer={noop} onSwap={noop} onPause={noop} onResume={noop} onStop={noop} onExtend={noop} />,
  );

describe('video link for a warm-up movement', () => {
  it('the link opens outside the app, safely, with a label', () => {
    const out = renderToStaticMarkup(<WarmupVideoLink name="Wall slides" url="https://www.youtube.com/watch?v=Eaj_NG5_hIo" />);
    expect(out).toContain('href="https://www.youtube.com/watch?v=Eaj_NG5_hIo"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('Video van Wall slides');
    expect(out).toContain('>Video<');
  });
  it('without videoUrl no link', () => {
    expect(renderToStaticMarkup(<WarmupVideoLink name="x" />)).toBe('');
  });
  it('the row of a movement with videoUrl shows the link', () => {
    const m = moves.find((x) => x.id === 'muurglijders')!;
    expect(step(m)).toContain('data-testid="warmup-video-link"');
    expect(step({ ...m, videoUrl: undefined })).not.toContain('warmup-video-link');
  });
});
