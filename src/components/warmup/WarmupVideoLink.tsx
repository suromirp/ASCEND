import { Icon } from '../icons';

// De videolink bij een opwarmbeweging (I-270 stap 2), dezelfde vorm als bij Rekken (StretchList): opent buiten de app.
// Een icoon met een klein label, minstens 44 bij 44 px, niet mint (de mint is van de actieve rij en de timer).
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
