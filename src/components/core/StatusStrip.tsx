// Covers what scrolls under the status bar of the phone. Every scrolling layer that starts at the top of the screen has
// one and carries `data-bar-layer`; without a status bar over the app it has no height. `useStatusBarTone` colours it.
export function StatusStrip() {
  return <div aria-hidden="true" className="status-strip" />;
}
