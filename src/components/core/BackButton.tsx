import { useNavigate } from 'react-router-dom';
import { Icon } from './icons';

// When the page was opened directly (a link, a bookmark) navigate(-1) would leave the app, so then it goes to
// `fallback`.
export function BackButton({ fallback = '/more' }: { fallback?: string }) {
  const navigate = useNavigate();
  const canGoBack = typeof window !== 'undefined' && ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
  return (
    <button
      onClick={() => (canGoBack ? navigate(-1) : navigate(fallback))}
      aria-label="Terug"
      className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center"
      style={{ color: 'var(--color-ink-dim)' }}
    >
      <Icon name="terug" size={24} />
    </button>
  );
}
