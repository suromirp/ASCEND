// Without this an error while rendering leaves only the background, and nothing to report. The navigation bar is a
// sibling of this boundary in App.tsx and not inside it, so the way back stays. It is a class because React has no
// hook for an error boundary.

import { Component, type ReactNode } from 'react';
import { CHUNK_LINE, CHUNK_TITLE, isChunkLoadError } from '../../engine/core/chunkLoadError';

interface Props {
  children: ReactNode;
  // A change (the current route) renders the children afresh, so that coming back to the page that crashed gets a
  // clean attempt.
  resetKey?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('ASCEND render error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: Props) {
    // Only when `resetKey` really changed, so that this can never trigger itself.
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      // eslint-disable-next-line react/no-did-update-set-state
      this.setState({ error: null });
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    // Without a connection there is no technical message but what is going on. Trying again reloads the page, because
    // a lazy import that failed keeps failing otherwise.
    if (isChunkLoadError(error)) {
      return (
        <div className="flex flex-1 flex-col gap-4 px-6 py-10" style={{ color: 'var(--color-ink)' }}>
          <p className="font-display text-2xl" style={{ color: 'var(--color-ink)' }}>{CHUNK_TITLE}</p>
          <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{CHUNK_LINE}</p>
          <button
            onClick={() => window.location.reload()}
            className="min-h-[44px] w-full rounded-xl py-3 text-sm font-semibold"
            style={{ background: 'var(--color-action-fill)', color: 'var(--color-on-action)' }}
          >
            Opnieuw proberen
          </button>
        </div>
      );
    }

    return (
      <div className="flex flex-1 flex-col gap-4 px-6 py-10" style={{ color: 'var(--color-ink)' }}>
        <p className="font-display text-2xl" style={{ color: 'var(--color-ink)' }}>Er ging iets mis</p>
        <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>
          Dit scherm kon niet laden. Een screenshot van de melding hieronder helpt het meest; stuur die door.
        </p>
        <pre
          className="overflow-x-auto whitespace-pre-wrap rounded-xl border p-3 text-xs"
          style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)', color: 'var(--color-danger-text)' }}
        >
          {error.message}
        </pre>
        <button
          onClick={() => this.setState({ error: null })}
          className="min-h-[44px] w-full rounded-xl py-3 text-sm font-semibold"
          style={{ background: 'var(--color-action-fill)', color: 'var(--color-on-action)' }}
        >
          Opnieuw proberen
        </button>
      </div>
    );
  }
}
