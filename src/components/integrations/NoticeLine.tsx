export interface Notice { tone: 'ok' | 'error'; text: string }

export function NoticeLine({ notice }: { notice: Notice }) {
  return (
    <p role={notice.tone === 'error' ? 'alert' : 'status'} className="text-sm" style={{ color: notice.tone === 'error' ? 'var(--color-danger-text)' : 'var(--color-success-text)' }}>
      {notice.text}
    </p>
  );
}
