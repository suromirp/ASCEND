// "Eigen plekken" on the page Trainingsplekken: reads a file with places of your own into your own data. The file is
// read on this phone only.

import { useRef, useState } from 'react';
import { addOwnSpots, type OwnSpotsRead } from '../../storage/route/ownSpots';
import { placesText } from '../../text/places';
import { timeLimit } from '../../utils/withTimeout';
import { Card, Eyebrow } from '../core/ui';
import { TextButton } from '../core/TextButton';

const LIMIT_MS = 10_000;
const text = placesText.own;

function outcomeText(outcome: OwnSpotsRead | 'slow'): string {
  if (outcome === 'slow') return text.slow;
  if (!outcome.ok) return { file: text.noPlaces, size: text.tooLarge, storage: text.notStored }[outcome.reason];
  return [text.stored(outcome.read), ...(outcome.damaged > 0 ? [text.damaged(outcome.damaged)] : []), ...(outcome.double > 0 ? [text.double(outcome.double)] : []), ...(outcome.skipped > 0 ? [text.skipped(outcome.skipped)] : [])].join(' ');
}

/** `count`: undefined while reading; `failed` when that did not work, which is never "none". */
export function OwnSpotsCard({ count, unreadable, failed }: { count?: number; unreadable: number; failed: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad: boolean }>();

  async function onPick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setNotice(undefined);
    const outcome = await timeLimit(file.text().then(addOwnSpots, (): OwnSpotsRead => ({ ok: false, reason: 'file' })), LIMIT_MS).result;
    setNotice({ text: outcomeText(outcome), bad: outcome === 'slow' || !outcome.ok || outcome.skipped + outcome.damaged + outcome.double > 0 });
    setBusy(false);
    // The same file can be chosen again.
    if (input.current) input.current.value = '';
  }

  return (
    <Card className="flex flex-col gap-2">
      <Eyebrow>{text.title}</Eyebrow>
      {(count !== undefined || failed) && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{count === undefined ? text.unread : count > 0 ? text.have(count) : unreadable > 0 ? '' : text.none} {unreadable > 0 ? text.hidden(unreadable) : ''}</p>}
      <input ref={input} type="file" accept=".json,application/json,text/plain,application/octet-stream" className="hidden" onChange={(e) => void onPick(e.target.files?.[0])} />
      <TextButton onClick={() => input.current?.click()} disabled={busy} className="self-start">{busy ? text.busy : text.pick}</TextButton>
      {notice && <p role="status" className="text-sm" style={{ color: notice.bad ? 'var(--color-warning)' : 'var(--color-ink)' }}>{notice.text}</p>}
    </Card>
  );
}
