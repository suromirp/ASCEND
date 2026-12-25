import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Every full-screen sheet and dialog renders through this. `.animate-page-in` (index.css) keeps its final `transform`
// after the animation, and any transform other than `none` makes a new containing block for `position: fixed`. Inside
// such a page a sheet would be placed against the long page instead of the viewport.
export function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}
