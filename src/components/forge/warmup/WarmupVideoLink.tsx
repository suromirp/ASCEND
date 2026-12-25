import { Icon } from '../../core/icons';

// The same form as in StretchList: an icon with a small label that opens outside the app. Not mint, because the mint
// is for the active row and the timer.
export function WarmupVideoLink({ name, url }: { name: string; url?: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Video van ${name}`}
      data-testid="warmup-video-link"
      className="flex min-h-11 min-w-11 shrink-0 flex-col items-center justify-center"
      style={{ color: 'var(--color-ink-dim)' }}
    >
      <Icon name="video" size={20} />
      <span className="text-xs leading-none">Video</span>
    </a>
  );
}
