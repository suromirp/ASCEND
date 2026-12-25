import { useLayoutEffect } from 'react';
import { flipStyle } from './flip';
import { useMotionMode } from './motion';
import { playFlip } from '../../utils/flipDom';

// Does nothing on a normal render: only after `armFlip()`, and only for a short time.
export function useFlipList(): void {
  const mode = useMotionMode();
  // Without a list of dependencies, because every render can be the first one after the new data.
  useLayoutEffect(() => {
    playFlip(flipStyle(mode));
  });
}
