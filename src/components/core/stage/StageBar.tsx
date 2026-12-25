import { PrimaryButton, SecondaryButton } from '../ui';

interface BarButton { label: string; onClick: () => void; disabled?: boolean }

// The buttons of a Stage, always in view. `line` says what the main button will change. `alert` is what went wrong and
// takes its place, so the bar never carries two texts.
export function StageBar({ main, other, line, alert }: { main: BarButton; other?: BarButton; line?: string; alert?: string }) {
  return (
    <div className="shrink-0 border-t bg-bg" style={{ borderColor: 'var(--color-card-border)' }}>
      <div className="mx-auto w-full max-w-md px-4 pt-3" style={{ paddingBottom: 'calc(var(--edge-bottom) + 12px)' }}>
        {alert ? <p role="alert" className="mb-3 text-sm" style={{ color: 'var(--color-warning)' }}>{alert}</p>
          : line && <p className="mb-3 text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{line}</p>}
        <div className="flex gap-3">
          {other && <SecondaryButton tall onClick={other.onClick} disabled={other.disabled}>{other.label}</SecondaryButton>}
          <PrimaryButton fullWidth={!other} onClick={main.onClick} disabled={main.disabled}>{main.label}</PrimaryButton>
        </div>
      </div>
    </div>
  );
}
