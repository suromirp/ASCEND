// Calls `fn` when the network is back or the app is in view again; returns how to stop. Without a window it does nothing.
export function onReturn(fn: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => undefined;
  const seen = () => {
    if (document.visibilityState === 'visible') fn();
  };
  window.addEventListener('online', fn);
  document.addEventListener('visibilitychange', seen);
  return () => {
    window.removeEventListener('online', fn);
    document.removeEventListener('visibilitychange', seen);
  };
}
